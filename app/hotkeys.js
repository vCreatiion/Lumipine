// Keyboard shortcuts that work anywhere in Windows. Only the exact combinations the user sets are listened for.
const { globalShortcut, shell } = require('electron'), { execFile } = require('child_process');
const KEY = /^(?:(?:Control|Alt|Shift|Super)\+){0,4}(?:[A-Z0-9]|F(?:[1-9]|1\d|2[0-4])|Space|Tab|Up|Down|Left|Right|Home|End|PageUp|PageDown|Insert|Delete|num[0-9]|numadd|numsub|nummult|numdiv|numdec|[-=\[\]\\;',.\/`]|MediaPlayPause|MediaNextTrack|MediaPreviousTrack|MediaStop|VolumeUp|VolumeDown|VolumeMute)$/;
const ACTIONS = ['toggleAll','widget','music','layout','nextLayout','theme','open','panel','lock','launcher','search','note','effects','newWidget','launch','quick','rest','wallNext'];
const PLAYERS = ['spotify','applemusic','ytmusic','lofi','any'], CMDS = ['toggle','next','prev','up','down','mute'];
const usable = k => KEY.test(k) && (/^(F\d+|Media|Volume)/.test(k) || /^(Control|Alt|Super)/.test(k) || /\+(Control|Alt|Super)\+/.test(k));
const clean = (h, trusted) => { const a = String(h?.arg ?? '').slice(0, 600); return h && KEY.test(h.keys) && ACTIONS.includes(h.action) && (trusted || !['open','launch'].includes(h.action) || /^https:\/\//i.test(a)) ? { id:typeof h.id === 'string' && /^[a-z0-9]{1,24}$/i.test(h.id) ? h.id : 'h' + Math.random().toString(36).slice(2, 9), keys:h.keys, action:h.action, arg:a, label:String(h.label ?? '').slice(0, 60), ...(PLAYERS.includes(h.player) ? { player:h.player } : {}), on:h.on !== false } : null; };
const VK = { toggle:0xB3, next:0xB0, prev:0xB1, up:0xAF, down:0xAE, mute:0xAD };
let D, status = {}, resting = false; const levels = {};
async function music(player, cmd) {
  if (!CMDS.includes(cmd)) return;
  if (player === 'lofi') { const w = D.state.widgets.find(x => x.type === 'lofi'); return w ? D.wins.get(w.id)?.webContents.send('lofi', cmd) : undefined; }
  if (player === 'any') { if (process.platform === 'win32') execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Add-Type -Name K -Namespace N -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, int f, int e);'; [N.K]::keybd_event(${VK[cmd]},0,0,0); [N.K]::keybd_event(${VK[cmd]},0,2,0)`], { windowsHide:true }, () => {}); return; }
  if (['toggle','next','prev'].includes(cmd)) return D.music(player, cmd);
  const now = await D.music(player, 'state'); if (!(now.volume >= 0)) return;
  if (cmd === 'mute') { if (now.volume > 0) levels[player] = now.volume; return D.music(player, 'volume', now.volume > 0 ? 0 : levels[player] || .5); }
  return D.music(player, 'volume', Math.min(1, Math.max(0, now.volume + (cmd === 'up' ? .08 : -.08))));
}
let hidden = false;
function bring(id) {   // first press brings the widget up, the next one puts it away
  const win = D.wins.get(id); if (!win) return; const up = win.isVisible() && (win.isFocused() || win.lifted);
  if (up) { win.lifted = false; win.setAlwaysOnTop(!!D.state.onTop); win.hide(); } else { win.lifted = true; win.show(); win.setAlwaysOnTop(true); win.moveTop(); win.focus(); }
}
function run(h) {
  if (D.resting() && ['toggleAll','widget','launcher','search','note','layout','nextLayout','rest'].includes(h.action)) { hidden = false; D.wake(); if (['toggleAll','rest'].includes(h.action)) return; if (h.action !== 'widget') return void setTimeout(() => run(h), 900); return; }
  if (h.action === 'rest') D.rest(); if (h.action === 'wallNext') D.wallNext();
  const s = D.state, first = type => s.widgets.find(w => w.type === type), reach = type => { const w = first(type); if (w) bring(w.id); else D.add(type); };
  if (h.action === 'toggleAll') { hidden = !hidden; D.wins.forEach(w => { if (hidden) w.hide(); else { w.showInactive(); w.moveTop(); } }); }
  if (h.action === 'widget') bring(h.arg); if (h.action === 'launcher') reach('launcher'); if (h.action === 'search') reach('search'); if (h.action === 'note') reach('notes');
  if (h.action === 'music') music(h.player || 'spotify', h.arg);
  if (h.action === 'layout') D.layout(h.arg); if (h.action === 'nextLayout' && s.layouts.length) { const i = s.layouts.findIndex(l => l.id === s.activeLayout); D.layout(s.layouts[(i + 1) % s.layouts.length].id); }
  if (h.action === 'theme') D.theme(h.arg); if (h.action === 'panel') D.panel(); if (h.action === 'lock') D.lock(); if (h.action === 'effects') D.effects(); if (h.action === 'newWidget') D.add(h.arg);
  if (h.action === 'launch' && h.arg) D.launch(h.arg); if (h.action === 'quick') D.quick();
  if (h.action === 'open' && h.arg) /^https?:\/\//i.test(h.arg) ? shell.openExternal(h.arg) : shell.openPath(h.arg);
}
function apply() {
  globalShortcut.unregisterAll(); status = {}; if (resting) return status; const used = new Set();
  for (const h of D.state.hotkeys || []) { if (!h.on) { status[h.id] = 'off'; continue; } if (!usable(h.keys)) { status[h.id] = 'weak'; continue; } if (used.has(h.keys)) { status[h.id] = 'double'; continue; } used.add(h.keys); let ok = false; try { ok = globalShortcut.register(h.keys, () => run(h)); } catch {} status[h.id] = ok ? 'ok' : 'taken'; }
  return status;
}
module.exports = { init:d => { D = d; D.state.hotkeys = (D.state.hotkeys || []).map(h => clean(h, true)).filter(Boolean); apply(); }, apply, run, clean, usable, status:() => status, rest:on => { resting = !!on; return apply(); }, forgetHidden:() => hidden = false, stop:() => globalShortcut.unregisterAll() };
