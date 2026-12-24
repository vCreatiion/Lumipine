// Finds installed browsers and their add-ons. Only add-on program files are read, never browsing data.
const fs = require('fs'), path = require('path'), { execFile } = require('child_process');
const list = d => { try { return fs.readdirSync(d, { withFileTypes:true }).filter(e => e.isDirectory()).map(e => e.name); } catch { return []; } };
const json = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); } catch { return null; } };

function profiles(env) {
  const local = env.LOCALAPPDATA || '', roam = env.APPDATA || '';
  return [['Chrome', path.join(local, 'Google', 'Chrome', 'User Data')], ['Edge', path.join(local, 'Microsoft', 'Edge', 'User Data')],
    ['Brave', path.join(local, 'BraveSoftware', 'Brave-Browser', 'User Data')], ['Vivaldi', path.join(local, 'Vivaldi', 'User Data')],
    ['Opera', path.join(roam, 'Opera Software', 'Opera Stable')], ['Opera GX', path.join(roam, 'Opera Software', 'Opera GX Stable')]];
}
function find(roots) {
  const found = new Map();
  for (const [browser, root] of roots) {
    const dirs = [root, ...list(root).filter(n => /^(Default|Profile \d+)$/.test(n)).map(n => path.join(root, n))];
    for (const profile of dirs) for (const id of list(path.join(profile, 'Extensions'))) {
      if (!/^[a-p]{32}$/.test(id) || found.has(id)) continue;
      const version = list(path.join(profile, 'Extensions', id)).sort((a, b) => a.localeCompare(b, undefined, { numeric:true })).pop();
      if (!version) continue;
      const dir = path.join(profile, 'Extensions', id, version), m = json(path.join(dir, 'manifest.json'));
      if (!m || m.theme || m.app) continue;
      let name = String(m.name || id);
      const msg = name.match(/^__MSG_(.+)__$/);
      if (msg) {
        const words = json(path.join(dir, '_locales', m.default_locale || 'en', 'messages.json')) || {};
        const key = Object.keys(words).find(k => k.toLowerCase() === msg[1].toLowerCase());
        name = words[key]?.message || id;
      }
      found.set(id, { id, name, browser, dir });
    }
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}
// The add-on's own window: its toolbar popup, or else its settings page.
function pageOf(dir) {
  const m = json(path.join(dir, 'manifest.json')) || {};
  const p = m.action?.default_popup || m.browser_action?.default_popup || m.options_page || m.options_ui?.page;
  return typeof p === 'string' ? p.replace(/^\//, '') : null;
}
function browsers(env) {
  const pf = env.ProgramFiles || 'C:\\Program Files', x86 = env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', local = env.LOCALAPPDATA || '';
  const all = { Chrome:[pf, x86, local].map(r => path.join(r, 'Google', 'Chrome', 'Application', 'chrome.exe')),
    Edge:[x86, pf].map(r => path.join(r, 'Microsoft', 'Edge', 'Application', 'msedge.exe')),
    Brave:[pf, x86, local].map(r => path.join(r, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe')),
    Vivaldi:[path.join(local, 'Vivaldi', 'Application', 'vivaldi.exe')],
    Opera:[path.join(local, 'Programs', 'Opera', 'opera.exe')], 'Opera GX':[path.join(local, 'Programs', 'Opera GX', 'opera.exe')],
    Firefox:[pf, x86].map(r => path.join(r, 'Mozilla Firefox', 'firefox.exe')) };
  return Object.entries(all).map(([name, paths]) => ({ name, exe:paths.find(p => fs.existsSync(p)) })).filter(b => b.exe);
}
// Whatever Windows has set as the default browser, read from the registry.
const exeFrom = command => String(command).match(/^\s*"([^"]+\.exe)"/i)?.[1] || String(command).match(/^\s*(.+?\.exe)/i)?.[1] || null;
const nameFor = exe => !exe ? null : /opera gx/i.test(exe) ? 'Opera GX' : /opera/i.test(exe) ? 'Opera' : /msedge/i.test(exe) ? 'Edge' : /brave/i.test(exe) ? 'Brave'
  : /chrome\.exe/i.test(exe) ? 'Chrome' : /firefox/i.test(exe) ? 'Firefox' : /vivaldi/i.test(exe) ? 'Vivaldi' : path.win32.basename(exe, '.exe');
function defaultBrowser() {
  const reg = args => new Promise(done => execFile('reg', ['query', ...args], { windowsHide:true }, (e, out) => done(e ? '' : out.match(/REG_(?:EXPAND_)?SZ\s+(.+)/)?.[1]?.trim() || '')));
  return (async () => {
    if (process.platform !== 'win32') return null;
    const id = await reg(['HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice', '/v', 'ProgId']);
    if (!id) return null;
    const exe = exeFrom(await reg([`HKCR\\${id}\\shell\\open\\command`, '/ve']));
    return exe && fs.existsSync(exe) ? { exe, name:nameFor(exe) } : null;
  })();
}
module.exports = { profiles, find, pageOf, browsers, defaultBrowser, exeFrom, nameFor };
