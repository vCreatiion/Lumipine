// Main-process side of the studios: saved creations, layouts, wallpapers, sharing and the marketplace.
const { ipcMain, dialog, shell, clipboard, nativeImage, screen, app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), { execFile } = require('child_process'), C = require('./creations');
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const HERE = __dirname;
let S;   // { get state, set widgets, save, broadcast, reopen, addWidget, SIZES, preset, trayMenu }

const dir = name => { const d = path.join(app.getPath('userData'), name); fs.mkdirSync(d, { recursive:true }); return d; };
const bytes = (url, type) => { const m = String(url).match(/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/); if (!m || (type && m[1] !== type)) throw new Error('Not a picture'); return Buffer.from(m[2], 'base64'); };
const fileName = s => C.str(s, 60).replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'Lumipine';
const dataUrl = (file, max) => { let img = nativeImage.createFromPath(file); if (img.isEmpty()) return ''; const z = img.getSize(), k = Math.min(1, max / Math.max(z.width, z.height)); if (k < 1) img = img.resize({ width:Math.round(z.width * k), quality:'best' }); return 'data:image/jpeg;base64,' + img.toJPEG(86).toString('base64'); };
const put = (list, item) => { const i = list.findIndex(x => x.id === item.id); i < 0 ? list.push(item) : list[i] = item; return item; };
const done = value => { S.save(); S.broadcast(); return value; };

// ---- themes ----
function currentTheme() {
  const t = S.state.theme; let picture = '';
  if (t.bg) try { picture = dataUrl(t.bg, 1600); } catch {}
  return C.theme({ ...t, folder:S.state.folder, picture });
}
const everyFolder = fn => { const walk = n => (n.items || []).forEach(x => { if (x.type === 'folder') fn(x); if (x.items) walk(x); }); for (const w of S.state.widgets) if (w.type === 'launcher' && w.data.space) walk(w.data.space); };
const refreshLaunchers = () => S.state.widgets.filter(w => w.type === 'launcher').forEach(w => S.reload(w.id));
function applyTheme(data, restyle) {
  const t = C.theme(data); remember('theme'); delete S.state.beforeMode; S.state.beforeTheme = structuredClone(S.state.theme); delete S.state.beforeTheme.preset;
  if (S.state.theme.preset) { S.preset(''); S.reopen(); }
  let bg = '';
  if (t.picture) { bg = path.join(dir('pictures'), uid('p') + '.jpg'); fs.writeFileSync(bg, bytes(t.picture, 'jpeg')); }
  const { picture, folder, ...look } = t; S.state.beforeFolder = S.state.folder; Object.assign(S.state.theme, look, { bg });
  if (folder) S.state.folder = folder;
  delete S.state.beforeLooks;
  if (restyle && folder) { const old = S.state.beforeLooks = {}; everyFolder(x => { old[x.id] = { look:x.look, design:x.design, color:x.color }; x.look = { ...folder, label:x.look?.label }; if (!x.look.label) delete x.look.label; }); refreshLaunchers(); }
  S.overlay(); return done();
}
// ---- undo history for looks ----
const past = [], future = [];
const lookNow = () => { const looks = {}; everyFolder(x => looks[x.id] = { look:x.look, design:x.design, color:x.color }); return structuredClone({ theme:S.state.theme, folder:S.state.folder, folderSync:S.state.folderSync, classic:S.state.classic, looks }); };
let lastPush = 0, lastKind = '';
function remember(kind) { const now = Date.now(); if (kind === lastKind && kind.startsWith('drag') && now - lastPush < 1500) { lastPush = now; return; } lastPush = now; lastKind = kind; past.push(lookNow()); if (past.length > 40) past.shift(); future.length = 0; }
function step(from, to) { const l = from.pop(); if (!l) return; to.push(lookNow()); return wear(l); }
function wear(l) {
  l = structuredClone(l); lastKind = ''; const was = S.state.theme.preset || '';
  S.state.theme = l.theme; S.state.folder = l.folder; l.folderSync ? S.state.folderSync = l.folderSync : delete S.state.folderSync; l.classic ? S.state.classic = l.classic : delete S.state.classic;
  everyFolder(x => { const o = l.looks[x.id]; if (o) for (const k of ['look','design','color']) o[k] === undefined ? delete x[k] : x[k] = o[k]; }); refreshLaunchers(); if (!past.length) { delete S.state.beforeTheme; delete S.state.beforeFolder; delete S.state.beforeLooks; }
  if (was !== (l.theme.preset || '')) S.reopen(); S.overlay(); return done();
}
// ---- Minimal and Creative ----
const MODES = {
  minimal:{ style:'clean', accent:'#8fa8ff', shape:'rounded', radius:24, opacity:.8, fx:{}, mode:'minimal', folder:{ shape:'paper', finish:'classic', color:'#8fa8ff', veil:'frosted', alpha:.55, effect:'none', anim:'open' } },
  creative:{ style:'vivid', accent:'#ff4fd8', shape:'soft', radius:28, opacity:.84, fx:{ particles:'orbs', amount:.7, speed:.8, border:'comet', motion:'shimmer' }, mode:'creative', folder:{ skin:'violet', color:'#c04dff', effect:'glow', anim:'float' } } };
function setMode(name) {
  const s = S.state, now = s.theme.mode || ''; if (now === (name || '') ) return;
  if (!name) { const b = s.beforeMode; delete s.beforeMode; if (b) { remember('mode'); return wear(b); } s.theme.mode = ''; return done(); }
  if (!MODES[name]) return; if (!now) s.beforeMode = lookNow(); const keep = s.beforeMode; applyTheme(MODES[name], true); s.beforeMode = keep; return done();
}
// ---- real Windows folders ----
const LOCKED = () => [process.env.SystemRoot, process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.ProgramData].filter(Boolean).map(x => x.toLowerCase());
function folderProblem(p) { if (typeof p !== 'string' || !path.isAbsolute(p)) return 'Choose a folder first.'; try { if (!fs.statSync(p).isDirectory()) return 'That is not a folder.'; } catch { return "That folder can't be found any more."; } const low = path.resolve(p).toLowerCase(); if (path.dirname(p) === p) return "A whole drive can't have its icon changed. Choose a folder inside it."; if (LOCKED().some(x => low === x || low.startsWith(x + path.sep))) return 'That folder belongs to Windows or an installed program, so Lumipine leaves it alone.'; return ''; }
function iniText(buf) { return buf[0] === 0xff && buf[1] === 0xfe ? buf.toString('utf16le', 2) : buf[0] === 0xef && buf[1] === 0xbb ? buf.toString('utf8', 3) : buf.toString('latin1'); }
function withIcon(text, file) {   // set or remove just the icon lines, and keep whatever else the folder already had
  const lines = text.split(/\r?\n/), out = []; let inside = false, put_ = !file; for (const l of lines) { if (/^\s*\[/.test(l)) { inside = /^\s*\[\.ShellClassInfo\]/i.test(l); out.push(l); if (inside && !put_) { out.push(`IconResource=${file},0`); put_ = true; } continue; } if (inside && /^\s*Icon(Resource|File|Index)\s*=/i.test(l)) continue; out.push(l); }
  if (!put_) out.unshift('[.ShellClassInfo]', `IconResource=${file},0`); return out.join('\r\n').replace(/(\r\n)+$/, '') + '\r\n';
}
const attrib = (...a) => new Promise(ok => process.platform === 'win32' ? execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'attrib.exe'), a, { windowsHide:true }, () => ok()) : ok());
const tellExplorer = p => process.platform === 'win32' && execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Add-Type -Name S -Namespace N -MemberDefinition '[DllImport("shell32.dll", CharSet=CharSet.Unicode)] public static extern void SHChangeNotify(int e, uint f, string a, string b);'; [N.S]::SHChangeNotify(0x1000,0x5,$env:LUMI_DIR,$null); [N.S]::SHChangeNotify(0x8000000,0,$null,$null)`], { env:{ ...process.env, LUMI_DIR:p }, windowsHide:true }, () => {});
async function folderIcon(p, png) {
  const no = folderProblem(p); if (no) return { error:no }; const ini = path.join(p, 'desktop.ini'), item = (S.state.realFolders ||= []).find(x => x.path === p) || { path:p, name:path.basename(p) };
  let old = null; try { old = fs.readFileSync(ini); } catch {} if (!item.on) item.had = old ? old.toString('base64') : '';
  const file = path.join(dir('icons'), uid('f') + '.ico'); fs.writeFileSync(file, ico(png)); await attrib('-h', '-s', '-r', ini);
  fs.writeFileSync(ini, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(withIcon(old ? iniText(old) : '', file), 'utf16le')])); await attrib('+h', '+s', ini); await attrib('+r', p);
  Object.assign(item, { on:true, icon:file }); if (!S.state.realFolders.includes(item)) S.state.realFolders.push(item); tellExplorer(p); done(); return `"${item.name}" has its new icon. Windows can take a moment to show it.`;
}
async function folderNormal(p) {
  const item = (S.state.realFolders || []).find(x => x.path === p); if (!item) return; const ini = path.join(p, 'desktop.ini');
  if (item.on && fs.existsSync(p)) { await attrib('-h', '-s', '-r', ini); if (item.had) { fs.writeFileSync(ini, Buffer.from(item.had, 'base64')); await attrib('+h', '+s', ini); } else { fs.rmSync(ini, { force:true }); await attrib('-r', p); } tellExplorer(p); }
  S.state.realFolders = S.state.realFolders.filter(x => x !== item); done(); return `"${item.name}" has its normal icon again.`;
}
// draws a folder design at icon size, in a window nobody sees
function folderPicture(look) {
  return new Promise((ok, fail) => {
    const w = new BrowserWindow({ width:256, height:256, show:false, frame:false, transparent:true, webPreferences:{ offscreen:true, contextIsolation:true, nodeIntegration:false, sandbox:true } }); let shot = null, timer = setTimeout(() => finish(), 6000), ready = false;
    const finish = () => { clearTimeout(timer); if (!w.isDestroyed()) w.destroy(); shot && !shot.isEmpty() ? ok(shot.resize({ width:256, height:256, quality:'best' }).toPNG()) : fail(new Error('no picture')); };
    w.webContents.on('paint', (e, d, img) => { shot = img; if (ready) { ready = false; setTimeout(finish, 160); } });
    w.loadFile('foldericon.html').then(() => w.webContents.executeJavaScript(`showFolder(${JSON.stringify(C.folder(look))})`)).then(() => { ready = true; w.webContents.invalidate(); }).catch(fail);
  });
}
const freeName = (folder, name, ext) => { let p = path.join(folder, name + ext), i = 2; while (fs.existsSync(p)) p = path.join(folder, `${name} (${i++})${ext}`); return p; };
async function shortcut({ target, look, name, where }, win) {
  try { if (!fs.statSync(target).isDirectory()) throw 0; } catch { return { error:'Choose a folder first.' }; }
  let to = app.getPath('desktop'); if (where === 'pick') { const r = await dialog.showOpenDialog(win, { properties:['openDirectory'], title:'Where should the shortcut go?', buttonLabel:'Put it here' }); if (!r.filePaths[0]) return ''; to = r.filePaths[0]; }
  const file = path.join(dir('icons'), uid('f') + '.ico'); fs.writeFileSync(file, ico(await folderPicture(look))); const lnk = freeName(to, fileName(name || path.basename(target)), '.lnk');
  if (process.platform !== 'win32') return { error:'Shortcuts can only be made on Windows.' };
  return shell.writeShortcutLink(lnk, 'create', { target, icon:file, iconIndex:0, description:'Made with Lumipine' }) ? `Shortcut "${path.basename(lnk, '.lnk')}" is ${where === 'pick' ? 'in that folder' : 'on your desktop'}.` : { error:"Windows didn't let me make a shortcut there." };
}
// ---- where everything is kept ----
const sizeOf = d => { let n = 0, c = 0; for (const f of fs.readdirSync(d, { withFileTypes:true })) if (f.isFile()) { n += fs.statSync(path.join(d, f.name)).size; c++; } return { bytes:n, files:c }; };
function unused() {   // pictures nothing points at any more, not even an older backup
  const text = JSON.stringify(S.state) + JSON.stringify(past) + autoList().map(x => fs.readFileSync(path.join(autoDir(), x.file), 'utf8')).join(''), out = [];
  for (const k of ['pictures','icons']) for (const f of fs.readdirSync(dir(k))) if (!text.includes(f) && Date.now() - fs.statSync(path.join(dir(k), f)).mtimeMs > 6e4 && !/^f.*\.ico$/.test(f)) out.push(path.join(dir(k), f)); return out;
}
function storage() { const main = path.join(app.getPath('userData'), 'layout.json'), junk = unused(); let st = { size:0, mtimeMs:Date.now() }; try { st = fs.statSync(main); } catch {} return { where:app.getPath('userData'), saved:st.mtimeMs, settings:st.size, pictures:sizeOf(dir('pictures')), icons:sizeOf(dir('icons')), backups:sizeOf(autoDir()), junk:{ files:junk.length, bytes:junk.reduce((n, f) => n + fs.statSync(f).size, 0) }, recovered:S.recovered() }; }
// ---- layouts: a layout remembers which widgets are out, where, and the look around them ----
const snapshot = () => structuredClone({ folderSync:S.state.folderSync, theme:S.state.theme, folder:S.state.folder, classic:S.state.classic, widgets:S.state.widgets });
function stash() {   // before leaving a setup, keep it exactly as it is now
  const s = S.state; s.shelf ||= {}; s.widgets.forEach(w => s.shelf[w.id] = structuredClone(w.data));
  const on = s.layouts.find(l => l.id === s.activeLayout);
  if (on) Object.assign(on, snapshot()); else put(s.layouts, { id:'last', name:'Previous setup', auto:true, ...snapshot() });
}
const LOOK_KEYS = ['side','look','face','bare','h24','seconds','record'];   // how a widget looks belongs to the layout, what is in it does not
function applyLayout(l) {
  const s = S.state, target = structuredClone(l); stash();
  Object.assign(s, { folderSync:target.folderSync, theme:target.theme, folder:target.folder, classic:target.classic, beforeArrange:undefined, beforeTheme:undefined });
  // notes, tasks and shortcuts always come back in their newest version, whichever layout they were edited in
  S.setWidgets(target.widgets.map(w => { const now = s.shelf[w.id]; if (!now) return w; const data = { ...now }; for (const k of LOOK_KEYS) w.data[k] === undefined ? delete data[k] : data[k] = w.data[k]; return { ...w, data }; }));
  s.activeLayout = l.id;
  const used = new Set(s.layouts.flatMap(x => x.widgets.map(w => w.id))); for (const k of Object.keys(s.shelf)) if (!used.has(k)) delete s.shelf[k];
  S.reopen(); S.overlay(); S.tray(); return done();
}
// ready-made setups, drawn on a 1920 x 1040 desktop and scaled to fit
const RIVAL = { theme:{ style:'clash', accent:'#1ea2ff', accent2:'#ff2b3a', shape:'soft', radius:24, opacity:.84, fx:{ particles:'embers', amount:.6, speed:1.1 } }, folder:{ skin:'cobalt', color:'#1ea2ff', effect:'glow', anim:'pulse' } };
const KEEP_THEME = { style:'castle', accent:'#6fd6df', shape:'rounded', radius:20, opacity:.86, fx:{ particles:'fireflies', amount:.5, speed:.7, border:'glow' } }, KEEP_FOLDER = { skin:'nightpeaks', color:'#6fd6df', effect:'glow', anim:'open' };
const DOCK_START = [{ kind:'launcher', name:'Launcher' }, { kind:'quick', name:'Quick Launch' }, { kind:'panel', name:'Lumipine' }];
const STARTERS = {
  gaming:{ name:'Game night', theme:{ style:'neon', accent:'#ff3d9a', shape:'cut', fx:{ particles:'embers', border:'comet', amount:.7 } }, widgets:[['launcher',40,40,980,620],['discord',1050,40,830,620],['spotify',40,690,360,310],['system',430,690,320,310],['clock',780,690,360,210],['quick',1170,690,400,270]] },
  focus:{ name:'Deep focus', theme:{ style:'midnight', accent:'#7fb2ff', shape:'rounded', fx:{ particles:'stars', amount:.6 } }, widgets:[['clock',40,40,400,230],['todo',40,300,400,460],['notes',470,40,420,720],['calendar',920,40,420,312],['countdown',920,382,420,200],['lofi',1430,40,440,690]] },
  music:{ name:'Music room', theme:{ style:'synthwave', accent:'#ff5fb0', shape:'soft', fx:{ particles:'orbs', border:'pulse' } }, widgets:[['spotify',60,60,400,540,{ look:'turntable' }],['lofi',520,60,460,700],['clock',1040,60,420,240],['gallery',1040,340,520,232],['weather',1040,610,420,226]] },
  snowy:{ name:'Snowy village', folder:{"skin": "icecrystal", "color": "#6fc3ff", "effect": "glow", "anim": "open"}, theme:{"style": "snowfall", "accent": "#6fc3ff", "accent2": "#ffc46b", "shape": "soft", "radius": 24, "opacity": 0.8, "fx": {"particles": "snow", "amount": 0.8, "speed": 0.8, "border": "glow"}}, widgets:[["clock", 50, 50, 300, 330, {"face": "stack", "bare": true}], ["globe", 1450, 60, 420, 500, {}], ["weather", 50, 800, 400, 200, {}], ["mymusic", 1250, 590, 620, 420, {}], ["search", 700, 40, 520, 96, {}]] },
  cozy:{ name:'By the fire', folder:{"skin": "goldembers", "color": "#ff9d4d", "effect": "glow", "anim": "open"}, theme:{"style": "hearth", "accent": "#ff9d4d", "accent2": "#e0303f", "shape": "rounded", "radius": 22, "opacity": 0.84, "fx": {"particles": "embers", "amount": 0.45, "speed": 0.6, "border": "glow"}}, widgets:[["clock", 50, 50, 300, 330, {"face": "stack", "bare": true}], ["xtree", 60, 420, 430, 590, {}], ["mymusic", 1250, 60, 620, 430, {"look": "vinyl"}], ["notes", 1480, 720, 390, 280, {}], ["search", 620, 40, 520, 96, {}]] },
  castle:{ name:'Midnight keep', folder:KEEP_FOLDER, theme:KEEP_THEME, widgets:[['clock',50,50,300,330,{ face:'stack', bare:true }],['weather',50,800,400,200],['lofi',1480,50,390,640],['notes',1480,720,390,280],['search',700,40,520,96],['dock',610,900,700,120,{ look:'glass', side:'bottom' }]] },
  rival:{ name:'Rival storm', folder:RIVAL.folder, theme:RIVAL.theme, widgets:[['clock',1500,40,380,190,{"face": "classic"}],['system',1500,250,380,250],['weather',1500,520,380,210],['spotify',30,862,560,164,{ look:'compact' }],['search',710,40,500,96],['dock',610,900,700,120,{"look": "neon", "side": "bottom"}]] },
  modemin:{ name:'Minimal', folder:MODES.minimal.folder, theme:MODES.minimal, widgets:[['clock',60,60,300,380,{ face:'stack', bare:true }],['search',610,60,700,112],['weather',1470,60,390,210],['todo',60,500,380,440],['spotify',1470,310,390,250],['favorites',610,850,700,150]] },
  modecre:{ name:'Creative', folder:MODES.creative.folder, theme:MODES.creative, widgets:[['clock',620,24,680,260,{ face:'neon', bare:true }],['launcher',480,310,960,640],['spotify',40,60,400,540,{ look:'turntable' }],['lofi',1480,60,400,640],['quick',40,640,400,280],['system',1480,730,400,270]] },
  minimal:{ name:'Clean desk', theme:{ style:'light', accent:'#3b82f6', shape:'rounded', fx:{} }, widgets:[['search',610,60,700,112],['clock',60,60,360,210],['weather',1470,60,390,210],['favorites',610,850,700,198 - 28]] }
};
function starter(key) {
  const p = STARTERS[key]; if (!p) return;
  const a = screen.getPrimaryDisplay().workArea, k = Math.min(a.width / 1920, a.height / 1040), old = new Map();
  for (const w of S.state.widgets) if (!old.has(w.type)) old.set(w.type, w);
  const widgets = p.widgets.map(([type, x, y, w, h, data]) => { const have = old.get(type); return { ...(have ? { id:have.id } : { id:uid('w') }), type, x:Math.round(a.x + x * k), y:Math.round(a.y + y * k), w:Math.max(200, Math.round(w * k)), h:Math.max(110, Math.round(h * k)), data:{ ...(type === 'dock' ? { items:DOCK_START } : {}), ...structuredClone(have?.data || {}), ...data } }; });
  const l = put(S.state.layouts, { id:uid('l'), name:p.name, theme:{ ...C.theme(p.theme), bg:'' }, folder:p.folder ? C.folder(p.folder) : S.state.folder, widgets });
  return applyLayout(l);
}
// ---- wallpaper and lock screen ----
const ps = (script, env) => new Promise(ok => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { env:{ ...process.env, ...env }, windowsHide:true, timeout:20000 }, (err, out) => ok(!err && /True/.test(out))));
const DESK = `Add-Type -Name W -Namespace N -MemberDefinition '[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern bool SystemParametersInfo(int a, int b, string c, int d);'; [N.W]::SystemParametersInfo(20, 0, $env:LUMI_WALL, 3)`;
// Windows' own lock screen setting, through its WinRT interface
const LOCK = `$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Runtime.WindowsRuntime; $m=[System.WindowsRuntimeSystemExtensions].GetMethods();
$op=($m|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'})[0]; $act=($m|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and !$_.IsGenericMethod})[0];
[Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]|Out-Null; [Windows.System.UserProfile.LockScreen,Windows.System.UserProfile,ContentType=WindowsRuntime]|Out-Null;
$t=$op.MakeGenericMethod([Windows.Storage.StorageFile]).Invoke($null,@([Windows.Storage.StorageFile]::GetFileFromPathAsync($env:LUMI_WALL))); $t.Wait(); $a=$act.Invoke($null,@([Windows.System.UserProfile.LockScreen]::SetImageFileAsync($t.Result))); $a.Wait(); 'True'`;
async function wallpaper({ image, target, name }, win) {
  const data = bytes(image, 'jpeg');
  if (target === 'save') {
    const r = await dialog.showSaveDialog(win, { defaultPath:path.join(app.getPath('pictures'), fileName(name) + '.jpg'), filters:[{ name:'Picture', extensions:['jpg'] }] });
    if (r.canceled) return ''; fs.writeFileSync(r.filePath, data); return 'Picture saved.';
  }
  const to = path.join(app.getPath('pictures'), `Lumipine ${target === 'lock' ? 'lock screen' : 'wallpaper'} ${Date.now().toString(36)}.jpg`); fs.writeFileSync(to, data);
  if (process.platform !== 'win32') return 'Saved to your Pictures folder. Setting it only works on Windows.';
  if (target === 'lock') { if (await ps(LOCK, { LUMI_WALL:to })) return 'Lock screen set.'; shell.openExternal('ms-settings:lockscreen'); return `Windows wouldn't let the app set it. The picture is in your Pictures folder, and the lock screen settings are open so you can pick it.`; }
  return await ps(DESK, { LUMI_WALL:to }) ? 'Desktop wallpaper set.' : "Windows didn't accept it. The picture is in your Pictures folder.";
}
// ---- icons ----
function ico(png) {   // an .ico holding the picture at every size Windows asks for
  const img = nativeImage.createFromBuffer(png), parts = [256, 128, 64, 48, 32, 16].map(s => [s, img.resize({ width:s, height:s, quality:'best' }).toPNG()]);
  const head = Buffer.alloc(6 + parts.length * 16); head.writeUInt16LE(1, 2); head.writeUInt16LE(parts.length, 4); let at = head.length;
  parts.forEach(([s, b], i) => { const o = 6 + i * 16; head[o] = head[o + 1] = s % 256; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(b.length, o + 8); head.writeUInt32LE(at, o + 12); at += b.length; });
  return Buffer.concat([head, ...parts.map(p => p[1])]);
}
// ---- sharing whole setups ----
function setupData(id, shot) {
  const s = S.state, l = s.layouts.find(x => x.id === id) || snapshot(), a = S.workArea(), t = l.theme; let picture = ''; if (t.bg) try { picture = dataUrl(t.bg, 1100); } catch {}
  const used = new Set(l.widgets.filter(w => w.type === 'custom').map(w => w.data.design));
  return C.layout({ preset:t.preset || '', theme:{ ...t, picture }, folder:l.folder, sync:l.folderSync?.on ? l.folderSync.mode : '', w:a.width, h:a.height, widgets:l.widgets.map(w => ({ ...w, x:w.x - a.x, y:w.y - a.y })), designs:s.designs.filter(d => used.has(d.id)), shot });
}
function keepSetup(c) {   // turn a shared setup into one of my layouts, sized for this screen and holding my own content
  const s = S.state, d = c.data, a = S.workArea(), k = Math.min(a.width / d.w, a.height / d.h), ox = a.x + (a.width - d.w * k) / 2, oy = a.y + (a.height - d.h * k) / 2, taken = new Set(), ids = {};
  for (const x of d.designs) { const same = s.designs.find(y => y.from === x.id && y.name === x.name); ids[x.id] = same?.id || put(s.designs, { ...x, id:uid('m'), from:x.id, author:c.author }).id; }
  let bg = ''; if (d.theme.picture) { bg = path.join(dir('pictures'), uid('p') + '.jpg'); try { fs.writeFileSync(bg, bytes(d.theme.picture, 'jpeg')); } catch { bg = ''; } }
  const { picture, ...look } = d.theme, widgets = d.widgets.map(w => {
    const mine = w.type !== 'custom' && s.widgets.find(z => z.type === w.type && !taken.has(z.id)); if (mine) taken.add(mine.id); const data = { ...structuredClone(mine?.data || {}) }; for (const q of LOOK_KEYS) delete data[q];
    return { ...w, id:mine?.id || uid('w'), x:Math.round(ox + w.x * k), y:Math.round(oy + w.y * k), w:Math.max(90, Math.round(w.w * k)), h:Math.max(60, Math.round(w.h * k)), data:{ ...(w.type === 'dock' ? { items:DOCK_START } : {}), ...data, ...w.data, ...(w.type === 'custom' ? { design:ids[w.data.design] } : {}) } }; }).filter(w => w.type !== 'custom' || w.data.design);
  return put(s.layouts, { id:uid('l'), name:c.name, author:c.author, shot:d.shot, theme:{ opacity:.88, ...look, bg, ...(d.preset ? { preset:d.preset } : {}) }, folder:d.folder, folderSync:d.sync ? { on:true, mode:d.sync } : undefined, widgets });
}
// photographs of my widgets for the setup's picture. Anything private is blurred here, before it goes anywhere.
const PRIVATE = ['notes','todo','discord','web','folder','launcher','photo','gallery','countdown','favorites','weather','calendar','custom'];
async function shots() {
  const a = S.workArea(), out = [];
  for (const w of S.state.widgets) { const win = S.wins.get(w.id); if (!win || !win.isVisible()) continue; let img = await win.webContents.capturePage(); if (img.isEmpty()) continue; const z = img.getSize(), clear = !PRIVATE.includes(w.type), small = clear ? null : img.resize({ width:Math.max(6, Math.round(z.width / 22)), quality:'good' });
    if (z.width > 900) img = img.resize({ width:900, quality:'best' }); out.push({ id:w.id, type:w.type, name:w.data.title || '', x:w.x - a.x, y:w.y - a.y, w:w.w, h:w.h, img:img.toDataURL(), ...(small ? { blur:small.toDataURL() } : {}) }); }
  return { w:a.width, h:a.height, list:out };
}
// ---- backup and restore ----
const KEEP = ['theme','folder','folderSync','folders','icons','designs','themes','layouts','widgets','hotkeys','shelf','activeLayout','classic','locked','onTop','closeAction','market','sharer','realFolders','beforeMode','shade','rest','snap','iconStyle','walls','perf','posted','liked','profile','pads','start','modTrack'];
const PICKEYS = ['src','bg','file','icon','cover','img','image'], isPic = v => typeof v === 'string' && path.isAbsolute(v) && !v.startsWith('\\\\') && /\.(png|jpe?g|webp|gif|bmp)$/i.test(v);
function eachPicture(o, fn) { if (Array.isArray(o)) o.forEach(x => eachPicture(x, fn)); else if (Array.isArray(o?.pictures) && o.pictures.some(isPic)) { o.pictures = o.pictures.map(v => isPic(v) ? fn(v) ?? v : v); const { pictures, ...rest } = o; eachPicture(rest, fn); } else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (PICKEYS.includes(k) && isPic(v)) { const n = fn(v); if (n !== undefined) o[k] = n; } else if (v && typeof v === 'object') eachPicture(v, fn); } }
function pack(withPictures) {
  const state = structuredClone(Object.fromEntries(KEEP.filter(k => S.state[k] !== undefined).map(k => [k, S.state[k]]))), pictures = {}; let total = 0;
  if (withPictures) eachPicture(state, p => { if (pictures[p]) return; try { const n = fs.statSync(p).size; if (n > 12e6 || total + n > 80e6) return; pictures[p] = fs.readFileSync(p).toString('base64'); total += n; } catch {} });
  if (favs().length) state.favorites = favs();
  return { lumiBackup:1, made:new Date().toISOString(), widgets:state.widgets.length, state, pictures };
}
const isBackup = b => b?.lumiBackup === 1 && b.state && typeof b.state === 'object' && Array.isArray(b.state.widgets) && b.state.theme && typeof b.state.theme === 'object';
const autoDir = () => dir('backups');
function autoList() { return fs.readdirSync(autoDir()).filter(f => /^(auto|before)-[\dT-]+\.json$/.test(f)).map(f => { const p = path.join(autoDir(), f), st = fs.statSync(p); let n = 0; try { n = JSON.parse(fs.readFileSync(p, 'utf8')).widgets; } catch {} return { file:f, at:st.mtimeMs, kind:f.split('-')[0], widgets:n }; }).sort((a, b) => b.at - a.at); }
function autoSave(kind = 'auto') {
  const old = autoList(); if (kind === 'auto' && old.some(x => x.kind === 'auto' && Date.now() - x.at < 20 * 36e5)) return;
  fs.writeFileSync(path.join(autoDir(), `${kind}-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`), JSON.stringify(pack(false)));
  for (const k of ['auto','before']) autoList().filter(x => x.kind === k).slice(k === 'auto' ? 7 : 4).forEach(x => fs.rmSync(path.join(autoDir(), x.file), { force:true }));
}
function restore(b) {   // everything, exactly as it was saved
  autoSave('before'); const n = structuredClone(b.state), fresh = {};
  eachPicture(n, p => { if (fresh[p]) return fresh[p]; if (fs.existsSync(p) || typeof b.pictures?.[p] !== 'string') return; const to = path.join(dir('pictures'), uid('r') + path.extname(p).toLowerCase()); fs.writeFileSync(to, Buffer.from(b.pictures[p], 'base64')); return fresh[p] = to; });
  const ok = id => typeof id === 'string' && /^[a-z0-9]{1,40}$/i.test(id), num = v => Number.isFinite(v), tidy = list => (Array.isArray(list) ? list : []).filter(w => w && typeof w === 'object' && ok(w.id) && S.SIZES[w.type]).map(w => ({ ...w, x:num(w.x) ? w.x : 40, y:num(w.y) ? w.y : 40, w:num(w.w) ? w.w : S.SIZES[w.type][0], h:num(w.h) ? w.h : S.SIZES[w.type][1], data:w.data && typeof w.data === 'object' ? w.data : {} }));
  for (const k of KEEP) if (n[k] === undefined) delete S.state[k]; else S.state[k] = n[k];
  for (const k of ['designs','icons','folders','themes','layouts']) S.state[k] = (Array.isArray(n[k]) ? n[k] : []).filter(x => x && ok(x.id));
  S.state.layouts = S.state.layouts.map(l => ({ ...l, widgets:tidy(l.widgets) })); S.setWidgets(tidy(n.widgets)); S.state.folder = C.folder(n.folder); S.state.hotkeys = (Array.isArray(n.hotkeys) ? n.hotkeys : []).map(h => S.hotkeys.clean(h, true)).filter(Boolean);
  if (Array.isArray(n.favorites)) { fs.writeFileSync(favFile(), JSON.stringify(n.favorites)); favCache = null; }
  for (const k of ['beforeTheme','beforeFolder','beforeLooks','beforeArrange']) delete S.state[k];
  S.hotkeys.apply(); S.reopen(); S.overlay(); S.tray(); return done();
}
function looksOnly(b) {   // somebody else's backup: keep how it looks, drop everything it contains or could open
  const s = b.state, used = new Set(s.widgets.map(w => w?.data?.design)); const t = s.theme; let picture = ''; const raw = b.pictures?.[t.bg]; if (typeof raw === 'string') { const i = nativeImage.createFromBuffer(Buffer.from(raw, 'base64')); if (!i.isEmpty()) { const z = i.getSize(); picture = 'data:image/jpeg;base64,' + (z.width > 1400 ? i.resize({ width:1400, quality:'best' }) : i).toJPEG(82).toString('base64'); } }
  const xs = s.widgets.map(w => (w.x || 0) + (w.w || 0)), ys = s.widgets.map(w => (w.y || 0) + (w.h || 0));
  return C.clean({ kind:'layout', name:'Imported setup', data:{ preset:t.preset, theme:{ ...t, picture }, folder:s.folder, sync:s.folderSync?.on ? s.folderSync.mode : '', w:Math.max(1280, ...xs), h:Math.max(720, ...ys), widgets:s.widgets, designs:(s.designs || []).filter(d => used.has(d?.id)) } });
}
let waiting = null;   // a backup file that has been opened but not used yet
// ---- sharing ----
function creation(kind, id, meta = {}) {
  const s = S.state; let name = 'My theme', data;
  if (kind === 'theme') { const t = s.themes.find(x => x.id === id); name = t?.name || name; data = t?.data || currentTheme(); }
  if (kind === 'widget') { const d = s.designs.find(x => x.id === id); name = d?.name; data = d; }
  if (kind === 'icon') { const i = s.icons.find(x => x.id === id); name = i?.name; data = i?.spec; }
  if (kind === 'folder') { const f = s.folders.find(x => x.id === id); name = f?.name || 'My folder'; data = f?.data || s.folder; }
  if (kind === 'layout') { const l = s.layouts.find(x => x.id === id); name = l?.name || 'My setup'; data = setupData(id, meta.shot || l?.shot); }
  if (kind === 'profile') { const p = s.profile; if (!p) return null; name = p.name; data = p; meta.author = p.name; }
  if (kind === 'wallpaper') { name = meta.name || 'My wallpaper'; data = meta.wall; }
  return C.clean({ kind, handle:s.profile?.handle, name:meta.name || name, author:meta.author || s.profile?.name, about:meta.about, data });
}
function install(raw) {
  const c = C.clean(raw); if (!c) return { error:"That isn't a Lumipine creation." };
  const s = S.state, base = { id:uid('m'), name:c.name, author:c.author };
  if (c.kind === 'theme') put(s.themes, { ...base, data:c.data });
  if (c.kind === 'widget') put(s.designs, { ...base, ...c.data });
  if (c.kind === 'icon') put(s.icons, { ...base, spec:c.data });
  if (c.kind === 'folder') put(s.folders, { ...base, data:c.data });
  if (c.kind === 'layout') { base.id = keepSetup(c).id; S.tray(); }
  return done({ kind:c.kind, name:c.name, id:base.id });
}
const repoOk = r => /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/.test(r);
const builtInRepo = () => { try { return JSON.parse(fs.readFileSync(path.join(HERE, 'market.json'), 'utf8')).repo || ''; } catch { return ''; } };
const repo = () => { const r = S.state.market?.repo || builtInRepo(); return repoOk(r) ? r : ''; };
async function market() {
  const featured = JSON.parse(fs.readFileSync(path.join(HERE, 'featured.json'), 'utf8')).map(C.clean).filter(Boolean);
  if (!repo()) return { repo:'', featured, items:[] };
  try {
    const r = await fetch(`https://raw.githubusercontent.com/${repo()}/main/index.json`, { signal:AbortSignal.timeout(12000), cache:'no-store' });
    if (!r.ok) return { repo:repo(), featured, items:[], error:r.status === 404 ? 'No marketplace was found at that address yet.' : "The marketplace didn't answer. Try again later." };
    const text = await r.text(); if (text.length > 12e6) throw new Error('too big');
    const list = JSON.parse(text); return { repo:repo(), featured, items:(Array.isArray(list) ? list : []).slice(0, 1000).map(x => { const c = C.clean(x); return c && { ...c, added:C.str(x.added, 10), ...(Number.isInteger(x.post) ? { post:x.post } : {}), ...(/^[A-Za-z0-9-]{1,39}$/.test(x.by || '') ? { by:x.by } : {}), ...(['jpg','png'].includes(x.full) && Number.isInteger(x.post) ? { fullUrl:`https://raw.githubusercontent.com/${repo()}/main/images/${x.post}-full.${x.full}` } : {}), ...(Number.isInteger(x.shot) ? { shotUrl:`https://raw.githubusercontent.com/${repo()}/main/images/${x.shot}.jpg` } : {}) }; }).filter(Boolean) };
  } catch { return { repo:repo(), featured, items:[], error:"Couldn't reach the marketplace. Check your internet." }; }
}

function openFile(p) {
  if (fs.statSync(p).size > 130e6) throw 0; const x = JSON.parse(fs.readFileSync(p, 'utf8'));
  if (isBackup(x)) { waiting = x; return { backup:true, made:C.str(x.made, 30), widgets:x.state.widgets.length, style:C.theme(x.state.theme).style, accent:C.theme(x.state.theme).accent }; } return install(x);
}
// ---- community: favorites are kept whole on this PC, likes live on the marketplace itself ----
const favFile = () => path.join(app.getPath('userData'), 'favorites.json'); let favCache = null, likeCache = null;
const favs = () => { if (!favCache) try { favCache = JSON.parse(fs.readFileSync(favFile(), 'utf8')).map(x => { const c = C.clean(x); return c && { ...c, post:Number.isInteger(x.post) ? x.post : undefined, by:C.str(x.by, 39) || undefined, fullUrl:x.fullUrl, shotUrl:x.shotUrl, at:x.at || 0 }; }).filter(Boolean); } catch { favCache = []; } return favCache; };
const keyOf = c => [c.kind, c.author || '', c.name].join('|');
async function likes(fresh) {
  if (!repo()) return {}; if (!fresh && likeCache?.repo === repo() && Date.now() - likeCache.at < 6e5) return likeCache.map; const map = {};
  for (let p = 1; p <= 3; p++) { const r = await fetch(`https://api.github.com/repos/${repo()}/issues?state=all&labels=approved&per_page=100&page=${p}`, { headers:{ accept:'application/vnd.github+json' }, signal:AbortSignal.timeout(12000) }); if (!r.ok) throw new Error('likes ' + r.status); const l = await r.json(); for (const x of l) if (Number.isInteger(x.number)) map[x.number] = Math.max(0, (x.reactions?.['+1'] | 0) + (x.reactions?.heart | 0)); if (l.length < 100) break; }
  likeCache = { repo:repo(), at:Date.now(), map }; return map;
}
const ACTIONS = {
  favs, favToggle:raw => { const c = C.clean(raw); if (!c) return favs(); const i = favs().findIndex(x => keyOf(x) === keyOf(c)); i >= 0 ? favCache.splice(i, 1) : favCache.unshift({ ...c, post:Number.isInteger(raw.post) ? raw.post : undefined, by:raw.by, fullUrl:raw.fullUrl, shotUrl:raw.shotUrl, at:Date.now() }); favCache = favCache.slice(0, 300); fs.writeFileSync(favFile() + '.tmp', JSON.stringify(favCache)); fs.renameSync(favFile() + '.tmp', favFile()); return favCache; },
  profileSave:p => { const name = C.str(p.name, 30).trim(); if (!name) return { error:'Type a name first.' }; const h = String(p.handle || '').trim(); if (h && !C.handle(h)) return { error:'A username is 3 to 20 letters, numbers or underscores.' }; S.state.profile = { name, handle:C.handle(h), github:/^[A-Za-z0-9-]{1,39}$/.test(p.github || '') ? p.github : '', ...C.profile(p) }; S.state.sharer = name; return done(S.state.profile); },
  shareWall:async ({ file, scene, name, about }) => { if (!repo()) return { error:'Connect a marketplace first, at the top of the Community page.' }; const src = file && S.state.walls?.list.some(w => w.file === file) ? file : null; if (!src) return { error:'Choose one of your own pictures.' }; const img = nativeImage.createFromPath(src); if (img.isEmpty()) return { error:"That picture couldn't be opened." }; const z = img.getSize(); let thumb = ''; for (const [w, q] of [[720, 80], [640, 72], [560, 62], [480, 50], [400, 40]]) { thumb = 'data:image/jpeg;base64,' + (z.width > w ? img.resize({ width:w, quality:'best' }) : img).toJPEG(q).toString('base64'); if (thumb.length < 50000) break; }
    const c = creation('wallpaper', null, { name, about, wall:{ thumb, w:z.width, h:z.height } }); if (!c || !c.data.thumb) return { error:"That picture couldn't be used." }; S.state.posted = [{ kind:'wallpaper', name:c.name, at:Date.now() }, ...(S.state.posted || [])].slice(0, 100); done(); clipboard.writeText('```json\n' + JSON.stringify(c) + '\n```'); shell.showItemInFolder(src); shell.openExternal(`https://github.com/${repo()}/issues/new?title=${encodeURIComponent('Share: ' + c.name)}`); return 'Copied. In the page that opens, paste into the box, then drag the picture from the folder into the same box and press Create.'; },
  wallGet:async raw => { const c = C.clean(raw); if (c?.kind !== 'wallpaper') return { error:"That isn't a wallpaper." }; let buf = null, ext = '.jpg'; const m = String(raw.fullUrl || '').match(/^https:\/\/raw\.githubusercontent\.com\/([^/]+\/[^/]+)\/main\/images\/\d+-full\.(jpg|png)$/); if (m && m[1] === repo()) try { const r = await fetch(raw.fullUrl, { signal:AbortSignal.timeout(30000) }); const b = Buffer.from(await r.arrayBuffer()); if (r.ok && b.length < 2e7 && !nativeImage.createFromBuffer(b).isEmpty()) { buf = b; ext = '.' + m[2]; } } catch {} if (!buf) { buf = Buffer.from(c.data.thumb.split(',')[1] || '', 'base64'); if (/^data:image\/png/.test(c.data.thumb)) ext = '.png'; if (/^data:image\/webp/.test(c.data.thumb)) ext = '.webp'; }
    const id = uid('w'), to = path.join(dir('wallpapers'), id + ext); fs.writeFileSync(to, buf); (S.state.walls ||= { list:[], per:{}, every:0, shuffle:false, fit:'fill', from:'mine' }).list.push({ id, name:c.name, author:c.author, file:to }); return done({ id, name:c.name, kind:'wallpaper' }); },
  likes:async fresh => { try { return await likes(fresh); } catch { return likeCache?.map || {}; } }, like:n => { if (!repo() || !Number.isInteger(n)) return ''; S.state.liked = [...new Set([...(S.state.liked || []), `${repo()}#${n}`])].slice(-2000); likeCache = null; shell.openExternal(`https://github.com/${repo()}/issues/${n}`); return done('Your browser is opening the post. Press the smiley there and pick the thumbs up, and everyone sees your like.'); },
  mode:setMode, lookBack:() => step(past, future), lookForward:() => step(future, past), lookSteps:() => ({ back:past.length, forward:future.length }),
  pictureRaw:p => { const i = nativeImage.createFromPath(String(p)); if (i.isEmpty()) return ''; const z = i.getSize(), k = Math.min(1, 512 / Math.max(z.width, z.height)); return (k < 1 ? i.resize({ width:Math.round(z.width * k), quality:'best' }) : i).toDataURL(); },
  realPick:async (_, win) => { const r = await dialog.showOpenDialog(win, { properties:['openDirectory'], title:'Choose a folder' }); const p = r.filePaths[0]; return p ? { path:p, name:path.basename(p) || p, problem:folderProblem(p) } : null; },
  realIcon:async ({ path:p, look }) => { const no = folderProblem(p); return no ? { error:no } : folderIcon(p, await folderPicture(look)); }, realNormal:folderNormal, realShortcut:shortcut, realOpen:p => { if (typeof p === 'string' && path.isAbsolute(p) && fs.existsSync(p) && fs.statSync(p).isDirectory()) shell.openPath(p); },
  realLauncher:({ path:p, name, look }) => { try { if (!fs.statSync(p).isDirectory()) throw 0; } catch { return { error:'Choose a folder first.' }; } const w = S.state.widgets.find(x => x.type === 'launcher'); if (!w) return { error:'Add the Launcher widget first, then try again.' }; w.data.space ||= { items:[] }; w.data.space.items ||= []; const have = w.data.space.items.find(x => x.path === p), item = { id:have?.id || uid('s'), type:'link', dir:true, name:C.str(name).trim() || path.basename(p), path:p, look:C.folder(look) }; have ? Object.assign(have, item) : w.data.space.items.push(item); S.reload(w.id); done(); return `"${item.name}" is in your launcher, under Files.`; },
  folderPng:async ({ look, name }, win) => { const png = await folderPicture(look), r = await dialog.showSaveDialog(win, { defaultPath:path.join(app.getPath('pictures'), fileName(name) + '.ico'), filters:[{ name:'Windows icon', extensions:['ico'] }, { name:'Picture', extensions:['png'] }] }); if (r.canceled) return ''; fs.writeFileSync(r.filePath, /\.png$/i.test(r.filePath) ? png : ico(png)); return 'Saved ' + path.basename(r.filePath); },
  storage, storageFolder:() => shell.openPath(app.getPath('userData')),
  tidy:async (_, win) => { const list = unused(); if (!list.length) return 'Nothing to clean up.'; const r = await dialog.showMessageBox(win, { type:'question', buttons:['Cancel','Delete'], defaultId:0, cancelId:0, message:`Delete ${list.length} unused picture${list.length === 1 ? '' : 's'}?`, detail:"These are copies Lumipine made that no widget, theme or backup uses any more. Your own pictures are not touched." }); if (r.response !== 1) return ''; list.forEach(f => fs.rmSync(f, { force:true })); return 'Cleaned up.'; },
  resetLook:() => { applyTheme({ style:'glass', accent:'#7c6cff', opacity:.88, radius:20 }); S.state.folder = C.folder({ skin:'emerald', color:'#1ff0a0', anim:'open' }); delete S.state.folderSync; return done(); },
  resetAll:async (_, win) => { const r = await dialog.showMessageBox(win, { type:'warning', buttons:['Cancel','Start over'], defaultId:0, cancelId:0, message:'Start over from scratch?', detail:'All widgets, notes, tasks, themes and hotkeys are removed. A backup is saved first, so you can go back from the Backup page.' }); if (r.response !== 1) return ''; restore({ state:S.fresh(), pictures:{} }); return 'Lumipine is like new again.'; },
  folderSync:p => { remember('sync'); S.state.folderSync = { on:p.on === true, mode:p.mode === 'same' ? 'same' : 'shades' }; done(); return refreshLaunchers(); },
  clockSet:({ id, p, size }) => { const w = S.state.widgets.find(x => x.id === id && x.type === 'clock'); if (!w) return; for (const [k, v] of Object.entries(p || {})) if (['face','zone','zones','h24','seconds','bare','label'].includes(k)) v == null || v === '' ? delete w.data[k] : w.data[k] = Array.isArray(v) ? v.map(x => C.str(x, 60)).slice(0, 6) : typeof v === 'string' ? C.str(v, 60) : v === true;
    const win = S.wins.get(id); if (size) { w.w = Math.round(C.num(size[0], 120, 1600, 300)); w.h = Math.round(C.num(size[1], 90, 1200, 200)); win?.setBounds({ x:w.x, y:w.y, width:Math.round(w.w), height:Math.round(w.h) }); } win?.webContents.send('patch', { ...Object.fromEntries(['face','zone','zones','h24','seconds','bare','label'].map(k => [k, w.data[k] ?? null])) }); return done(); },
  setupShots:shots,
  backupSave:async (_, win) => { const r = await dialog.showSaveDialog(win, { defaultPath:path.join(app.getPath('documents'), `Lumipine backup ${new Date().toISOString().slice(0, 10)}.lumibackup`), filters:[{ name:'Lumipine backup', extensions:['lumibackup'] }] }); if (r.canceled) return ''; fs.writeFileSync(r.filePath, JSON.stringify(pack(true))); return 'Saved ' + path.basename(r.filePath); },
  backupUse:how => { const b = waiting; waiting = null; if (!b) return { error:'Open the file again.' }; if (how === 'all') { restore(b); return { name:'everything' }; } const c = looksOnly(b); if (!c) return { error:"That file couldn't be used." }; const r = install(c); if (how === 'apply') applyLayout(S.state.layouts.find(l => l.id === r.id)); return r; },
  backupList:autoList, backupNow:() => { autoSave('before'); return autoList(); }, backupFolder:() => shell.openPath(autoDir()),
  backupBack:f => { if (!autoList().some(x => x.file === f)) return; const b = JSON.parse(fs.readFileSync(path.join(autoDir(), f), 'utf8')); if (!isBackup(b)) return { error:"That backup can't be read." }; restore(b); return { name:'everything' }; },
  hotkeySave:h => { const c = S.hotkeys.clean(h, true); if (!c) return { error:'That key combination can\'t be used.' }; put(S.state.hotkeys ||= [], c); const st = S.hotkeys.apply(); done(); return { id:c.id, status:st[c.id] }; },
  hotkeyDelete:id => { S.state.hotkeys = (S.state.hotkeys || []).filter(x => x.id !== id); S.hotkeys.apply(); return done(); }, hotkeyStatus:() => S.hotkeys.status(), hotkeyRest:on => S.hotkeys.rest(on), hotkeyTry:id => { const h = (S.state.hotkeys || []).find(x => x.id === id); if (h) S.hotkeys.run(h); },
  hotkeyAdd:list => { S.state.hotkeys ||= []; for (const h of [].concat(list || [])) { const c = S.hotkeys.clean(h, true); if (c && !S.state.hotkeys.some(x => x.keys === c.keys)) S.state.hotkeys.push(c); } S.hotkeys.apply(); return done(); },
  featured:() => JSON.parse(fs.readFileSync(path.join(HERE, 'featured.json'), 'utf8')).map(C.clean).filter(Boolean),
  scene:name => { const f = path.join(HERE, 'themes', String(name).replace(/[^a-z_]/g, '') + '.jpg'); return 'data:image/jpeg;base64,' + fs.readFileSync(f).toString('base64'); },
  picture:([p, max]) => dataUrl(String(p), Math.min(3840, max || 1200)),
  cover:name => dataUrl(path.join(HERE, 'themes', 's', String(name).replace(/[^a-z]/g, '') + '.jpg'), 360),
  screen:() => { const d = screen.getPrimaryDisplay(); return { w:Math.round(d.size.width * d.scaleFactor), h:Math.round(d.size.height * d.scaleFactor), area:d.workArea }; },
  themeApply:p => applyTheme(p.theme || p, p.restyle), themeUndo:() => { if (past.length) return step(past, future); if (!S.state.beforeTheme) return; const looks = S.state.beforeLooks; if (looks) { everyFolder(x => { if (looks[x.id]) Object.assign(x, looks[x.id]); }); delete S.state.beforeLooks; refreshLaunchers(); } if (S.state.theme.preset) { S.preset(''); S.reopen(); } S.state.theme = S.state.beforeTheme; if (S.state.beforeFolder) S.state.folder = S.state.beforeFolder; delete S.state.beforeTheme; delete S.state.beforeFolder; S.overlay(); return done(); },
  themeSave:name => done(put(S.state.themes, { id:uid('t'), name:C.str(name).trim() || 'My theme', data:currentTheme() })), themeDelete:id => { S.state.themes = S.state.themes.filter(x => x.id !== id); return done(); },
  fx:p => { const f = C.fx({ ...S.state.theme.fx, ...p }); if (p.desktop === false) delete f.desktop; S.state.theme.fx = f; S.overlay(); return done(); },
  designSave:d => { const old = S.state.designs.find(x => x.id === d.id); const item = put(S.state.designs, { id:old?.id || uid('d'), name:C.str(d.name).trim() || 'My widget', author:old?.author, ...C.design(d, true) }); return done(item.id); },
  designPlace:id => { const d = S.state.designs.find(x => x.id === id); if (d) S.addWidget('custom', { w:Math.round(d.w + 16), h:Math.round(d.h + 16), data:{ design:id } }); },
  designDelete:id => { S.state.designs = S.state.designs.filter(x => x.id !== id); for (const w of S.state.widgets.filter(w => w.type === 'custom' && w.data.design === id)) S.drop(w.id); return done(); },
  iconSave:({ id, name, spec, png }) => { const item = { id:S.state.icons.some(x => x.id === id) ? id : uid('i'), name:C.str(name).trim() || 'My icon', spec:C.icon(spec) }; const data = bytes(png, 'png'); item.file = path.join(dir('icons'), item.id + '-' + Date.now().toString(36) + '.png'); fs.writeFileSync(item.file, data); return done(put(S.state.icons, item).id); },
  iconDelete:id => { S.state.icons = S.state.icons.filter(x => x.id !== id); return done(); },
  iconExport:async ({ name, png, type }, win) => { const r = await dialog.showSaveDialog(win, { defaultPath:path.join(app.getPath('pictures'), `${fileName(name)}.${type === 'ico' ? 'ico' : 'png'}`), filters:[type === 'ico' ? { name:'Windows icon', extensions:['ico'] } : { name:'Picture', extensions:['png'] }] });
    if (r.canceled) return ''; const data = bytes(png, 'png'); fs.writeFileSync(r.filePath, type === 'ico' ? ico(data) : data); return 'Saved ' + path.basename(r.filePath); },
  folderLooks:list => {   // restyle or rename folders that live inside the launcher
    const touched = new Set(), seek = (n, id) => { for (const x of n.items || []) { if (x.id === id) return x; const y = seek(x, id); if (y) return y; } };
    for (const { widget, id, look, name } of [].concat(list || [])) {
      const w = S.state.widgets.find(z => z.id === widget && z.type === 'launcher'), x = w?.data.space && seek(w.data.space, id); if (x?.type !== 'folder') continue;
      if (look) { x.look = C.folder(look); delete x.design; delete x.color; } if (C.str(name).trim()) x.name = C.str(name).trim(); touched.add(widget);
    }
    touched.forEach(S.reload); return done();
  },
  folderSet:f => { S.state.folder = C.folder(f); return done(); }, folderSave:({ name, data }) => done(put(S.state.folders, { id:uid('f'), name:C.str(name).trim() || 'My folder', data:C.folder(data) })), folderDelete:id => { S.state.folders = S.state.folders.filter(x => x.id !== id); return done(); },
  layoutSave:name => { const l = put(S.state.layouts, { id:uid('l'), name:C.str(name).trim() || 'My layout', ...snapshot() }); S.state.activeLayout = l.id; S.tray(); return done(); },
  layoutUpdate:id => { const l = S.state.layouts.find(x => x.id === id); if (l) { Object.assign(l, snapshot()); delete l.auto; S.state.activeLayout = id; } S.tray(); return done(); },
  layoutRename:([id, name]) => { const l = S.state.layouts.find(x => x.id === id); if (l && C.str(name).trim()) { l.name = C.str(name).trim(); if (l.auto) { delete l.auto; l.id = uid('l'); if (S.state.activeLayout === 'last') S.state.activeLayout = l.id; } } S.tray(); return done(); },
  layoutDelete:async (id, win) => { const l = S.state.layouts.find(x => x.id === id); if (!l) return; const r = await dialog.showMessageBox(win, { type:'question', buttons:['Cancel','Delete'], defaultId:0, cancelId:0, message:`Delete "${l.name}"?`, detail:'Notes and tasks in widgets that are only in this layout are deleted too. What is on your desktop now stays.' }); if (r.response !== 1) return; S.state.layouts = S.state.layouts.filter(x => x !== l); if (S.state.activeLayout === id) delete S.state.activeLayout; S.tray(); return done(); },
  layoutApply:id => { const l = S.state.layouts.find(x => x.id === id); if (l) return applyLayout(l); }, starter,
  wallpaper,
  export:async ({ kind, id, meta }, win) => { const c = creation(kind, id, meta); if (!c) return ''; const r = await dialog.showSaveDialog(win, { defaultPath:path.join(app.getPath('documents'), fileName(c.name) + '.lumi'), filters:[{ name:'Lumipine creation', extensions:['lumi'] }] }); if (r.canceled) return ''; fs.writeFileSync(r.filePath, JSON.stringify(c, null, 1)); return 'Saved ' + path.basename(r.filePath); },
  import:async (_, win) => { const r = await dialog.showOpenDialog(win, { properties:['openFile'], filters:[{ name:'Lumipine creation', extensions:['lumi','lumibackup','json'] }] }); if (!r.filePaths[0]) return null; try { return openFile(r.filePaths[0]); } catch { return { error:"That file couldn't be read." }; } },
  install, market,
  marketRepo:r => { r = String(r).trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$|\/+$/g, ''); if (r && !repoOk(r)) return 'That should look like yourname/lumipine-marketplace'; S.state.market = { repo:r }; return done(''); },
  // the creation goes on the clipboard and the user posts it from their own GitHub account
  share:({ kind, id, meta }) => { const c = creation(kind, id, meta); if (!c) return 'Nothing to share.'; if (!repo()) return 'Set a marketplace address first, or save it as a file.';
    const text = JSON.stringify(c); if (text.length > 60000) return { error:'This one is too big to post because of its pictures. Save it as a file instead, or use a built-in scene.' };
    S.state.sharer = c.author; S.state.posted = [{ kind:c.kind, name:c.name, at:Date.now() }, ...(S.state.posted || [])].slice(0, 100); done();
    clipboard.writeText('```json\n' + text + '\n```'); shell.openExternal(`https://github.com/${repo()}/issues/new?title=${encodeURIComponent('Share: ' + c.name)}`); return 'Copied. Your browser is opening: paste it into the description box, then press Create.'; }
};
module.exports = {
  remember, act:(name, p) => ACTIONS[name](p), theme:id => { const t = S.state.themes.find(x => x.id === id) || ACTIONS.featured().find(x => x.kind === 'theme' && 'f:' + x.name === id); if (t) applyTheme(t.data, true); },
  init(deps) {
    S = deps; const s = S.state; for (const k of ['designs','icons','folders','themes','layouts']) s[k] ||= [];
    setTimeout(() => { try { autoSave(); } catch (e) { console.error('backup', e); } }, 20000); setInterval(() => { try { autoSave(); } catch {} }, 36e5);
    s.folder = C.folder(s.folder || { skin:'emerald', color:'#1ff0a0', anim:'open' });
    ipcMain.handle('studio', async (e, action, p) => {
      if (!Object.hasOwn(ACTIONS, action)) return;
      try { return await ACTIONS[action](p, BrowserWindow.fromWebContents(e.sender)); } catch (err) { console.error(action, err); return { error:"That didn't work." }; }
    });
  },
  applyLayout:id => ACTIONS.layoutApply(id)
};
