// Draws a widget made in Widget Studio. The same code runs on the desktop and in the studio's preview.
const BLOCK_NAMES = { text:'Text', time:'Clock', date:'Date', greeting:'Greeting', countdown:'Countdown', weather:'Weather', ring:'Ring meter', bar:'Bar meter', icon:'Icon', image:'Picture', button:'Button', counter:'Counter', note:'Notes', shape:'Shape' };
const BLOCK_ICON = { text:'notes', time:'clock', date:'calendar', greeting:'heart', countdown:'countdown', weather:'weather', ring:'system', bar:'battery', icon:'star', image:'photo', button:'play', counter:'plus', note:'file', shape:'window' };
const SOURCE_NAMES = { cpu:'CPU', ram:'Memory', battery:'Battery', day:'Day so far', week:'Week so far', year:'Year so far', fixed:'Fixed number' };
const live = { stats:null, battery:null, weather:new Map() };
function meterValue(b) {
  const n = new Date(), day = (n.getHours() * 60 + n.getMinutes()) / 1440;
  return b.source === 'cpu' ? live.stats?.cpu ?? 0 : b.source === 'ram' ? (live.stats ? 100 * live.stats.used / live.stats.total : 0) : b.source === 'battery' ? (live.battery ? live.battery.level * 100 : 100)
    : b.source === 'day' ? day * 100 : b.source === 'week' ? (((n.getDay() + 6) % 7) + day) / 7 * 100 : b.source === 'year' ? (n - new Date(n.getFullYear(), 0, 1)) / (new Date(n.getFullYear() + 1, 0, 1) - new Date(n.getFullYear(), 0, 1)) * 100 : b.value;
}
function drawBlock(b, host) {   // returns [element, update()]; host.store keeps typed notes and counters
  const n = el('div', { class:'blk b-' + b.type }), s = n.style; let tick = () => {};
  Object.assign(s, { left:b.x + 'px', top:b.y + 'px', width:b.w + 'px', height:b.h + 'px', fontSize:b.size + 'px', fontWeight:b.weight, textAlign:b.align, opacity:b.opacity });
  if (b.color) { s.color = b.color; s.setProperty('--c', b.color); } s.setProperty('--r', b.radius + 'px');
  const label = el('div', { class:'lbl' }), say = t => { if (label.textContent !== t) label.textContent = t; };
  if (['text','time','date','greeting'].includes(b.type)) n.append(label);
  if (b.type === 'text') say(b.text || 'Your text');
  if (b.type === 'time') tick = () => say(new Date().toLocaleTimeString([], { hour:'numeric', minute:'2-digit', ...(b.format === 'sec' ? { second:'2-digit' } : {}), hour12:b.format !== '24' }).replace(b.format === '12' || b.format === 'sec' ? /$^/ : /\s?[AP]M/i, ''));
  if (b.type === 'date') tick = () => say(new Date().toLocaleDateString([], b.format === 'short' ? { month:'short', day:'numeric' } : b.format === 'day' ? { weekday:'long' } : b.format === 'num' ? { day:'numeric' } : { weekday:'long', month:'long', day:'numeric' }));
  if (b.type === 'greeting') tick = () => { const h = new Date().getHours(); say(`Good ${h < 5 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'}${b.text ? ', ' + b.text : ''}`); };
  if (b.type === 'countdown') { const num = el('b'), cap = el('span'); n.append(num, cap); tick = () => { if (!b.date) { num.textContent = '—'; cap.textContent = 'Pick a date'; return; } const [y, m, d] = b.date.split('-').map(Number), t = new Date(), k = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5); num.textContent = Math.abs(k); cap.textContent = b.text || (k === 0 ? "It's today!" : k < 0 ? 'days ago' : k === 1 ? 'day to go' : 'days to go'); }; }
  if (b.type === 'weather') { const num = el('b'), cap = el('span'); n.append(num, cap); tick = () => { const w = live.weather.get(b.city + b.unit); num.textContent = w?.temp != null ? Math.round(w.temp) + '°' : '—'; cap.textContent = !b.city ? 'Set a city' : w?.error || (w ? w.words : 'Loading…'); }; }
  if (b.type === 'ring' || b.type === 'bar') {
    const val = el('b'), cap = el('span', {}, b.text || SOURCE_NAMES[b.source]);
    if (b.type === 'ring') { const NS = 'http://www.w3.org/2000/svg', g = document.createElementNS(NS, 'svg'); g.setAttribute('viewBox', '0 0 100 100'); for (const c of ['base','arc']) { const q = document.createElementNS(NS, 'circle'); for (const [k, v] of [['cx',50],['cy',50],['r',43],['pathLength',100],['class',c]]) q.setAttribute(k, v); g.append(q); } n.append(g, el('div', { class:'in' }, val, cap)); }
    else n.append(el('div', { class:'top' }, cap, val), el('div', { class:'rail' }, el('i')));
    tick = () => { const v = Math.round(meterValue(b)); val.textContent = v + '%'; s.setProperty('--v', v); };
  }
  if (b.type === 'icon') n.append(b.icon ? el('img', { src:b.icon, draggable:false }) : GLYPHS[b.glyph] ? logo(b.glyph) : icon(PATHS[b.glyph] ? b.glyph : 'star'));
  if (b.type === 'image') b.img ? s.backgroundImage = `url("${b.img}")` : n.append(icon('photo'));
  if (b.type === 'shape') n.classList.add(b.fill);
  if (b.type === 'button') { n.classList.add(b.fill); if (b.icon) n.append(el('img', { src:b.icon, draggable:false })); else if (b.glyph && PATHS[b.glyph]) n.append(icon(b.glyph)); if (b.text) n.append(el('span', {}, b.text)); }
  if (b.type === 'counter') { const v = el('b', {}, String(host.store[b.id] || 0)), by = k => el('button', { onclick:() => { host.store[b.id] = (host.store[b.id] || 0) + k; v.textContent = host.store[b.id]; host.saved?.(); } }, k > 0 ? '+' : '−'); n.append(by(-1), el('div', { class:'in' }, v, el('span', {}, b.text || '')), by(1)); }
  if (b.type === 'note') { const a = el('textarea', { placeholder:b.text || 'Type here…', value:host.store[b.id] || '', oninput:() => { host.store[b.id] = a.value; host.saved?.(); } }); n.append(a); }
  if (b.action !== 'none' && host.act && !['counter','note'].includes(b.type)) { n.classList.add('go'); n.tabIndex = 0; n.onclick = () => host.act(b); n.onkeydown = e => { if (e.key === 'Enter') host.act(b); }; }
  tick(); return [n, tick];
}
// host: { store, saved(), act(block) }. Returns refresh(), which updates every live number once.
function drawDesign(root, d, host) {
  root.className = 'design bg-' + d.bg; root.style.width = d.w + 'px'; root.style.height = d.h + 'px'; root.style.setProperty('--bgc', d.color);
  const made = d.blocks.map(b => drawBlock(b, host)); root.replaceChildren(...made.map(m => m[0]));
  const needs = k => d.blocks.some(b => ['ring','bar'].includes(b.type) && k.includes(b.source)), towns = d.blocks.filter(b => b.type === 'weather' && b.city);
  let turn = 0;
  return async () => {
    if (needs(['cpu','ram']) && turn % 2 === 0) live.stats = await api.stats();
    if (needs(['battery']) && !live.battery) live.battery = await navigator.getBattery().catch(() => null);
    if (turn % 900 === 0) for (const b of towns) api.weather(b.city, b.unit).then(r => { live.weather.set(b.city + b.unit, r.error ? r : { ...r, words:skyWords(r.code, r.day) }); made.forEach(m => m[1]()); });
    turn++; made.forEach(m => m[1]());
  };
}
const skyWords = (c, day) => c === 0 ? (day ? 'Sunny' : 'Clear') : c <= 1 ? 'Mostly clear' : c === 2 ? 'Partly cloudy' : c === 3 ? 'Cloudy' : c <= 48 ? 'Foggy' : c <= 67 || (c >= 80 && c <= 82) ? 'Rain' : c <= 77 || c === 85 || c === 86 ? 'Snow' : 'Storms';
function customView() {
  const d = state.designs?.find(x => x.id === data().design);
  if (!d) return body.append(el('div', { class:'blank' }, icon('window'), 'This design was deleted. Make a new one in Widget Studio.'));
  data().store ||= {};
  const root = el('div'), fit = () => root.style.zoom = Math.max(.2, Math.min((innerWidth - 16) / d.w, (innerHeight - 16) / d.h));
  const act = b => { if (b.action === 'open' && b.target) api.open(b.target); else if (b.action === 'lock') api.quick('lock'); else if (b.action === 'panel') api.panel(); else if (b.action === 'play') api.music('spotify', 'toggle'); else if (['next','prev'].includes(b.action)) api.music('spotify', b.action); };
  const refresh = drawDesign(root, d, { store:data().store, saved:commit, act });
  document.body.classList.toggle('bare', d.bg !== 'theme'); body.append(root); fit(); addEventListener('resize', fit); every(1000, refresh);
}
