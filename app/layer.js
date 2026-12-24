// Keeps widgets on the desktop. Clicking the desktop (or Win+D) normally pushes every window away; this brings the widgets back on top of it,
// and lets them slip behind again as soon as another program is used.
const api = require('./winapi'); let D, timer = null, up = false, last = 0;
const DESK = /^(Progman|WorkerW)$/;
function tick() {
  if (D.resting() || D.state.onTop) return; const f = api.front(); if (!f || (f === last && !up)) return; const same = f === last; last = f; const mine = api.pidOf(f) === process.pid, list = [...D.wins.values()].filter(w => !w.isDestroyed() && w.isVisible());
  if (DESK.test(api.className(f))) { if (!up || !same) { up = true; for (const w of list) { if (w.isMinimized()) w.restore(); api.top(api.handle(w), true); } } return; }
  if (up && !mine) { up = false; for (const w of list) { const h = api.handle(w); if (w.stay) continue; api.top(h, false); api.under(h, f); } }
}
function init(d) { D = d; if (api.ok()) timer = setInterval(() => { try { tick(); } catch (e) { console.error('layer', e); clearInterval(timer); } }, 250); }
module.exports = { init, up:() => up, stop:() => clearInterval(timer) };
