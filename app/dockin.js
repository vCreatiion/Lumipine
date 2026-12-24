// Shows a store's own program (Steam, Epic, GOG...) inside the launcher. It is the real program, so whoever is signed in there stays signed in.
const api = require('./winapi'), { screen, shell } = require('electron'); let D, now = null; const init = d => { D = d; };
const spot = n => { const b = n.win.getBounds(), r = n.rect; return screen.dipToScreenRect(n.win, { x:Math.round(b.x + r.x), y:Math.round(b.y + r.y), width:Math.round(r.w), height:Math.round(r.h) }); };
const tell = (n, s) => { if (!n.win.isDestroyed()) n.win.webContents.send('dockin', { key:n.key, state:s }); };
function step() {
  const n = now; if (!n) return; if (n.win.isDestroyed()) return leave(true);
  if (!n.h) { if (++n.tries > 2600) { tell(n, 'none'); return leave(); } if (n.tries === 170) tell(n, 'slow'); if (n.tries % 3) return; const h = api.find(n.apps); if (!h) return; n.h = h; n.was = api.rectOf(h); api.restore(h); n.fresh = 8; }
  if (!api.alive(n.h)) { const h = api.find(n.apps); if (h) { n.h = h; n.fresh = 8; return; } tell(n, 'closed'); now = null; clearInterval(n.timer); return; }
  if (!n.win.isVisible() || n.win.isMinimized()) { if (!n.away) { n.away = true; api.tuck(n.h); } return; } if (n.away) { n.away = false; api.bring(n.h); n.fresh = 4; }
  if (api.iconic(n.h)) { if (n.fresh) { n.fresh--; api.restore(n.h); return; } tell(n, 'closed'); now = null; clearInterval(n.timer); return; }   // minimized by hand: let go
  const s = spot(n), r = { x:s.x, y:s.y, w:s.width, h:s.height }, at = api.rectOf(n.h), f = api.front(), mine = api.handle(n.win), key = [r.x, r.y, r.w, r.h].join(); if (!at) return;
  const off = Math.abs(at.x - r.x) + Math.abs(at.y - r.y) + Math.abs(at.w - r.w) + Math.abs(at.h - r.h) > 3; if (off && (n.fresh || n.key2 !== key)) { api.lay(n.h, r, false); n.moves = 0; } else if (off && ++n.moves < 5) api.lay(n.h, r, false); else if (off && n.moves === 5) { const now = api.rectOf(n.h), c = { w:Math.min(now.w, r.w), h:Math.min(now.h, r.h) }; if (now.w < r.w || now.h < r.h) api.lay(n.h, { x:Math.round(r.x + (r.w - c.w) / 2), y:Math.round(r.y + (r.h - c.h) / 2), ...c }, false); } n.key2 = key; if (n.fresh) n.fresh--; else if (!n.told) { n.told = true; tell(n, 'ready'); }
  if (f === mine && n.f !== f) api.over(n.h); else if (f === n.h && n.f !== f) api.under(mine, n.h); n.f = f; if (!n.first) { n.first = true; if (D.up()) { api.top(n.h, true); n.topped = true; } api.over(n.h); }
  if (D.up() !== !!n.topped) { n.topped = D.up(); api.top(n.h, n.topped); if (!n.topped) api.under(mine, n.h); }
}
async function show({ win, key, apps, link, rect }) {
  if (!api.ok()) { await shell.openExternal(link); return 'outside'; }
  if (now && now.key === key && now.win === win && now.h && api.alive(now.h)) { now.rect = rect; await shell.openExternal(link); return 'ready'; }
  leave(); const n = now = { win, key, apps, rect, h:0, tries:0, moves:0, fresh:0 }; await shell.openExternal(link); if (now !== n) return 'left'; n.timer = setInterval(() => { try { step(); } catch (e) { console.error('dockin', e); leave(); } }, 90); return 'opening';
}
function move(win, rect) { if (now && now.win === win && rect.w > 50 && rect.h > 50) now.rect = rect; }
function leave(gone) { const n = now; if (!n) return; now = null; clearInterval(n.timer); if (n.h && api.ok() && api.alive(n.h)) { if (n.topped) api.top(n.h, false); if (n.was && n.was.w > 300) api.lay(n.h, n.was, false); if (!gone) api.tuck(n.h); } }
module.exports = { init, show, move, leave, on:() => now?.key || null };
