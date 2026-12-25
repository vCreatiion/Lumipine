// Finds installed Steam games, Epic games and Start Menu programs. Read-only.
const fs = require('fs'), path = require('path'), { execFile } = require('child_process');

const list = d => { try { return fs.readdirSync(d, { withFileTypes:true }); } catch { return []; } };
const read = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const regValue = (key, name) => new Promise(done => execFile('reg', ['query', key, '/v', name], { windowsHide:true },
  (e, out) => done(e ? null : (out.match(/REG_SZ\s+(.+)/)?.[1] || '').trim())));
const vdf = (text, key) => [...text.matchAll(new RegExp(`"${key}"\\s+"((?:[^"\\\\]|\\\\.)*)"`, 'gi'))].map(m => m[1].replace(/\\(.)/g, '$1'));

function steamCover(root, id, wide) {
  const cache = path.join(root, 'appcache', 'librarycache'), dir = path.join(cache, id);
  const dirs = [dir, ...list(dir).filter(e => e.isDirectory()).map(e => path.join(dir, e.name))];
  for (const name of wide ? ['library_hero.jpg', 'header.jpg', 'library_header.jpg'] : ['library_600x900.jpg', 'library_capsule.jpg']) {
    for (const f of [path.join(cache, `${id}_${name}`), ...dirs.map(d => path.join(d, name))]) if (fs.existsSync(f)) return f;
  }
  return null;
}
function steam(root) {
  if (!root) return [];
  const libs = new Set([path.resolve(root), ...vdf(read(path.join(root, 'steamapps', 'libraryfolders.vdf')), 'path').map(p => path.resolve(p))]);
  const games = new Map();
  for (const lib of libs) for (const f of list(path.join(lib, 'steamapps'))) {
    if (!/^appmanifest_\d+\.acf$/i.test(f.name)) continue;
    const text = read(path.join(lib, 'steamapps', f.name));
    const [id] = vdf(text, 'appid'), [name] = vdf(text, 'name'), [where] = vdf(text, 'installdir'), [flags] = vdf(text, 'StateFlags');
    if (!/^\d+$/.test(id || '') || !name || !(Number(flags) & 4)) continue;
    if (/redistributable|^proton |steam linux runtime/i.test(name)) continue;
    const shop = path.join(lib, 'steamapps', 'workshop', 'content', id);
    games.set(id, { id:'steam:' + id, dir:where ? path.join(lib, 'steamapps', 'common', where) : null, shop, workshop:list(shop).filter(e => e.isDirectory() && /^\d+$/.test(e.name)).length, source:'steam', name, cover:steamCover(root, id), wide:steamCover(root, id, true), target:'steam://rungameid/' + id });
  }
  return [...games.values()];
}
// Steam's local app database (binary). Only the wanted ids are decoded; returns id -> { name, type }.
function appInfo(file, wanted) {
  const found = new Map();
  try {
    const b = fs.readFileSync(file), magic = b.readUInt32LE(0);
    if (magic !== 0x07564428 && magic !== 0x07564429) return found;
    let pos = 8, strings = null;
    const cstr = () => { const end = b.indexOf(0, pos); if (end < 0) throw new Error('bad file'); const s = b.toString('utf8', pos, end); pos = end + 1; return s; };
    if (magic === 0x07564429) {
      pos = Number(b.readBigInt64LE(8));
      const count = b.readUInt32LE(pos); pos += 4;
      strings = Array.from({ length:count }, cstr); pos = 16;
    }
    const node = () => {
      const out = {};
      for (;;) {
        const type = b.readUInt8(pos++);
        if (type === 8) return out;
        let key; if (strings) { key = strings[b.readUInt32LE(pos)]; pos += 4; } else key = cstr();
        if (type === 0) out[key] = node();
        else if (type === 1) out[key] = cstr();
        else if (type === 2 || type === 3 || type === 4 || type === 6) pos += 4;
        else if (type === 7 || type === 10) pos += 8;
        else throw new Error('unknown type');
      }
    };
    while (pos + 8 <= b.length) {
      const id = b.readUInt32LE(pos), size = b.readUInt32LE(pos + 4); pos += 8;
      if (!id) break;
      const next = pos + size;
      if (wanted.has(String(id))) {
        pos += 60;   // state, updated, token, two hashes, change number
        try { const c = node().appinfo?.common; if (c?.name) found.set(String(id), { name:c.name, type:String(c.type || '').toLowerCase() }); } catch {}
      }
      pos = next;
    }
  } catch {}
  return found;
}
// Games Steam knows about for this PC's accounts that are not installed.
function steamAvailable(root, installed) {
  if (!root) return [];
  const ids = new Set(list(path.join(root, 'appcache', 'librarycache')).map(e => e.name.match(/^\d+/)?.[0]).filter(Boolean));
  for (const user of list(path.join(root, 'userdata'))) {
    const text = read(path.join(root, 'userdata', user.name, 'config', 'localconfig.vdf'));
    const at = text.search(/"apps"\s*\{/i);
    if (at >= 0) for (const m of text.slice(at).matchAll(/"(\d+)"\s*\{/g)) ids.add(m[1]);
  }
  installed.forEach(g => ids.delete(g.id.slice(6)));
  const info = appInfo(path.join(root, 'appcache', 'appinfo.vdf'), ids);
  return [...info].filter(([, a]) => a.type === 'game').map(([id, a]) => ({ id:'steam:' + id, source:'steam', installed:false, name:a.name,
    cover:steamCover(root, id), wide:steamCover(root, id, true), target:'steam://install/' + id }));
}
// Epic keeps the account's owned titles in a base64 JSON cache.
function epicCatalog(file) {
  try {
    const items = JSON.parse(Buffer.from(read(file), 'base64').toString('utf8'));
    return items.filter(i => i.title && !i.mainGameItem && i.categories?.some(c => c.path === 'games') && i.releaseInfo?.[0]?.appId).map(i => {
      const app = i.releaseInfo[0].appId, img = i.keyImages?.find(k => k.type === 'DieselGameBoxTall') || i.keyImages?.find(k => k.type === 'DieselGameBox');
      const land = i.keyImages?.find(k => k.type === 'DieselGameBox') || i.keyImages?.find(k => k.type === 'OfferImageWide');
      return { app, name:i.title, cover:/^https:/.test(img?.url || '') ? img.url : null, wide:/^https:/.test(land?.url || '') ? land.url : null, ref:[i.namespace, i.id, app].map(x => encodeURIComponent(x || '')).join('%3A') };
    });
  } catch { return []; }
}
function epic(manifestDir) {
  const games = [];
  for (const f of list(manifestDir)) {
    if (!f.name.endsWith('.item')) continue;
    let m; try { m = JSON.parse(read(path.join(manifestDir, f.name))); } catch { continue; }
    if (!m.AppName || !m.DisplayName || m.bIsIncompleteInstall) continue;
    if (!m.AppCategories?.includes('games') || (m.MainGameAppName && m.MainGameAppName !== m.AppName)) continue;
    const ref = [m.CatalogNamespace, m.CatalogItemId, m.AppName].map(x => encodeURIComponent(x || '')).join('%3A');
    games.push({ id:'epic:' + m.AppName, source:'epic', name:m.DisplayName, dir:m.InstallLocation || null,
      iconPath: m.InstallLocation && m.LaunchExecutable ? path.join(m.InstallLocation, m.LaunchExecutable) : null,
      target:`com.epicgames.launcher://apps/${ref}?action=launch&silent=true` });
  }
  return games;
}
function programs(dirs) {
  const found = new Map();
  const walk = (d, depth) => list(d).forEach(e => {
    const full = path.join(d, e.name);
    if (e.isDirectory()) return depth < 4 && walk(full, depth + 1);
    if (!/\.lnk$/i.test(e.name)) return;
    const name = e.name.slice(0, -4);
    if (/uninstall|readme|read me|help$|website|documentation|release notes|license/i.test(name)) return;
    if (!found.has(name.toLowerCase())) found.set(name.toLowerCase(), { id:'app:' + name.toLowerCase(), source:'app', name, path:full });
  });
  dirs.forEach(d => walk(d, 0));
  return [...found.values()];
}
function mergeEpic(installed, owned) {
  const have = new Map(installed.map(g => [g.id.slice(5), g]));
  for (const o of owned) {
    const g = have.get(o.app);
    if (g) Object.assign(g, { cover:o.cover, wide:o.wide });
    else have.set(o.app, { id:'epic:' + o.app, source:'epic', installed:false, name:o.name, cover:o.cover, wide:o.wide, target:`com.epicgames.launcher://apps/${o.ref}?action=install` });
  }
  return [...have.values()];
}
// Names and pictures come from Steam's public Workshop lookup; without internet the item numbers are shown.
async function workshop(dir, fetcher = fetch) {
  const ids = list(dir).filter(e => e.isDirectory() && /^\d+$/.test(e.name)).map(e => e.name);
  const info = new Map();
  for (let i = 0; i < ids.length; i += 100) {
    const batch = ids.slice(i, i + 100), form = new URLSearchParams({ itemcount:String(batch.length) });
    batch.forEach((v, n) => form.set(`publishedfileids[${n}]`, v));
    try {
      const r = await fetcher('https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/', { method:'POST', body:form, signal:AbortSignal.timeout(10000) });
      for (const d of (await r.json()).response.publishedfiledetails) info.set(d.publishedfileid, d);
    } catch { break; }
  }
  const plain = text => String(text || '').replace(/\[\*\]/g, '• ').replace(/\[\/?[a-z0-9]+(=[^\]]*)?\]/gi, '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  return ids.map(id => { const d = info.get(id) || {}; return { id, title:d.title || 'Item ' + id, preview:/^https:/.test(d.preview_url || '') ? d.preview_url : null,
      description:plain(d.description), size:Number(d.file_size) || 0, updated:Number(d.time_updated) || 0, tags:(d.tags || []).map(t => t.tag).slice(0, 6) }; })
    .sort((a, b) => a.title.localeCompare(b.title));
}
// GOG and Ubisoft keep a list of installed games in the registry
const { execFile:run } = require('child_process');
const regTree = key => new Promise(done => run('reg', ['query', key, '/s', '/reg:32'], { windowsHide:true, maxBuffer:8e6 }, (e, out) => done(e ? '' : out)));
function regGames(text) { const out = []; let now = null; for (const l of text.split(/\r?\n/)) { if (/^HKEY_/.test(l)) { now = { key:l.trim().split('\\').pop(), v:{} }; out.push(now); continue; } const m = l.match(/^\s{2,}(.+?)\s{2,}REG_\w+\s{2,}(.*)$/); if (m && now) now.v[m[1].toLowerCase()] = m[2].trim(); } return out; }
const gog = text => regGames(text).filter(g => /^\d+$/.test(g.key) && g.v.gamename && g.v.exe && !g.v.dependson).map(g => ({ id:'gog:' + g.key, source:'gog', name:g.v.gamename, dir:g.v.path || path.dirname(g.v.exe), path:g.v.exe, iconPath:g.v.exe }));
const ubisoft = text => regGames(text).filter(g => /^\d+$/.test(g.key) && g.v.installdir).map(g => ({ id:'ubi:' + g.key, source:'ubi', dir:g.v.installdir, name:g.v.installdir.replace(/[\\/]+$/, '').split(/[\\/]/).pop(), target:`uplay://launch/${g.key}/0` }));
async function scan() {
  if (process.platform !== 'win32') return [];
  const env = process.env, programData = env.ProgramData || 'C:\\ProgramData';
  const steamRoot = await regValue('HKCU\\Software\\Valve\\Steam', 'SteamPath')
    || path.join(env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Steam');
  const menu = base => path.join(base, 'Microsoft', 'Windows', 'Start Menu', 'Programs');
  const data = path.join(programData, 'Epic', 'EpicGamesLauncher', 'Data');
  const onSteam = steam(steamRoot), onEpic = epic(path.join(data, 'Manifests'));
  const more = [...gog(await regTree('HKLM\\SOFTWARE\\GOG.com\\Games')), ...ubisoft(await regTree('HKLM\\SOFTWARE\\Ubisoft\\Launcher\\Installs'))];
  return [...onSteam, ...more, ...steamAvailable(steamRoot, onSteam), ...mergeEpic(onEpic, epicCatalog(path.join(data, 'Catalog', 'catcache.bin'))),
    ...programs([menu(programData), menu(env.APPDATA || '')])].sort((a, b) => a.name.localeCompare(b.name));
}
const steamRoot = async () => { const r = process.platform === 'win32' && await regValue('HKCU\\Software\\Valve\\Steam', 'SteamPath') || path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Steam'); return fs.existsSync(r) ? r : ''; };
module.exports = { steamRoot, regValue, gog, ubisoft, scan, steam, epic, programs, workshop, appInfo, steamAvailable, epicCatalog, mergeEpic };
