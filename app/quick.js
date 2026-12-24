// The Quick Launch bar: programs, games, widgets, layouts, themes, commands, websites and sums.
const Q = id => document.getElementById(id); let items = [], hits = [], at = 0, state, lib = []; Q('mag').append(icon('search'));
const letters = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function score(name, q) {   // whole start beats word start beats initials beats anywhere beats scattered letters
  const n = letters(name); if (n.startsWith(q)) return 100 - n.length / 50; if (n.split(/[\s\-_.:]+/).some(w => w.startsWith(q))) return 80 - n.length / 50; if (n.split(/[\s\-_.:]+/).map(w => w[0]).join('').startsWith(q)) return 70; if (n.includes(q)) return 55; let i = 0; for (const c of n) if (c === q[i]) i++; return i === q.length && q.length > 1 ? 20 - n.length / 50 : 0;
}
function sum(q) {   // plain arithmetic, worked out by hand so nothing typed here is ever run as code
  if (!/^[\d\s.+\-*/()%x×÷,]+$/.test(q) || !/\d\s*[+\-*/x×÷%]\s*[\d(.-]/.test(q)) return null; const t = q.replace(/[x×]/g, '*').replace(/÷/g, '/').replace(/,/g, '').match(/\d*\.?\d+|[+\-*/()%]/g); let i = 0;
  const atom = () => { const k = t[i++]; if (k === '(') { const v = add(); if (t[i++] !== ')') throw 0; return v; } if (k === '-') return -atom(); if (!/\d/.test(k)) throw 0; let v = +k; if (t[i] === '%' && !/[\d(]/.test(t[i + 1] || '')) { i++; v /= 100; } return v; }, mul = () => { let v = atom(); while ('*/%'.includes(t[i] || '#')) { const o = t[i++], b = atom(); v = o === '*' ? v * b : o === '/' ? v / b : v % b; } return v; }, add = () => { let v = mul(); while ('+-'.includes(t[i] || '#')) v = t[i++] === '+' ? v + mul() : v - mul(); return v; };
  try { const v = add(); return i === t.length && Number.isFinite(v) ? String(+v.toFixed(8)) : null; } catch { return null; }
}
const face = g => () => logo(g, true);
function gather() {
  const s = state, W = Object.keys(NAMES).filter(k => k !== 'custom');
  items = [...lib.filter(x => x.installed !== false).map(x => ({ name:x.name, sub:{ steam:'Steam game', epic:'Epic game', emu:x.system, app:'Program' }[x.source], id:x.id, go:{ action:'launch', arg:x.id } })),
    ...s.widgets.map(w => ({ name:w.data.title || NAMES[w.type], sub:'Bring up this widget', pic:face(w.type), go:{ action:'widget', arg:w.id } })), ...s.layouts.map(l => ({ name:l.name, sub:'Switch to this layout', pic:face('all'), go:{ action:'layout', arg:l.id } })), ...s.themes.map(t => ({ name:t.name, sub:'Use this theme', pic:face('photo'), go:{ action:'theme', arg:t.id } })),
    ...[['Open Lumipine','panel','','custom'],['Lock this PC','lock','','quick'],['Show or hide all widgets','toggleAll','','all'],['Play or pause','music','toggle','applemusic'],['Next song','music','next','applemusic'],['Previous song','music','prev','applemusic']].map(([name, action, arg, g]) => ({ name, sub:action === 'music' ? 'Whatever is playing' : 'Command', pic:face(g), go:{ action, arg, player:'any' } })), ...W.map(k => ({ name:'Add ' + NAMES[k], sub:'New widget', low:true, pic:face(k), go:{ action:'newWidget', arg:k } }))];
}
function show() {
  const raw = Q('q').value.trim(), q = letters(raw), used = JSON.parse(localStorage.getItem('used') || '{}');
  hits = !q ? items.filter(x => x.id && used[x.id]).sort((a, b) => used[b.id] - used[a.id]).slice(0, 6) : items.map(x => [score(x.name, q) - (x.low ? 30 : 0) + (used[x.id] ? 6 : 0), x]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 7).map(x => x[1]);
  const total = sum(raw); if (total !== null) hits.unshift({ name:`${raw} = ${total}`, sub:'Press Enter to copy', pic:face('system'), copy:total }); if (raw) { const site = /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(raw) || /^https?:/i.test(raw), hit = { name:site ? 'Go to ' + raw : `Search the web for “${raw}”`, sub:'In your browser', pic:face(site ? 'web' : 'search'), go:{ action:'open', arg:toUrl(raw) } }; site ? hits.unshift(hit) : hits.push(hit); }
  at = 0; Q('hits').replaceChildren(...hits.map((x, i) => { const pic = el('div', { class:'pic' }, x.pic ? x.pic() : monogram(x.name)); if (x.id) api.cover(x.id).then(c => { const src = c.icon || c.urls?.[0]; if (!src) return; const im = new Image(); im.onload = () => pic.replaceChildren(im); im.src = src; }); return el('div', { class:'hit' + (i ? '' : ' on'), onclick:() => go(i), onmousemove:() => mark(i) }, pic, el('div', {}, el('b', {}, x.name), el('small', {}, x.sub || ''))); }));
}
function mark(i) { at = i; [...Q('hits').children].forEach((n, k) => n.classList.toggle('on', k === i)); }
function go(i) { const x = hits[i]; if (!x) return; if (x.copy) { navigator.clipboard.writeText(x.copy).catch(() => {}); return api.quickHide(); } if (x.id) { try { const u = JSON.parse(localStorage.getItem('used') || '{}'); u[x.id] = Date.now(); localStorage.setItem('used', JSON.stringify(u)); } catch {} } api.quickDo(x.go); }
Q('q').oninput = show; document.onkeydown = e => { if (e.key === 'Escape') api.quickHide(); if (e.key === 'Enter') go(at); if (['ArrowDown','ArrowUp','Tab'].includes(e.key) && hits.length) { e.preventDefault(); mark((at + (e.key === 'ArrowUp' || e.shiftKey ? -1 : 1) + hits.length) % hits.length); Q('hits').children[at].scrollIntoView({ block:'nearest' }); } };
const dress = () => { lookTokens(state.theme); const t = state.theme, b = document.body.style; b.setProperty('--accent', t.accent); b.setProperty('--scene', t.style === 'solid' ? 'none' : `url(${new URL('themes/s/' + (t.preset || t.style) + '.jpg', location.href)})`); };
async function wake() { state = await api.get(); dress(); lib = await api.library(); gather(); Q('q').value = ''; show(); Q('q').focus(); }
api.onState(s => { state = s; dress(); gather(); }); api.onQuick(wake); wake();
