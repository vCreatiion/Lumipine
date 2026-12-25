const { app, BrowserWindow, ipcMain, Tray, Menu, shell, dialog, screen, nativeImage, session, desktopCapturer } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os'), { pathToFileURL } = require('url');
const spotify = require('./spotify');
const library = require('./library');
const addons = require('./addons');
const emulators = require('./emulators');
const { spawn, execFile } = require('child_process');

// the app was first called DeskWidgets; keep its data folder so saved widgets carry over
if (!app.commandLine.hasSwitch('user-data-dir')) app.setPath('userData', path.join(app.getPath('appData'), 'DeskWidgets'));
app.setName('Lumipine');
// widgets share one page process instead of having one each, and no spare one is kept waiting; saves a lot of memory
app.commandLine.appendSwitch('process-per-site');
app.commandLine.appendSwitch('disable-features', 'SpareRendererForSitePerProcess');
const winapi = require('./winapi'), layer = require('./layer'), dockin = require('./dockin'), hub = require('./hub'), pads = require('./pads'), songs = require('./songs'), retro = require('./retro');
const modman = require('./modman'), runeplug = require('./runeplug'), catalog = require('./catalog'), runewiki = require('./runewiki');
const studio = require('./studio'), hotkeys = require('./hotkeys'), desk = require('./desk');
const SIZES = { globe:[360,430], xtree:[380,520], mymusic:[640,430], clips:[480,400], dock:[600,130], custom:[336,216], weather:[345,186], calendar:[323,240], search:[552,88], quick:[336,228], battery:[332,160], favorites:[554,157], gallery:[352,156], lofi:[400,600], clock:[300,170], notes:[280,260], todo:[280,320], folder:[340,260], system:[280,230], countdown:[280,180], photo:[320,240], spotify:[360,280], ytmusic:[360,280], launcher:[880,580], web:[640,460], claude:[260,210], rune:[400,640], wiki:[440,640], discord:[900,640], applemusic:[360,280] };
const DEFAULT = { theme:{ style:'glass', accent:'#7c6cff', opacity:0.88, radius:20 }, locked:false, onTop:false, widgets:[
  { id:'w1', type:'clock', x:40, y:40 }, { id:'w2', type:'folder', x:360, y:40 }, { id:'w3', type:'todo', x:40, y:230 } ] };
let state, file, tray, panel, saveTimer, quitting = false, pickFor = null;
const wins = new Map();
// problems are written to a small log instead of closing the app, and a widget that crashes is brought back
function logError(where, err) { try { const f = path.join(app.getPath('userData'), 'errors.log'); if (fs.existsSync(f) && fs.statSync(f).size > 3e5) fs.renameSync(f, f + '.old'); fs.appendFileSync(f, `${new Date().toISOString()} ${where} ${String(err?.stack || err).slice(0, 2000)}\n`); } catch {} console.error(where, err); }
process.on('uncaughtException', e => logError('main', e)); process.on('unhandledRejection', e => logError('promise', e));
app.on('render-process-gone', (e, contents, d) => { if (quitting || ['clean-exit','killed'].includes(d.reason)) return; logError('window ' + contents.getURL().split('/').pop(), d.reason); if (contents.getType() !== 'window') return; const now = Date.now(); contents.falls = [...(contents.falls || []).filter(t => now - t < 6e5), now]; if (contents.falls.length <= 3) setTimeout(() => { if (!contents.isDestroyed()) contents.reload(); }, 800); });

let recovered = 0, kept = 0;
function load() {
  file = path.join(app.getPath('userData'), 'layout.json');
  try { state = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) {
    if (fs.existsSync(file)) fs.copyFileSync(file, file + '.broken');
    // the settings file is damaged or missing: use the last good copy, then the newest automatic backup
    const auto = path.join(app.getPath('userData'), 'backups'), older = [file + '.last', ...(fs.existsSync(auto) ? fs.readdirSync(auto).filter(f => f.endsWith('.json')).map(f => path.join(auto, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs) : [])];
    for (const f of older) try { const x = JSON.parse(fs.readFileSync(f, 'utf8')), s = x.lumiBackup ? x.state : x; if (!Array.isArray(s.widgets) || !s.theme) continue; state = s; recovered = fs.statSync(f).mtimeMs; break; } catch {}
    state ||= structuredClone(DEFAULT);
  }
  if (!state || typeof state !== 'object') state = structuredClone(DEFAULT);
  state.theme = { ...DEFAULT.theme, ...state.theme };   // a settings file with parts missing still opens
  state.widgets = (Array.isArray(state.widgets) ? state.widgets : []).filter(w => w && Object.hasOwn(SIZES, w.type));
  state.widgets.forEach(w => { w.w ||= SIZES[w.type][0]; w.h ||= SIZES[w.type][1]; w.data ||= {}; });
}
function writeNow() {   // written beside the old file and swapped in, so a crash or power cut can't leave half a file
  clearTimeout(saveTimer); const text = JSON.stringify(state, null, 2); if (Date.now() - kept > 6e5) { try { JSON.parse(fs.readFileSync(file, 'utf8')); fs.copyFileSync(file, file + '.last'); kept = Date.now(); } catch {} }
  const fd = fs.openSync(file + '.tmp', 'w'); try { fs.writeFileSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); } fs.renameSync(file + '.tmp', file);
}
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(writeNow, 250); }
const webPrefs = type => ({ webviewTag: type === 'panel' || type === 'clips' || type === 'web' || type === 'ytmusic' || type === 'discord' || type === 'launcher', preload: path.join(__dirname, 'preload.js'), backgroundThrottling: !['lofi','rune','mymusic','xtree'].includes(type), contextIsolation: true, nodeIntegration: false });
// Web pages get no access to the app: no preload, no Node, sandboxed, and no camera, microphone or location.
app.on('web-contents-created', (e, contents) => {
  contents.on('will-attach-webview', (ev, prefs, params) => {
    delete prefs.preload;
    Object.assign(prefs, { nodeIntegration:false, contextIsolation:true, sandbox:true, webSecurity:true });
    const ok = params.partition === 'persist:web' ? /^https?:/i.test(params.src) : params.partition === 'persist:discord' && isDiscord(params.src);
    if (!ok) ev.preventDefault();
  });
  if (contents.getType() !== 'webview') return;
  const web = url => /^https?:/i.test(url);
  if (contents.session === session.fromPartition('persist:discord')) {
    // Discord stays on discord.com; every other link opens in the normal browser
    const out = url => { if (web(url)) shell.openExternal(url); };
    contents.on('will-navigate', (ev, url) => { if (!isDiscord(url)) { ev.preventDefault(); out(url); } });
    contents.setWindowOpenHandler(({ url }) => { out(url); return { action:'deny' }; });
    return;
  }
  contents.on('will-navigate', (ev, url) => { if (!web(url)) ev.preventDefault(); });
  contents.setWindowOpenHandler(({ url }) => { if (web(url)) contents.loadURL(url); return { action:'deny' }; });
});
const isDiscord = url => { try { const u = new URL(url); return u.protocol === 'https:' && u.hostname === 'discord.com'; } catch { return false; } };
// Microphone, camera, notifications and screen share: only for discord.com inside the Discord widget.
function guardDiscord() {
  const s = session.fromPartition('persist:discord'), allowed = ['media','notifications','fullscreen','clipboard-sanitized-write','speaker-selection','display-capture'];
  s.setPermissionRequestHandler((c, p, done, details) => done(allowed.includes(p) && isDiscord(details.requestingUrl)));
  s.setPermissionCheckHandler((c, p, origin) => allowed.includes(p) && isDiscord(origin));
  s.setUserAgent(s.getUserAgent().replace(/ (DeskWidgets|deskwidgets|Lumipine|lumipine|NebulaDeck|nebuladeck|Electron)\/\S+/g, ''));
  // screen share: the user picks what to show every time
  s.setDisplayMediaRequestHandler(async (request, done) => {
    const cancel = () => { try { done({}); } catch {} };
    if (!isDiscord(request.securityOrigin)) return cancel();
    try {
      const sources = (await desktopCapturer.getSources({ types:['screen','window'] })).filter(x => x.name).slice(0, 12);
      const r = await dialog.showMessageBox({ type:'question', title:'Share your screen', message:'What do you want to share on Discord?',
        buttons:['Cancel', ...sources.map(x => x.name.slice(0, 60))], cancelId:0, defaultId:0 });
      if (!r.response) return cancel();
      done({ video:sources[r.response - 1], ...(request.audioRequested && process.platform === 'win32' ? { audio:'loopback' } : {}) });
    } catch { cancel(); }
  });
}
function guardBrowsing() {
  const s = session.fromPartition('persist:web'), ok = p => p === 'fullscreen';
  s.setPermissionRequestHandler((c, p, done) => done(ok(p)));
  s.setPermissionCheckHandler((c, p) => ok(p));
  // downloads are handed to the normal browser
  s.on('will-download', (ev, item) => { ev.preventDefault(); if (/^https?:/i.test(item.getURL())) shell.openExternal(item.getURL()); });
  s.setUserAgent(s.getUserAgent().replace(/ (DeskWidgets|deskwidgets|Lumipine|lumipine|NebulaDeck|nebuladeck|Electron)\/\S+/g, ''));
}
const ext = () => { const s = session.fromPartition('persist:web'); return s.extensions || s; };
const loaded = new Map();   // add-on id -> loaded extension
async function loadAddon(a) {
  try { loaded.set(a.id, await ext().loadExtension(a.copy)); return ''; }
  catch (e) { return e.message; }
}
function guard(win) {
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
}
// Widgets share one process, and Windows then forgets that a new see-through window is see-through and paints a white box behind it.
// Asking for a clear background again once the page is there fixes that.
function clear(win) { const c = () => { if (!win.isDestroyed()) win.setBackgroundColor('#00000000'); }, soon = () => { c(); setTimeout(c, 120); setTimeout(c, 900); }; for (const e of ['ready-to-show','show','focus','blur']) win.on(e, c); win.webContents.on('dom-ready', soon); win.webContents.on('did-finish-load', soon); }
function openWidget(w) {
  desk.settle(w); if (w.type === 'dock') desk.dockBounds(w);
  const win = new BrowserWindow({ x:w.x, y:w.y, width:w.w, height:w.h, frame:false, transparent:true, backgroundColor:'#00000000', roundedCorners:false, minimizable:false, resizable:false,
    maximizable:false, fullscreenable:false, skipTaskbar:true, hasShadow:false, alwaysOnTop:state.onTop || !!w.pin || w.type === 'dock', show:false, webPreferences:webPrefs(w.type) });
  guard(win); win.stay = !!w.pin || w.type === 'dock';
  win.loadFile('widget.html', { query: { id: w.id } });
  win.once('ready-to-show', () => { win.showInactive(); if (layer.up() && winapi.ok()) winapi.top(winapi.handle(win), true); });
  clear(win); win.on('minimize', () => win.restore());
  win.on('moved', () => desk.moved(w, win)); const wc = win.webContents; wc.on('audio-state-changed', e => wc.audioOn = e.audible);
  win.on('closed', () => wins.delete(w.id));
  wins.set(w.id, win);
}
// the opening animation, on a real start only: not when Windows starts Lumipine by itself
const STYLE_COLORS = { forest:['2ef0b2','7c6cff'], space:['8fb4ff','8a5cff'], neon:['ff5cc8','5b6bff'], snow:['9fd4ff','ffc46b'], tree:['ffcf6b','ff4a4a'] }, introStyle = () => { const s = state.start?.style || 'forest'; return s === 'mix' ? Object.keys(STYLE_COLORS)[Math.floor(Math.random() * 5)] : STYLE_COLORS[s] ? s : 'forest'; };
const PALETTES = { emerald:['2ef0b2','7c6cff'], ice:['5cc8ff','4a6bff'], violet:['a47bff','ff5cc8'], sunset:['ff9a5c','ff4d8d'], crimson:['ff5566','ff9a3d'], gold:['ffcf5c','ff8a3d'], rose:['ff8ac6','8a7bff'], lime:['a8f05c','2ed0c0'], silver:['c3d2e6','7d92b8'] }, hex6 = v => /^#?[0-9a-f]{6}$/i.test(v || '') ? v.replace('#', '').toLowerCase() : null;
function introColors(style = 'forest') { const t = state.start || {}, th = state.theme, k = t.colors || 'auto', c = k === 'auto' ? STYLE_COLORS[style] : k === 'mine' ? [hex6(t.c1) || '2ef0b2', hex6(t.c2) || '7c6cff'] : k === 'theme' ? [hex6(th.accent) || '7c6cff', hex6(th.accent2) || hex6(th.accent) || '7c6cff'] : PALETTES[k] || PALETTES.emerald; return { c1:c[0], c2:c[1] }; }
let intro = null; const LOGIN = ['--at-login'], atLogin = process.argv.includes('--at-login');
function playIntro(then) {
  if (intro) return; let went = false; const go = () => { if (went) return; went = true; clearTimeout(safety); then?.(); }, d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()), t = state.start || {}, safety = setTimeout(() => { go(); intro?.destroy(); }, 15000);
  intro = new BrowserWindow({ ...d.bounds, frame:false, show:false, fullscreen:true, skipTaskbar:true, alwaysOnTop:true, resizable:false, backgroundColor:'#010409', icon:path.join(__dirname,'orb.png'), webPreferences:{ ...webPrefs(), backgroundThrottling:false, partition:'intro' } }); guard(intro);   // its own process, gone again when it ends
  intro.loadFile('intro.html', { query:{ vol:String(t.sound === false ? 0 : t.volume ?? .7), ...(st => ({ style:st, ...introColors(st) }))(introStyle()) } }); intro.once('ready-to-show', () => { intro.show(); intro.focus(); }); intro.on('closed', () => { intro = null; go(); }); intro.webContents.on('render-process-gone', () => intro?.destroy());
  playIntro.end = () => { go(); setTimeout(() => intro?.destroy(), then ? 350 : 0); };
}
ipcMain.on('introDone', e => { if (intro && e.sender === intro.webContents) playIntro.end?.(); });
ipcMain.handle('start', (e, a, p) => { const t = state.start ||= {}; if (a === 'play') { playIntro(); return true; } if (a === 'set' && p && typeof p === 'object') { for (const k of ['intro','sound','full']) if (k in p) t[k] = !!p[k]; if (Number.isFinite(p.volume)) t.volume = Math.min(1, Math.max(0, p.volume)); if (Object.hasOwn(PALETTES, p.colors) || ['theme','mine','auto'].includes(p.colors)) t.colors = p.colors; if (Object.hasOwn(STYLE_COLORS, p.style) || p.style === 'mix') t.style = p.style; for (const k of ['c1','c2']) if (hex6(p[k])) t[k] = hex6(p[k]); save(); } return { intro:t.intro !== false, sound:t.sound !== false, full:t.full !== false, volume:t.volume ?? .7, colors:t.colors || 'auto', style:t.style || 'forest', now:introColors(t.style), auto:STYLE_COLORS[t.style] || STYLE_COLORS.forest, palettes:PALETTES, theme:[hex6(state.theme.accent) || '7c6cff', hex6(state.theme.accent2) || hex6(state.theme.accent) || '7c6cff'], own:[hex6(t.c1) || '2ef0b2', hex6(t.c2) || '7c6cff'] }; });
ipcMain.on('panelWin', (e, a) => { if (!panel || e.sender !== panel.webContents) return; if (a === 'full') panel.setFullScreen(!panel.isFullScreen()); if (a === 'window') panel.setFullScreen(false); if (a === 'min') panel.minimize(); if (a === 'close') panel.close(); });
function openPanel(full) {
  if (panel) { panel.show(); panel.focus(); return; }
  panel = new BrowserWindow({ width:1320, height:Math.min(900, screen.getPrimaryDisplay().workArea.height - 40), minWidth:820, minHeight:520, title:'Lumipine', backgroundColor:'#0f1020', autoHideMenuBar:true, icon:path.join(__dirname,'orb.png'), webPreferences:{ ...webPrefs('panel'), partition:'persist:panel' } });   // its own process, so closing it gives all its memory back
  guard(panel); const tellFull = () => { if (panel && !panel.isDestroyed()) panel.webContents.send('panelFull', panel.isFullScreen()); }; for (const ev of ['enter-full-screen','leave-full-screen']) panel.on(ev, tellFull); panel.webContents.on('did-finish-load', tellFull); if (full === true) panel.setFullScreen(true); panel.loadFile('panel.html'); panel.on('closed', () => { panel = null; clearTimeout(openPanel.t); openPanel.t = setTimeout(() => { for (const w of wins.values()) if (!w.isDestroyed()) w.webContents.send('tidy'); }, 3000); });
  panel.on('close', e => {
    if (quitting || state.closeAction === 'tray') return;
    e.preventDefault();
    if (state.closeAction === 'quit') return setImmediate(() => app.quit());
    const win = panel;
    dialog.showMessageBox(win, { type:'question', title:'Lumipine', message:'Close Lumipine?', detail:'Minimize to tray keeps your widgets on the desktop.',
      buttons:['Minimize to tray','Quit completely','Cancel'], defaultId:0, cancelId:2, checkboxLabel:'Remember my choice', noLink:true }).then(r => {
      if (r.response === 2) return;
      if (r.checkboxChecked) { state.closeAction = r.response ? 'quit' : 'tray'; save(); broadcast(); }
      if (r.response) setImmediate(() => app.quit()); else win.destroy();
    });
  });
}
function broadcast() { [...wins.values(), panel, ...sky, quickBar].forEach(x => x && !x.isDestroyed() && !x.webContents.isDestroyed() && x.webContents.send('state', state)); }
const find = id => state.widgets.find(w => w.id === id);

function addWidget(type, extra) {
  if (!SIZES[type]) return; desk.wake(); if (type === 'dock' && state.widgets.some(w => w.type === 'dock')) return openAt('dock');
  const a = screen.getPrimaryDisplay().workArea, n = state.widgets.length % 8;
  const w = { id:'w' + Date.now().toString(36), type, x:a.x+80+n*36, y:a.y+80+n*36, w:SIZES[type][0], h:SIZES[type][1], data:{} };
  if (type === 'applemusic') w.color = '#fa2d48'; if (type === 'ytmusic') w.color = '#ff2b3d';
  if (type === 'discord') { w.color = '#5865f2'; w.style = 'blurple'; w.w = Math.min(w.w, a.width - 40); w.h = Math.min(w.h, a.height - 40); }
  Object.assign(w, extra);
  state.widgets.push(w); openWidget(w); save(); broadcast();
}
// full-desktop particles: a see-through window that every click passes straight through
let sky = [];
function overlay(again) {
  const want = state.theme.fx?.desktop && state.theme.fx.particles !== 'none' && state.theme.anim !== false;
  if (!want || again || desk.resting()) { sky.forEach(w => w.destroy()); sky = []; }
  if (!want || sky.length || desk.resting()) return;
  for (const d of screen.getAllDisplays()) {
    const w = new BrowserWindow({ ...d.workArea, frame:false, transparent:true, resizable:false, focusable:false, skipTaskbar:true, hasShadow:false, show:false, webPreferences:webPrefs() }); sky.push(w);
    w.setIgnoreMouseEvents(true); guard(w); clear(w); w.loadFile('overlay.html'); w.once('ready-to-show', () => { if (w.isDestroyed()) return; w.showInactive(); wins.forEach(x => x.moveTop()); });
  }
}
function trayMenu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label:'Open control panel', click:openPanel },
    { label:'Show all widgets', click:() => { hotkeys.forgetHidden(); desk.front(); } },
    { label:'My widgets', enabled:!!state.widgets.length, submenu:state.widgets.map(w => ({ label:String(w.data.title || TITLES[w.type] || w.type).replace(/&/g, '&&'), submenu:[{ label:'Show me', click:() => ACT.find(w.id) }, { label:'Remove', click:() => removeWidget(w.id) }] })) },
    { label:'Undo remove', enabled:!!state.removed?.length, click:() => ACT.undo() },
    { label:desk.resting() ? 'Bring my widgets back' : 'Rest widgets now (frees memory)', click:() => desk.resting() ? desk.wake() : desk.ACTIONS.restNow() },
    { label:'Quick Launch', click:quickLaunch },
    { label:'Switch layout', enabled:!!state.layouts?.length, submenu:(state.layouts || []).map(l => ({ label:l.name.replace(/&/g, '&&'), type:'radio', checked:l.id === state.activeLayout, click:() => studio.applyLayout(l.id) })) },
    { type:'separator' }, { label:'Quit', click:() => app.quit() } ]));
}
// Quick Launch: a search bar that pops up over everything
let quickBar;
function quickLaunch() {
  if (quickBar) { quickBar.isVisible() ? quickBar.hide() : showQuick(); return; }
  quickBar = new BrowserWindow({ width:720, height:520, frame:false, transparent:true, resizable:false, maximizable:false, fullscreenable:false, skipTaskbar:true, hasShadow:false, alwaysOnTop:true, show:false, webPreferences:webPrefs() });
  guard(quickBar); clear(quickBar); quickBar.loadFile('quick.html'); quickBar.once('ready-to-show', showQuick); quickBar.on('blur', () => quickBar?.hide()); quickBar.on('closed', () => quickBar = null);
}
function showQuick() { const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea; quickBar.setPosition(Math.round(a.x + (a.width - 720) / 2), Math.round(a.y + a.height * .16)); quickBar.show(); quickBar.focus(); quickBar.webContents.send('quick'); }
ipcMain.on('quickHide', () => quickBar?.hide());
ipcMain.on('quickDo', (e, h) => { quickBar?.hide(); const c = hotkeys.clean({ ...h, keys:'F1' }, true); if (c) hotkeys.run(c); });
// a page of the control panel, optionally with something picked
let panelAt = null;
function openAt(page, id) { panelAt = [page, id]; openPanel(); panel.webContents.send('goto', panelAt); }
ipcMain.on('panelAt', (e, page, id) => openAt(String(page), id)); ipcMain.handle('panelWhere', () => { const w = panelAt; panelAt = null; return w; });
// change some of a widget's own settings from the control panel; the widget redraws itself
ipcMain.on('patch', (e, id, p) => { const w = find(id); if (!w || !p || typeof p !== 'object') return; for (const [k, v] of Object.entries(p)) if (/^[a-z]\w{0,20}$/i.test(k)) v == null ? delete w.data[k] : w.data[k] = v; save(); wins.get(id)?.webContents.send('patch', p); broadcast(); });
const TITLES = { globe:'Snow Globe', xtree:'Christmas Tree', mymusic:'My Music', clips:'Game Clips', dock:'Dock', custom:'My design', weather:'Weather', calendar:'Calendar', search:'Search', quick:'Quick Actions', battery:'Battery', favorites:'Favorites', gallery:'Slideshow', lofi:'Lofi Radio', discord:'Discord', applemusic:'Apple Music', ytmusic:'YouTube Music', rune:'RuneLite', wiki:'RuneScape Wiki', claude:'Claude', web:'Web', launcher:'Launcher', spotify:'Spotify', clock:'Clock', folder:'Folder', todo:'To-do', notes:'Notes', system:'System', countdown:'Countdown', photo:'Photo' };
// asks first only when something the person made would go with it; anything can be brought back with Undo
async function removeWidget(id) {
  const w = find(id); if (!w) return; const d = w.data, made = d.text?.trim() || d.tasks?.length || d.items?.length || d.folders?.some(f => f.id !== 'fav' || f.items?.length) || d.space;
  if (made) { const r = await dialog.showMessageBox({ type:'question', buttons:['Keep it','Remove'], defaultId:1, cancelId:0, noLink:true, title:'Lumipine', message:`Remove ${d.title || TITLES[w.type]}?`, detail:'Your actual files and games are not touched, and you can bring it back with Undo remove.' }); if (r.response !== 1) return; }
  if (!find(id)) return; dockin.leave(wins.get(id) || {}); state.widgets = state.widgets.filter(x => x.id !== id); state.removed = [...(state.removed || []), JSON.parse(JSON.stringify(w))].slice(-10); wins.get(id)?.destroy(); save(); broadcast(); trayMenu();
}
const ACT = {
  find:id => { const w = find(id); if (!w) return; if (desk.resting()) desk.wake(); desk.settle(w, true); const win = wins.get(id); if (!win) return openWidget(w); win.showInactive(); win.moveTop(); win.webContents.send('flash'); },
  front:() => { hotkeys.forgetHidden(); desk.front(); }, tidy:() => { desk.ACTIONS.arrange({ how:'sides' }); desk.front(); },
  undo:() => { const w = state.removed?.pop(); if (!w) return; if (state.widgets.some(x => x.id === w.id)) w.id = 'w' + Date.now().toString(36); state.widgets.push(w); openWidget(w); save(); broadcast(); trayMenu(); },
  clear:() => { state.removed = [...(state.removed || []), ...state.widgets].slice(-10); state.widgets = []; dockin.leave(); wins.forEach(w => w.destroy()); save(); broadcast(); trayMenu(); }
};
ipcMain.on('widgetDo', (e, id, what) => { if (Object.hasOwn(ACT, what)) ACT[what](id); });
// moving: the page says when a drag starts and ends, and the window follows the pointer in between
let grabbed = null; const letGo = () => { const g = grabbed; if (!g) return; grabbed = null; clearInterval(g.timer); if (g.win.isDestroyed()) return; const w = find(g.id); if (w && g.far) desk.moved(w, g.win); };
ipcMain.on('grab', (e, id) => {
  letGo(); const w = find(id), win = wins.get(id); if (!w || !win || win.full || state.locked || w.type === 'dock') return; const c = screen.getCursorScreenPoint(), b = win.getBounds(), size = win.before ? { width:b.width, height:b.height } : { width:w.w, height:w.h };
  const g = grabbed = { id, win, far:false, at:'' }; g.timer = setInterval(() => { if (win.isDestroyed()) return letGo(); const p = screen.getCursorScreenPoint(), x = b.x + p.x - c.x, y = b.y + p.y - c.y; if (g.at === x + ',' + y) return; g.at = x + ',' + y; if (x !== b.x || y !== b.y) g.far = true; win.setBounds({ x, y, ...size }); }, 8);
});
ipcMain.on('letGo', letGo);
ipcMain.on('widgetMenu', (e, id) => {
  const w = find(id), win = wins.get(id); if (!w || !win) return; const pinned = win.isAlwaysOnTop() && !layer.up(), size = (a, b) => () => { w.w = a; w.h = b; win.setBounds({ x:w.x, y:w.y, width:a, height:b }); save(); }, base = SIZES[w.type], page = { clock:'clocks', custom:'wstudio', launcher:'fstudio', dock:'dock' }[w.type];
  Menu.buildFromTemplate([
    { label:'Remove this widget', click:() => removeWidget(id) }, { type:'separator' },
    { label:w.type === 'clock' ? 'Change clock face…' : 'Customize…', click:() => page ? openAt(page, id) : openAt('mine', id) }, { label:'Change color…', click:() => { pickFor = id; openPanel(); panel.webContents.send('pickColor'); } },
    ...(w.type === 'dock' ? [] : [{ label:'Size', submenu:[['Small', .75], ['Normal', 1], ['Large', 1.35], ['Extra large', 1.8]].map(([n, z]) => ({ label:n, click:size(Math.round(Math.max(200, base[0] * z)), Math.round(Math.max(130, base[1] * z))) })) }, { label:'Keep on top of other windows', type:'checkbox', checked:!!w.pin, click:m => { w.pin = m.checked || undefined; win.stay = !!w.pin; win.setAlwaysOnTop(!!w.pin || state.onTop); save(); } }, { label:'Lock all widgets in place', type:'checkbox', checked:!!state.locked, click:m => { state.locked = m.checked; save(); broadcast(); } }]),
    { type:'separator' }, { label:'Bring all widgets to the front', click:ACT.front }, { label:'Add another widget…', click:() => openAt('add') }, { label:'Undo remove', enabled:!!state.removed?.length, click:ACT.undo } ]).popup({ window:win });
});

ipcMain.handle('get', () => state);
// ---- themes and the one-click layout ----
const THEME_ACCENT = { emerald:'#1ff0c6', sakura:'#ff8fd4' };
// where each widget sits in the 1672 x 941 design
const LAYOUT = [['clock',20,18,390,320], ['weather',430,66,432,232], ['system',896,54,322,230], ['spotify',1250,62,388,244], ['calendar',23,355,404,300],
  ['search',473,384,690,110], ['quick',1233,348,420,285], ['battery',24,692,415,200], ['favorites',478,698,692,196], ['gallery',1214,693,440,195]];
const reopen = () => { desk.fresh(); hotkeys.forgetHidden(); for (const w of wins.values()) w.destroy(); wins.clear(); state.widgets.forEach(openWidget); };
ipcMain.on('preset', (e, name) => { studio.remember('preset'); setPreset(name); reopen(); broadcast(); });
function setPreset(name) {
  if (name in THEME_ACCENT) {
    state.classic ||= { theme:structuredClone(state.theme), own:Object.fromEntries(state.widgets.map(w => [w.id, { color:w.color, style:w.style, look:w.data.look }])) };
    Object.assign(state.theme, { preset:name, accent:THEME_ACCENT[name], style:'glass', shape:'rounded', opacity:0.8, radius:30, bg:'' });
    for (const w of state.widgets) { delete w.color; delete w.style; if (['spotify','applemusic','ytmusic'].includes(w.type) && w.data.look !== 'dream') { w.data.look = 'dream'; w.h = Math.round(w.w * 246 / 392); } }
  } else if (state.classic) {
    state.theme = state.classic.theme;
    for (const w of state.widgets) { const o = state.classic.own[w.id]; if (!o) { if (w.data.look === 'dream') delete w.data.look; continue; } Object.assign(w, { color:o.color, style:o.style }); if (['spotify','applemusic','ytmusic'].includes(w.type)) w.data.look = o.look; }
    delete state.classic;
  } else delete state.theme.preset;
  save();
}
function firstItems() {
  if (process.platform !== 'win32') return [{ path:'https://www.youtube.com', name:'YouTube' }];
  return [{ path:path.join(process.env.WINDIR || 'C:\\Windows', 'explorer.exe'), name:'Files' }, { path:'https://www.youtube.com', name:'YouTube' }];
}
ipcMain.on('arrange', () => {
  const a = screen.getPrimaryDisplay().workArea, k = Math.min(a.width / 1672, a.height / 941);
  state.beforeArrange ||= structuredClone(state.widgets);
  const left = a.x + (a.width - 1672 * k) / 2, top = a.y + (a.height - 941 * k) / 2, used = new Set();
  LAYOUT.forEach(([type, x, y, w, h], i) => {
    let item = state.widgets.find(z => !used.has(z.id) && (z.type === type || (type === 'spotify' && z.type === 'applemusic')));
    if (!item) { item = { id:'w' + Date.now().toString(36) + i, type, data:type === 'favorites' ? { items:firstItems() } : {} }; state.widgets.push(item); }
    used.add(item.id);
    if (['spotify','applemusic','ytmusic'].includes(item.type)) item.data.look = 'dream';
    if (type === 'clock' || type === 'system') delete item.shape;
    Object.assign(item, { x:Math.round(left + x * k), y:Math.round(top + y * k), w:Math.round(w * k), h:Math.round(h * k) });
  });
  save(); reopen(); broadcast(); panel?.focus();
});
ipcMain.on('unarrange', () => {
  if (!state.beforeArrange) return;
  state.widgets = state.beforeArrange; delete state.beforeArrange; save(); reopen(); broadcast();
});
ipcMain.handle('desktopWallpaper', async () => {
  const name = state.theme.preset in THEME_ACCENT ? state.theme.preset : String(state.theme.style).replace(/[^a-z]/g, ''); if (!fs.existsSync(path.join(__dirname, 'themes', name + '.jpg'))) return 'This style has no wallpaper.';
  if (process.platform !== 'win32') return 'Only available on Windows.';
  const to = path.join(app.getPath('pictures'), `Lumipine ${name}.jpg`); fs.copyFileSync(path.join(__dirname, 'themes', name + '.jpg'), to);
  const script = `Add-Type -Name W -Namespace N -MemberDefinition '[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern bool SystemParametersInfo(int a, int b, string c, int d);'; [N.W]::SystemParametersInfo(20, 0, $env:LUMIPINE_WALL, 3)`;
  return new Promise(done => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { env:{ ...process.env, LUMIPINE_WALL:to }, windowsHide:true },
    (err, out) => done(!err && /True/.test(out) ? 'Desktop wallpaper set.' : "Windows didn't accept the wallpaper. It's saved in your Pictures folder.")));
});
// ---- weather (Open-Meteo: only the city name you type is sent) ----
const forecasts = new Map();
ipcMain.handle('weather', async (e, city, unit) => {
  const key = `${city}|${unit}`.toLowerCase(), old = forecasts.get(key);
  if (old && Date.now() - old.at < 10 * 60000) return old.value;
  try {
    const get = async url => { const r = await fetch(url, { signal:AbortSignal.timeout(10000) }); if (!r.ok) throw new Error(); return r.json(); };
    const hit = (await get('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=' + encodeURIComponent(String(city).split(',')[0].trim().slice(0, 80)))).results?.[0];
    if (!hit) return { error:'City not found' };
    const now = (await get(`https://api.open-meteo.com/v1/forecast?latitude=${+hit.latitude}&longitude=${+hit.longitude}&current=temperature_2m,weather_code,is_day&temperature_unit=${unit === 'C' ? 'celsius' : 'fahrenheit'}`)).current;
    const value = { place:hit.name, temp:now.temperature_2m, code:now.weather_code, day:!!now.is_day };
    forecasts.set(key, { at:Date.now(), value }); return value;
  } catch { return { error:'No connection' }; }
});
// ---- quick actions ----
const PAGES = { wifi:'ms-settings:network-wifi', bluetooth:'ms-settings:bluetooth', airplane:'ms-settings:network-airplanemode', settings:'ms-settings:', dark:'ms-settings:colors' };
const system32 = f => path.join(process.env.WINDIR || 'C:\\Windows', 'System32', f);
ipcMain.on('quick', async (e, name) => {
  if (process.platform !== 'win32') return;
  if (PAGES[name]) return shell.openExternal(PAGES[name]);
  if (name === 'apps') return void spawn('explorer.exe', ['shell:AppsFolder'], { detached:true, stdio:'ignore' }).unref();
  if (name === 'lock') return void execFile(system32('rundll32.exe'), ['user32.dll,LockWorkStation'], () => {});
  if (name !== 'power') return;
  const r = await dialog.showMessageBox(BrowserWindow.fromWebContents(e.sender), { type:'question', title:'Power', message:'What should this PC do?', detail:'Save your work first. Restart and Shut down close your programs.',
    buttons:['Cancel','Sleep','Restart','Shut down'], cancelId:0, defaultId:0, noLink:true });
  if (r.response === 1) execFile(system32('rundll32.exe'), ['powrprof.dll,SetSuspendState', '0,1,0'], () => {});
  if (r.response > 1) execFile(system32('shutdown.exe'), [r.response === 2 ? '/r' : '/s', '/t', '0'], () => {});
});
// Win + H: Windows' own voice typing into the focused box
ipcMain.on('voiceType', () => {
  if (process.platform !== 'win32') return;
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Add-Type -Name K -Namespace N -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, int f, int e);'; [N.K]::keybd_event(0x5B,0,0,0); [N.K]::keybd_event(0x48,0,0,0); [N.K]::keybd_event(0x48,0,2,0); [N.K]::keybd_event(0x5B,0,2,0)`], { windowsHide:true }, () => {});
});
ipcMain.on('add', (e, type) => addWidget(type));
ipcMain.on('remove', (e, id) => removeWidget(id));
ipcMain.on('panel', openPanel);
ipcMain.on('pickColor', (e, id) => { pickFor = id; openPanel(); panel.webContents.send('pickColor'); });
ipcMain.handle('pickTarget', () => { const id = pickFor; pickFor = null; return id; });
ipcMain.on('quit', () => app.quit());
ipcMain.on('update', (e, id, patch) => {
  const w = find(id); if (!w) return;
  if (patch.data) w.data = patch.data;
  for (const k of ['color','style','bg','shape','icon']) if (k in patch) w[k] = patch[k] || undefined;
  save(); broadcast();
});
ipcMain.on('resize', (e, id, width, height) => {
  const w = find(id), win = wins.get(id); if (!w || !win || win.full || state.locked) return; delete win.before;
  w.w = Math.round(Math.min(1600, Math.max(200, width))); w.h = Math.round(Math.min(1100, Math.max(130, height)));
  win.setBounds({ x:w.x, y:w.y, width:w.w, height:w.h }); save();
});
ipcMain.on('settings', (e, p) => {
  if (p.theme) { studio.remember(['opacity','radius','bright','sat','accent'].some(k => k in p.theme) ? 'drag' + Object.keys(p.theme) : 'theme'); Object.assign(state.theme, p.theme); }
  if (['ask','tray','quit'].includes(p.closeAction)) state.closeAction = p.closeAction;
  if (['','light','dark','auto'].includes(p.shade)) state.shade = p.shade;
  if ('locked' in p) state.locked = !!p.locked;
  if ('onTop' in p) { state.onTop = !!p.onTop; wins.forEach(w => w.setAlwaysOnTop(state.onTop)); }
  if ('startup' in p) { app.setLoginItemSettings({ openAtLogin:false }); app.setLoginItemSettings({ openAtLogin:!!p.startup, args:LOGIN }); };
  overlay(); save(); broadcast();
});
ipcMain.handle('startup', () => app.getLoginItemSettings({ args:LOGIN }).openAtLogin || app.getLoginItemSettings().openAtLogin);
ipcMain.handle('pick', async (e, kind) => {
  const props = kind === 'folder' ? ['openDirectory'] : ['openFile','multiSelections'];
  const filters = kind === 'image' || kind === 'images' ? [{ name:'Pictures', extensions:['png','jpg','jpeg','gif','webp','bmp'] }]
    : kind === 'audio' ? [{ name:'Music', extensions:['mp3','ogg','wav','flac','m4a'] }] : [];
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: kind === 'image' ? ['openFile'] : props, filters });
  return r.filePaths;
});
// ---- real pictures: a program's own full-size icon, or a website's own icon ----
const { extract, fromIco } = require('./appicons');
const pictures = new Map(), env = s => String(s || '').replace(/%([^%]+)%/g, (m, k) => process.env[k] || m);
const toImage = d => !d ? null : d.png ? nativeImage.createFromBuffer(d.png) : nativeImage.createFromBitmap(d.bgra, { width:d.w, height:d.h });
const toUrl = img => { if (!img || img.isEmpty()) return null; const z = img.getSize(); return (Math.max(z.width, z.height) > 192 ? img.resize({ width:192, quality:'best' }) : img).toDataURL(); };
async function bigIcon(p) {
  if (pictures.has(p)) return pictures.get(p);
  let file = p, index = 0, found = null;
  if (/\.lnk$/i.test(p) && process.platform === 'win32') try { const l = shell.readShortcutLink(p), i = env(l.icon), t = env(l.target); if (i && fs.existsSync(i)) [file, index] = [i, l.iconIndex || 0]; else if (t && fs.existsSync(t)) file = t; } catch {}
  found = toUrl(toImage(extract(file, index)));
  if (!found) try { found = (await app.getFileIcon(file, { size:'large' })).toDataURL(); } catch {}
  pictures.set(p, found); return found;
}
async function siteIcon(link) {
  let u; try { u = new URL(link); } catch { return null; } if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.toLowerCase(); if (pictures.has(host)) return pictures.get(host);
  const dir = path.join(app.getPath('userData'), 'sites'), file = path.join(dir, host.replace(/[^a-z0-9.-]/g, '_') + '.png');
  try { if (Date.now() - fs.statSync(file).mtimeMs < 30 * 864e5) { const old = toUrl(nativeImage.createFromPath(file)); if (old) { pictures.set(host, old); return old; } } } catch {}
  const get = async url => { const r = await fetch(url, { signal:AbortSignal.timeout(7000) }); if (!r.ok) throw 0; const b = Buffer.from(await r.arrayBuffer()); if (b.length > 4e6) throw 0; return b; }, tries = [];
  try {   // the page lists its own icons; the biggest one looks best
    for (const [tag] of (await get(u.origin + '/')).toString('utf8').matchAll(/<link\b[^>]*>/gi)) { if (!/rel=["']?[^"'>]*icon/i.test(tag) || /mask-icon/i.test(tag)) continue; const href = tag.match(/href=["']?([^"'\s>]+)/i)?.[1]; if (!href || /\.svg(\?|$)/i.test(href)) continue; tries.push([+(tag.match(/sizes=["']?(\d+)/i)?.[1] || (/apple/i.test(tag) ? 180 : 16)), new URL(href.replace(/&amp;/g, '&'), u.origin).href]); }
  } catch {}
  tries.sort((a, b) => b[0] - a[0]);
  for (const url of [...tries.map(t => t[1]).slice(0, 4), u.origin + '/apple-touch-icon.png', u.origin + '/favicon.ico']) try {
    if (!/^https?:/.test(url)) continue; const b = await get(url), img = toImage(fromIco(b)) || nativeImage.createFromBuffer(b); if (img.isEmpty() || img.getSize().width < 16) continue;
    fs.mkdirSync(dir, { recursive:true }); fs.writeFileSync(file, img.toPNG()); const out = toUrl(img); pictures.set(host, out); return out;
  } catch {}
  pictures.set(host, null); return null;
}
ipcMain.handle('icon', async (e, p) => /^https?:/i.test(p) ? siteIcon(p) : desk.packIcon(path.win32.basename(String(p))) || bigIcon(String(p)));
// the launchers' own icons, for the sidebar
ipcMain.handle('storeIcon', async (e, name) => { const link = Object.hasOwn(STORE, name) ? STORE[name].link : OTHER[name]; if (!link || process.platform !== 'win32') return null; try { return await bigIcon((await app.getApplicationInfoForProtocol(link)).path); } catch { return null; } });
// every picture worth trying for a game, best first; the launcher moves on when one doesn't load
ipcMain.handle('cover', async (e, id, wide) => {
  const it = (await lib()).find(x => x.id === id); if (!it) return { urls:[] };
  const local = p => !p ? null : /^https:/.test(p) ? p : pathToFileURL(p).href, n = it.source === 'steam' && /^\d+$/.test(id.slice(6)) ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${id.slice(6)}/` : null;
  const urls = (wide ? [local(it.wide), n && n + 'library_hero.jpg', n && n + 'header.jpg'] : [local(it.cover), ...(it.source === 'emu' ? it.free ? [it.free] : emulators.boxArt(it) : []), n && n + 'library_600x900_2x.jpg', n && n + 'library_600x900.jpg']).filter(Boolean);
  const p = it.iconPath || it.path; return { urls, icon:desk.packIcon(it.name) || (p ? await bigIcon(p) : null), header:!wide && n ? n + 'header.jpg' : null };
});
ipcMain.handle('fileUrl', (e, p) => pathToFileURL(p).href);
const PROGRAM = /\.(exe|lnk|bat|cmd|appref-ms)$/i;
function restFor(p, more = {}) {   // a program was started from a path: find out what to wait for
  let exe = p; if (/\.lnk$/i.test(p) && process.platform === 'win32') try { exe = shell.readShortcutLink(p).target || p; } catch {} if (/[\\/]explorer\.exe$/i.test(exe) || (exe !== p && !PROGRAM.test(exe))) return; desk.rest({ exe:/\.exe$/i.test(exe) ? exe.split(/[\\/]/).pop() : null, ...more });
}
ipcMain.handle('open', async (e, target) => {
  if (/^https?:\/\//i.test(target)) { await shell.openExternal(target); return ''; }
  const err = await shell.openPath(target); if (!err && PROGRAM.test(target)) restFor(target); return err;
});
ipcMain.handle('music', (e, kind, cmd, value) => spotify.send(kind, cmd, value));
ipcMain.on('openApple', () => {
  const web = () => shell.openExternal('https://music.apple.com');
  if (process.platform !== 'win32') return web();
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "(Get-StartApps | Where-Object Name -eq 'Apple Music' | Select-Object -First 1).AppID"], { windowsHide:true }, (err, out) => {
    const id = (out || '').trim();
    if (err || !/^[\w.!-]+$/.test(id)) return web();
    spawn('explorer.exe', ['shell:AppsFolder\\' + id], { detached:true, stdio:'ignore' }).on('error', web).unref();
  });
});
ipcMain.on('openSpotify', () => shell.openExternal('spotify:'));
let games = null;
let emus = [];
async function scanAll() {
  const installed = await library.scan().catch(() => []);
  let found = { emulators:[], games:[] };
  try { found = emulators.scan(process.env, state.emu); retro.dress(found.games); } catch (err) { console.error(err); }
  emus = found.emulators;
  return [...installed, ...found.games];
}
const lib = force => (!games || force) ? (games = scanAll()) : games;
ipcMain.handle('emuInfo', async () => { await lib(); return { emulators:emus.map(({ key, name, systems }) => ({ key, name, systems })), folders:state.emu?.folders || [] }; });
ipcMain.handle('emuAdd', async (e, kind) => {
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), kind === 'folder' ? { title:'Choose a folder with your games', properties:['openDirectory'] }
    : { title:'Choose the emulator program', properties:['openFile'], filters:[{ name:'Programs', extensions:['exe'] }] });
  const p = r.filePaths[0]; if (!p) return '';
  if (kind !== 'folder' && !emulators.identify(p)) return "That program isn't an emulator I recognise.";
  state.emu ||= {};
  const list = kind === 'folder' ? 'folders' : 'emulators';
  state.emu[list] = [...new Set([...(state.emu[list] || []), p])]; save(); games = null; await lib();
  return 'added';
});
ipcMain.handle('emuRemove', async (e, dir) => { if (state.emu?.folders) { state.emu.folders = state.emu.folders.filter(x => x !== dir); save(); games = null; } });
ipcMain.handle('emuChoose', (e, id, key) => { state.emu ||= {}; state.emu.choice ||= {}; state.emu.choice[id] = key; save(); });
ipcMain.handle('library', async (e, force) => (await lib(force)).map(({ id, source, name, cover, workshop, installed, system }) => ({ id, source, name, system, cover: !!cover, workshop, installed: installed !== false })));
const steamGame = async id => (await lib()).find(x => x.id === id && x.source === 'steam');
ipcMain.handle('workshop', async (e, id) => { const g = await steamGame(id); return g ? library.workshop(g.shop) : []; });
ipcMain.on('workshopOpen', async (e, appid, item, action) => {
  const g = await steamGame('steam:' + appid);
  if (!g || (item !== null && !/^\d+$/.test(item))) return;
  if (action === 'browse') shell.openExternal('steam://url/SteamWorkshopPage/' + appid);
  else if (action === 'page') shell.openExternal('steam://url/CommunityFilePage/' + item);
  else if (action === 'folder') shell.openPath(path.join(g.shop, item));
});
const OTHER = { 'GOG Galaxy':'goggalaxy://', 'Ubisoft Connect':'uplay://', 'EA app':'origin2://', 'Battle.net':'battlenet://' };
// each store: its own app, and the pages of it that can be opened directly
const STORE = { steam:{ link:'steam://', open:'steam://open/games', apps:'steamwebhelper,steam', acts:{ store:'steam://store', library:'steam://open/games', downloads:'steam://open/downloads', friends:'steam://open/friends', settings:'steam://open/settings', big:'steam://open/bigpicture', page:'steam://nav/games/details/#', shop:'steam://store/#', uninstall:'steam://uninstall/#', verify:'steam://validate/#', props:'steam://gameproperties/#', hub:'steam://url/GameHub/#', achievements:'steam://url/SteamIDAchievementsPage/#', community:'steam://url/CommunityHome/', market:'steam://openurl/https://steamcommunity.com/market/', profile:'steam://url/SteamIDMyProfile' } },
  epic:{ link:'com.epicgames.launcher://', open:'com.epicgames.launcher://store/library', apps:'EpicGamesLauncher', acts:{ store:'com.epicgames.launcher://store', library:'com.epicgames.launcher://store/library' } }, gog:{ link:'goggalaxy://', open:'goggalaxy://', apps:'GalaxyClient', acts:{} }, ubi:{ link:'uplay://', open:'uplay://', apps:'upc,UbisoftConnect', acts:{} }, ea:{ link:'origin2://', open:'origin2://', apps:'EADesktop', acts:{} }, bnet:{ link:'battlenet://', open:'battlenet://', apps:'Battle.net', acts:{} } };
const storeHas = k => !!app.getApplicationNameForProtocol(STORE[k].link);
ipcMain.handle('stores', () => Object.keys(STORE).filter(storeHas));
ipcMain.handle('storeAct', async (e, k, act, gameId) => { const s = Object.hasOwn(STORE, k) && STORE[k]; if (!s) return ''; if (!storeHas(k)) return 'missing'; let link = act === 'open' ? s.open : Object.hasOwn(s.acts, act) ? s.acts[act] : null; if (!link) return ''; if (link.includes('#')) { if (!/^\d+$/.test(gameId)) return ''; link = link.replace('#', gameId); } await shell.openExternal(link); return ''; });
// the store's real window, laid right over the launcher widget
// a store's own signed-in program, held inside the launcher's page
const ROOM = { discord:[960,560], browser:[560,420], steam:[1010,600], epic:[1000,620], gog:[1000,620], ubi:[1000,620], ea:[1000,640], bnet:[960,620] };
function roomFor(win, w, k, rect) {   // programs have a smallest size; make the widget big enough for it
  const need = ROOM[k]; let dw = Math.max(0, need[0] - rect.w), dh = Math.max(0, need[1] - rect.h);
  if ((dw || dh) && winapi.ok() && !win.full) { const b = win.getBounds(), a = screen.getDisplayMatching(b).workArea; win.before ||= { w:w.w, h:w.h }; const nw = Math.min(a.width, b.width + dw), nh = Math.min(a.height, b.height + dh); win.setBounds({ x:Math.max(a.x, Math.min(b.x, a.x + a.width - nw)), y:Math.max(a.y, Math.min(b.y, a.y + a.height - nh)), width:nw, height:nh }); rect = { ...rect, w:rect.w + nw - b.width, h:rect.h + nh - b.height }; }
  return rect;
}
ipcMain.handle('dockShow', async (e, k, act, rect) => {
  const s = Object.hasOwn(STORE, k) && STORE[k], win = BrowserWindow.fromWebContents(e.sender), w = state.widgets.find(x => wins.get(x.id) === win); if (!s || !w || !(rect?.w > 0)) return ''; if (!storeHas(k)) return 'missing';
  const link = Object.hasOwn(s.acts, act) && !s.acts[act].includes('#') ? s.acts[act] : s.open, r = roomFor(win, w, k, rect);
  return dockin.show({ win, key:k, apps:s.apps, link, rect:r });
});
// Discord and the user's own browser, already signed in, held inside their widgets
const DISCORD = 'discord,discordptb,discordcanary';
ipcMain.handle('dockApp', async (e, k, url, rect) => {
  const win = BrowserWindow.fromWebContents(e.sender), w = state.widgets.find(x => wins.get(x.id) === win); if (!w || !['discord','web','ytmusic'].includes(w.type)) return ''; if (k === 'has') return { discord:!!app.getApplicationNameForProtocol('discord://'), open:dockin.running(DISCORD), can:winapi.ok() }; if (!(rect?.w > 0)) return '';
  if (k === 'discord') { if (!app.getApplicationNameForProtocol('discord://')) return 'missing'; return dockin.show({ win, key:k, apps:DISCORD, link:'discord://', rect:roomFor(win, w, k, rect) }); }
  if (k !== 'browser' || !/^https?:\/\//i.test(url)) return ''; const href = new URL(url).href, b = await addons.defaultBrowser(); if (!b) return 'missing';
  let exe = path.basename(b.exe).replace(/\.exe$/i, '').toLowerCase(); if (exe === 'launcher') exe = 'opera'; const args = exe === 'firefox' ? ['-new-window', href] : exe === 'opera' ? ['--new-window', href] : ['--app=' + href];
  return dockin.show({ win, key:k, apps:exe, alone:true, rect:roomFor(win, w, k, rect), start:() => new Promise((ok, no) => { const c = spawn(b.exe, args, { detached:true, stdio:'ignore' }); c.on('error', no); c.on('spawn', () => { c.unref(); ok(); }); }) });
});
ipcMain.on('dockMove', (e, rect) => { const win = BrowserWindow.fromWebContents(e.sender); if (win && ['x','y','w','h'].every(k => Number.isFinite(rect?.[k]))) dockin.move(win, rect); });
ipcMain.on('dockLeave', e => { const win = BrowserWindow.fromWebContents(e.sender), w = state.widgets.find(x => wins.get(x.id) === win); if (!win) return; dockin.leave(win); if (win.before && w && !win.full) { const b = win.getBounds(); w.w = win.before.w; w.h = win.before.h; win.setBounds({ x:b.x, y:b.y, width:w.w, height:w.h }); save(); } delete win.before; });
ipcMain.handle('launchers', () => Object.keys(OTHER).filter(n => app.getApplicationNameForProtocol(OTHER[n])));
ipcMain.on('openLauncher', (e, n) => { const own = { steam:'steam://open/games', epic:'com.epicgames.launcher://store/library' }; if (Object.hasOwn(own, n)) shell.openExternal(own[n]); else if (Object.hasOwn(OTHER, n)) shell.openExternal(OTHER[n]); });
ipcMain.handle('addons', () => {
  const on = state.addons || [], found = addons.find(addons.profiles(process.env));
  on.forEach(a => { if (!found.some(f => f.id === a.id)) found.push(a); });
  return found.map(({ id, name, browser }) => { const a = on.find(x => x.id === id);
    return { id, name, browser, on:!!a, running:loaded.has(id), page:!!(a && loaded.has(id) && addons.pageOf(a.copy)) }; });
});
ipcMain.handle('addonSet', async (e, id, on) => {
  state.addons ||= [];
  const old = state.addons.find(a => a.id === id);
  if (!on) {
    if (loaded.has(id)) ext().removeExtension(loaded.get(id).id);
    loaded.delete(id); state.addons = state.addons.filter(a => a !== old); save(); return '';
  }
  const f = addons.find(addons.profiles(process.env)).find(a => a.id === id); if (!f) return 'Add-on not found';
  const copy = path.join(app.getPath('userData'), 'addons', f.id);
  try {
    fs.rmSync(copy, { recursive:true, force:true });
    fs.cpSync(f.dir, copy, { recursive:true, filter:src => path.basename(src) !== '_metadata' });
  } catch (err) { return err.message; }
  const a = { id:f.id, name:f.name, browser:f.browser, copy };
  const error = await loadAddon(a);
  if (!error) { state.addons = [...state.addons.filter(x => x.id !== id), a]; save(); }
  return error;
});
ipcMain.on('addonOpen', (e, id) => {
  const a = state.addons?.find(x => x.id === id), x = loaded.get(id), page = a && addons.pageOf(a.copy);
  if (!x || !page) return;
  const win = new BrowserWindow({ width:420, height:600, title:a.name, autoHideMenuBar:true, alwaysOnTop:true, webPreferences:{ partition:'persist:web', sandbox:true } });
  win.loadURL(x.url + page).catch(() => {});
});
// read-only folder listing for the Files tab
ipcMain.handle('ls', async (e, dir) => {
  if (!dir) {
    const places = ['desktop','documents','downloads','pictures','music','videos'].flatMap(k => { try { const p = app.getPath(k); return [{ name:path.basename(p), path:p, dir:true }]; } catch { return []; } });
    const drives = process.platform === 'win32' ? [...'CDEFGHIJKLMNOPQRSTUVWXYZ'].map(l => l + ':\\').filter(p => fs.existsSync(p)).map(p => ({ name:'Drive ' + p.slice(0, 2), path:p, dir:true })) : [{ name:'/', path:'/', dir:true }];
    return { parent:null, entries:[...places, ...drives] };
  }
  const parent = path.dirname(dir) === dir ? null : path.dirname(dir);
  try {
    const found = await fs.promises.readdir(dir, { withFileTypes:true });
    const entries = found.filter(f => !/^[.$]|^(desktop\.ini|thumbs\.db|system volume information)$/i.test(f.name))
      .map(f => ({ name:f.name, path:path.join(dir, f.name), dir:f.isDirectory() }))
      .sort((a, b) => b.dir - a.dir || a.name.localeCompare(b.name)).slice(0, 500);
    return { parent, entries };
  } catch { return { parent, entries:[], error:"Windows won't let this folder be opened." }; }
});
ipcMain.handle('jagex', async (e, chosen) => {   // the Jagex Launcher: where it installs, what its registry entry says, or its Start Menu shortcut
  const env = process.env, dirs = [env['ProgramFiles(x86)'], env.ProgramFiles, env.LOCALAPPDATA].filter(Boolean).map(d => path.join(d, 'Jagex Launcher', 'JagexLauncher.exe')), ok = p => p && /jagex[^\\/]*\.(exe|lnk)$/i.test(p) && fs.existsSync(p);
  let exe = [chosen, ...dirs].find(ok); if (!exe && process.platform === 'win32') for (const root of ['HKLM', 'HKCU']) { const at = await library.regValue(root + '\\SOFTWARE\\' + (root === 'HKLM' ? 'WOW6432Node\\' : '') + 'Microsoft\\Windows\\CurrentVersion\\Uninstall\\Jagex Launcher', 'InstallLocation'); const p = at && path.join(at.replace(/"/g, ''), 'JagexLauncher.exe'); if (ok(p)) { exe = p; break; } }
  if (!exe) exe = (await lib()).find(x => x.source === 'app' && /^jagex launcher$/i.test(x.name))?.path; if (!exe) return 'missing'; const err = await shell.openPath(exe); if (!err) restFor(exe, { game:true }); return err;
});
ipcMain.handle('runelite', async (e, chosen) => {
  const env = process.env;
  const exe = [chosen, path.join(env.LOCALAPPDATA || '', 'RuneLite', 'RuneLite.exe'), path.join(env.ProgramFiles || '', 'RuneLite', 'RuneLite.exe')]
    .find(p => p && /runelite[^\\/]*\.(exe|jar|lnk)$/i.test(p) && fs.existsSync(p));
  if (!exe) return 'missing';
  const err = await shell.openPath(exe); if (!err) restFor(exe, { game:true }); return err;
});
ipcMain.handle('discordApp', async () => {
  if (!app.getApplicationNameForProtocol('discord://')) return false;
  try { await shell.openExternal('discord://'); return true; } catch { return false; }
});
ipcMain.handle('claudeInstalled', () => !!app.getApplicationNameForProtocol('claude://'));
ipcMain.handle('claudeOpen', async () => {
  if (!app.getApplicationNameForProtocol('claude://')) return false;
  try { await shell.openExternal('claude://'); return true; } catch { return false; }
});
ipcMain.handle('defaultBrowser', async () => (await addons.defaultBrowser())?.name || null);
// Always the user's default browser; when we can, its new window is moved over the widget.
ipcMain.handle('openMine', async (e, url) => {
  if (!/^https?:\/\//i.test(url)) return 'Not a web page';
  const href = new URL(url).href, b = await addons.defaultBrowser(), win = BrowserWindow.fromWebContents(e.sender);
  if (!b || !win) { await shell.openExternal(href); return ''; }
  const r = screen.dipToScreenRect(win, win.getBounds());
  spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'openbrowser.ps1'),
    '-Exe', b.exe, '-Argument', href, '-X', String(r.x), '-Y', String(r.y), '-W', String(Math.max(r.width, 500)), '-H', String(Math.max(r.height, 400))], { windowsHide:true, stdio:'ignore' })
    .on('error', () => shell.openExternal(href));
  return '';
});
ipcMain.on('pin', (e, id, on) => { const w = wins.get(id); if (!w) return; w.stay = !!on || !!find(id)?.pin; w.setAlwaysOnTop(w.stay || state.onTop); });
ipcMain.handle('fullscreen', (e, id, on) => {
  const w = find(id), win = wins.get(id); if (!w || !win) return false;
  if (on) {
    win.full = true; win.setBounds(screen.getDisplayMatching(win.getBounds()).workArea); win.moveTop(); win.focus();
  } else {
    win.setBounds({ x:w.x, y:w.y, width:w.w, height:w.h }); win.full = false;
  }
  return !!win.full;
});
ipcMain.handle('launch', (e, id) => launchItem(id));
async function launchItem(id) {
  const it = (await lib()).find(x => x.id === id); if (!it) return 'Not found';
  if (it.source === 'emu') {
    const c = emulators.command(it, emus, state.emu?.choice?.[id]);
    if (c.error) return c.error;
    return new Promise(done => {
      const child = spawn(c.exe, c.args, { cwd:path.dirname(c.exe), detached:true, stdio:'ignore' });
      child.on('error', err => done(err.message)); child.on('spawn', () => { child.unref(); done(''); desk.rest({ game:true, child }); });
    });
  }
  try {
    if (it.target) { await shell.openExternal(it.target); if (it.installed !== false) desk.rest({ game:true, steam:it.source === 'steam', exe:it.source === 'epic' && it.iconPath ? path.basename(it.iconPath) : null }); return ''; }
    const err = await shell.openPath(it.path); if (!err) restFor(it.path); return err;
  }
  catch (err) { return err.message; }
}
ipcMain.handle('art', async (e, ref) => {
  const it = ref.id ? (await lib()).find(x => x.id === ref.id) : ref;
  if (!it) return null;
  if (it.cover) return /^https:/.test(it.cover) ? it.cover : pathToFileURL(it.cover).href;
  const p = it.iconPath || it.path;
  return p ? /^https?:/i.test(p) ? siteIcon(p) : bigIcon(p) : null;
});
ipcMain.handle('thumb', (e, p) => {
  const img = nativeImage.createFromPath(p);
  return img.isEmpty() ? null : img.resize({ width:200, quality:'good' }).toDataURL();
});
let prev = os.cpus();
ipcMain.handle('stats', () => {
  const now = os.cpus(); let idle = 0, total = 0;
  now.forEach((c, i) => { for (const k in c.times) total += c.times[k] - (prev[i]?.times[k] || 0); idle += c.times.idle - (prev[i]?.times.idle || 0); });
  if (total > 0) ipcMain.cpu = Math.round(100 * (1 - idle / total));
  if (total > 200) prev = now;
  return { cpu: ipcMain.cpu || 0, used: os.totalmem() - os.freemem(), total: os.totalmem(), up: os.uptime() };
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => openPanel());
  app.whenReady().then(async () => {
    guardBrowsing(); guardDiscord(); app.setAppUserModelId('Lumipine'); load(); for (const a of state.addons || []) await loadAddon(a); studio.init({ get state() { return state; }, setWidgets:list => state.widgets = list, save, broadcast, reopen, addWidget, preset:setPreset, overlay, tray:trayMenu, reload:id => wins.get(id)?.webContents.send('looks', find(id)?.data.space), hotkeys, SIZES, recovered:() => recovered, fresh:() => structuredClone(DEFAULT), workArea:() => screen.getPrimaryDisplay().workArea, wins, drop:id => { state.widgets = state.widgets.filter(x => x.id !== id); wins.get(id)?.destroy(); } });
    desk.init({ get state() { return state; }, wins, save, broadcast, overlay, open:openWidget, tray:trayMenu, lib, reload:() => { for (const w of state.widgets) if (['launcher','dock','folder','favorites'].includes(w.type)) wins.get(w.id)?.reload(); },
      shut:() => { panel?.destroy(); quickBar?.destroy(); sky.forEach(w => w.destroy()); sky = []; spotify.stop(); }, tell:(title, content) => { try { tray.displayBalloon({ title, content, icon:nativeImage.createFromPath(path.join(__dirname, 'orb.png')), iconType:'custom' }); } catch {} } });
    ipcMain.handle('desk', async (e, action, p) => { if (!Object.hasOwn(desk.ACTIONS, action)) return; try { return await desk.ACTIONS[action](p, BrowserWindow.fromWebContents(e.sender)); } catch (err) { console.error('desk', action, err); return { error:"That didn't work." }; } });
    const ask = async (props, extra = {}) => (await dialog.showOpenDialog({ properties:props, ...extra })).filePaths?.[0];
    modman.init({ lib, dolphin:() => { const e = emus.find(x => x.key === 'dolphin'), c = [e && path.join(path.dirname(e.path), 'User'), path.join(app.getPath('documents'), 'Dolphin Emulator'), path.join(app.getPath('appData'), 'Dolphin Emulator')].filter(Boolean), u = c.find(d => fs.existsSync(d)); return u ? path.join(u, 'Load') : e ? path.join(c[2] || c[1], 'Load') : null; }, state:() => state, save, data:app.getPath('userData'), downloads:() => app.getPath('downloads'), tell:m => { for (const w of state.widgets) if (w.type === 'launcher') wins.get(w.id)?.webContents.send('modWork', m); const c = m.caught, f = m.found; try { tray?.displayBalloon({ title:c ? 'Mod installed' : 'Mod found in Downloads', content:c ? `${c.name} is in ${c.game}. Turn it off or remove it in the launcher's Mods tab.` : `${f.name}: ${f.why || 'open the launcher’s Mods tab to pick its game.'}`, icon:nativeImage.createFromPath(path.join(__dirname, 'orb.png')), iconType:'custom' }); } catch {} }, open:u => shell.openExternal(u), pickFolder:at => ask(['openDirectory'], { title:'Pick a folder', defaultPath:at }), pickFile:() => ask(['openFile'], { title:'Pick a mod you downloaded' }) });
    modman.track(); ipcMain.handle('wiki', async (e, action, p) => { if (!Object.hasOwn(runewiki.ACTIONS, action)) return; try { return await runewiki.ACTIONS[action](p && typeof p === 'object' ? p : {}); } catch (err) { if (!err.plain) console.error('wiki', action, err); return { error:err.plain ? err.message : "That didn't work. Try again." }; } });
    ipcMain.handle('pads', (e, action, p) => pads.run(action, p, BrowserWindow.fromWebContents(e.sender)));
    retro.init({ state:() => state, save, fetch:(...a) => fetch(...a), rescan:() => lib(true), emus:() => emus }); ipcMain.handle('retro', async (e, action, p) => retro.run(action, p, BrowserWindow.fromWebContents(e.sender), m => { if (!e.sender.isDestroyed()) e.sender.send('retroWork', m); }));
    ipcMain.handle('songs', (e, action, p) => songs.run(action, p, BrowserWindow.fromWebContents(e.sender))); ipcMain.on('songsLive', (e, on) => { const win = BrowserWindow.fromWebContents(e.sender); if (win) win.stay = !!on || !!state.widgets.find(x => wins.get(x.id) === win)?.pin; });
    ipcMain.handle('hub', (e, action, p) => hub.run(action, p));
    ipcMain.handle('watch', async (e, action, p) => { if (!Object.hasOwn(catalog.ACTIONS, action)) return; try { return await catalog.ACTIONS[action](p && typeof p === 'object' ? p : {}); } catch (err) { if (!err.plain) console.error('watch', action, err); return { error:err.plain ? err.message : "That didn't work. Try again." }; } });
    runeplug.init({ data:app.getPath('userData') }); ipcMain.handle('runePlug', async (e, action, p) => { if (!Object.hasOwn(runeplug.ACTIONS, action)) return; try { return await runeplug.ACTIONS[action](p && typeof p === 'object' ? p : {}); } catch (err) { if (!err.plain) console.error('runelite', action, err); return { error:err.plain ? err.message : "That didn't work. Try again." }; } });
    ipcMain.handle('mods', async (e, action, p) => { if (!Object.hasOwn(modman.ACTIONS, action)) return; try { const r = await modman.ACTIONS[action](p && typeof p === 'object' ? p : {}, m => { if (!e.sender.isDestroyed()) e.sender.send('modWork', m); }); if (action === 'folderOf') { if (r) shell.openPath(r); return true; } return r; } catch (err) { if (!err.plain) console.error('mods', action, err); return { error:err.plain ? err.message : "That didn't work. Try again." }; } });
    layer.init({ wins, get state() { return state; }, resting:desk.resting }); dockin.init({ up:layer.up }); pads.init({ get state() { return state; }, save, library:() => lib(), steamRoot:() => library.steamRoot(), send:m => { if (panel && !panel.isDestroyed()) panel.webContents.send('pads', m); } }); pads.start(); hub.init({ get state() { return state; }, save });
    state.widgets.forEach(openWidget); overlay(); { const t = state.start || {}, big = !atLogin && !process.env.LUMIPINE_PLAIN; if (big && t.intro !== false) playIntro(() => openPanel(t.full !== false)); else openPanel(big && t.full !== false); }
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname,'icon-small.png')).resize({ width:32, height:32, quality:'best' }));
    tray.setToolTip('Lumipine');
    trayMenu();
    state.hotkeys ||= [{ id:'quick', keys:'Control+Alt+Space', action:'quick' }];
    hotkeys.init({ get state() { return state; }, wins, add:addWidget, panel:openPanel, launch:async id => (await lib()).some(x => x.id === id) ? launchItem(id) : /^(https?|steam|com\.epicgames\.launcher):/i.test(id) ? shell.openExternal(id) : path.isAbsolute(id) && shell.openPath(id).then(err => !err && PROGRAM.test(id) && restFor(id)), quick:quickLaunch, wake:desk.wake, resting:desk.resting, wallNext:() => desk.ACTIONS.wallNext(), rest:() => desk.ACTIONS.restNow(), music:(k, c, v) => spotify.send(k, c, v), layout:id => studio.act('layoutApply', id), theme:id => studio.theme(id),
      lock:() => process.platform === 'win32' && execFile(system32('rundll32.exe'), ['user32.dll,LockWorkStation'], () => {}), effects:() => { state.theme.anim = state.theme.anim === false; overlay(); save(); broadcast(); } });
    tray.on('click', () => desk.resting() ? desk.wake() : openPanel());
  });
  app.on('window-all-closed', () => {});
  // older versions started with Windows without saying so; add the note so the opening does not play at every sign-in
  if (process.platform === 'win32') app.whenReady().then(() => { if (app.getLoginItemSettings().openAtLogin && !app.getLoginItemSettings({ args:LOGIN }).openAtLogin) app.setLoginItemSettings({ openAtLogin:true, args:LOGIN }); });
  // the app used to be called Nebula Deck: move its "Start with Windows" entry over to the new name
  if (process.platform === 'win32') app.whenReady().then(() => {
    const run = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
    execFile('reg', ['query', run, '/v', 'NebulaDeck'], { windowsHide:true }, err => { if (err) return; app.setLoginItemSettings({ openAtLogin:true, args:LOGIN }); execFile('reg', ['delete', run, '/v', 'NebulaDeck', '/f'], { windowsHide:true }, () => {}); });
  });
  app.on('before-quit', () => { quitting = true; pads.stop(); layer.stop(); dockin.leave(); hotkeys.stop(); spotify.stop(); if (state) writeNow(); });
}
