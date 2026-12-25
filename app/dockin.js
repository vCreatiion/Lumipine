// Shows a real program (Steam, Epic, Discord, your browser...) inside a widget. It is the real program, so whoever is signed in there stays signed in.
const api = require('./winapi'), { screen, shell } = require('electron'); let D; const held = new Map(); const init = d => { D = d; };
// done with this one, without touching its window
const drop = n => { clearInterval(n.timer); if (held.get(n.win) === n) held.delete(n.win); };
const look = n => { const other = new Set([...held.values()].filter(x => x !== n).map(x => x.h)); if (n.skip) for (const h of n.skip) other.add(h); return api.find(n.apps, other); };
const spot = n => { const b = n.win.getBounds(), r = n.rect; return screen.dipToScreenRect(n.win, { x:Math.round(b.x + r.x), y:Math.round(b.y + r.y), width:Math.round(r.w), height:Math.round(r.h) }); };
const tell = (n, s) => { if (!n.win.isDestroyed()) n.win.webContents.send('dockin', { key:n.key, state:s }); };
function step(n) {
  if (n.win.isDestroyed()) return leave(n.win, true);
  if (!n.h) { if (++n.tries > 2600) { tell(n, 'none'); return leave(n.win); } if (n.tries === 170) tell(n, 'slow'); if (n.tries % 3) return; const h = look(n); if (!h) return; n.h = h; n.was = api.rectOf(h); api.restore(h); n.fresh = 8; }
  if (!api.alive(n.h)) { const h = n.skip ? 0 : look(n); if (h) { n.h = h; n.fresh = 8; return; } tell(n, 'closed'); return drop(n); }
  if (!n.win.isVisible() || n.win.isMinimized()) { if (!n.away) { n.away = true; api.tuck(n.h); } return; } if (n.away) { n.away = false; api.bring(n.h); n.fresh = 4; }
  if (api.iconic(n.h)) { if (n.fresh) { n.fresh--; api.restore(n.h); return; } tell(n, 'closed'); return drop(n); }   // minimized by hand: let go
  const s = spot(n), r = { x:s.x, y:s.y, w:s.width, h:s.height }, at = api.rectOf(n.h), f = api.front(), mine = api.handle(n.win), key = [r.x, r.y, r.w, r.h].join(); if (!at) return;
  const off = Math.abs(at.x - r.x) + Math.abs(at.y - r.y) + Math.abs(at.w - r.w) + Math.abs(at.h - r.h) > 3; if (off && (n.fresh || n.key2 !== key)) { api.lay(n.h, r, false); n.moves = 0; } else if (off && ++n.moves < 5) api.lay(n.h, r, false); else if (off && n.moves === 5) { const is = api.rectOf(n.h), c = { w:Math.min(is.w, r.w), h:Math.min(is.h, r.h) }; if (is.w < r.w || is.h < r.h) api.lay(n.h, { x:Math.round(r.x + (r.w - c.w) / 2), y:Math.round(r.y + (r.h - c.h) / 2), ...c }, false); } n.key2 = key; if (n.fresh) n.fresh--; else if (!n.told) { n.told = true; tell(n, 'ready'); }
  if (f === mine && n.f !== f) api.over(n.h); else if (f === n.h && n.f !== f) api.under(mine, n.h); n.f = f; if (!n.first) { n.first = true; if (D.up()) { api.top(n.h, true); n.topped = true; } api.over(n.h); }
  if (D.up() !== !!n.topped) { n.topped = D.up(); api.top(n.h, n.topped); if (!n.topped) api.under(mine, n.h); }
}
// start: opens the program. alone: always a new window of it (a browser), never one that is already open.
async function show({ win, key, apps, link, rect, start, alone }) {
  start ||= () => shell.openExternal(link); if (!api.ok()) { await start(); return 'outside'; } const was = held.get(win);
  if (was && was.key === key && was.h && !alone && api.alive(was.h)) { was.rect = rect; await start(); return 'ready'; }
  leave(win); const n = { win, key, apps, rect, h:0, tries:0, moves:0, fresh:0, skip:alone ? api.all(apps) : null }; held.set(win, n); try { await start(); } catch (e) { console.error('dockin start', e.message); drop(n); return 'missing'; } if (held.get(win) !== n) return 'left'; n.timer = setInterval(() => { try { step(n); } catch (e) { console.error('dockin', e); leave(win); } }, 90); return 'opening';
}
function move(win, rect) { const n = held.get(win); if (n && rect.w > 50 && rect.h > 50) n.rect = rect; }
function leave(win, gone) { if (!win) return [...held.keys()].forEach(w => leave(w)); const n = held.get(win); if (!n) return; drop(n); if (n.h && api.ok() && api.alive(n.h)) { if (n.topped) api.top(n.h, false); if (n.was && n.was.w > 300) api.lay(n.h, n.was, false); if (!gone) api.tuck(n.h); } }
module.exports = { init, show, move, leave, on:win => held.get(win)?.key || null, running:apps => api.ok() && !!api.find(apps) };
