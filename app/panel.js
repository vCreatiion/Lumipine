let latest;   // the last state the main process sent
const $ = id => document.getElementById(id);
const TONES = { globe:205, xtree:145, mymusic:280, clips:350, dock:220, launcher:265, discord:236, rune:42, wiki:28, claude:18, web:200, favorites:48, spotify:145, applemusic:345, ytmusic:2, lofi:310, clock:160, weather:205, calendar:355, todo:130, notes:50, countdown:25, folder:38, search:190, quick:55, battery:120, system:165, photo:285, gallery:325 };
const GROUPS_ = 0, GROUPS = { 'Christmas':['globe','xtree'], 'Games and apps':['launcher','clips','discord','rune','wiki','claude','web','favorites'], 'Music':['mymusic','spotify','applemusic','ytmusic','lofi'], 'Every day':['clock','weather','calendar','todo','notes','countdown'], 'Your desktop':['dock','folder','search','quick','battery','system','photo','gallery'] };
for (const [name, kinds] of Object.entries(GROUPS)) $('cards').append(el('h2', {}, name), el('div', { class:'cards' }, ...kinds.map(k => {
  const art = logo(k); art.style.setProperty('--h', TONES[k]); return el('button', { onclick:() => api.add(k) }, art, NAMES[k], el('small', {}, HINTS[k])); })));
const NAVICON = { pads:'pad', add:'plus', look:'palette', mine:'grid', set:'cog', gallery:'photo', community:'people', library:'shelf', profile:'person', wstudio:'window', fstudio:'folder', istudio:'star', wall:'brush', fxs:'heart', clocks:'clock', hotkeys:'keys', setups:'gallery', backup:'save', papers:'photo', packs:'box', dock:'dock', screens:'screens', layouts:'launcher' };
function page(t) { for (const n of document.querySelectorAll('[data-t]')) n.tagName === 'SECTION' ? n.hidden = n.dataset.t !== t : n.classList.toggle('on', n.dataset.t === t); document.getElementById('pages').scrollTop = 0; window.studioPage?.(t); }
const NAVHUE = { pads:12, add:255, mine:205, clocks:38, dock:190, screens:222, layouts:285, look:325, gallery:268, fxs:348, papers:160, packs:28, wstudio:215, fstudio:42, istudio:300, wall:14, community:172, library:240, profile:200, hotkeys:275, backup:148, set:230 };
for (const b of document.querySelectorAll('#nav [data-t]')) { const h = NAVHUE[b.dataset.t] ?? 250; b.style.setProperty('--h', h); document.querySelector(`section[data-t=${b.dataset.t}]`)?.style.setProperty('--h', h); b.prepend(icon(NAVICON[b.dataset.t])); b.onclick = () => page(b.dataset.t); }
page('add'); document.querySelectorAll('input[type=range]').forEach(slider);
const openRows = new Set();
for (const c of ['#7c6cff','#a855f7','#d946ef','#ec4899','#ff5c8a','#ef4444','#b91c1c','#f97316','#ff9f43','#f5c518','#a3e635','#22c55e','#22c58b','#14b8a6','#06b6d4','#2eb8ff','#3b82f6','#1d4ed8','#6366f1','#fda4af','#c4b5fd','#94a3b8','#475569'])
  $('wheelBtn').before(el('button', { style:'background:' + c, title:c, onclick:() => api.settings({ theme:{ accent:c } }) }));
// color wheel (hue = angle, strength = distance from centre, plus brightness)
let target = null, hsv = [0, 0, 1];
const toHex = ([h, s, v]) => '#' + [5, 3, 1].map(n => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, '0'); }).join('');
function toHsv(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b);
  const h = !d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, v ? d / v : 0, v];
}
function paint() {
  const [h, s, v] = hsv, a = h * Math.PI / 180, hex = toHex(hsv);
  $('knob').style.left = 110 + Math.cos(a) * s * 108 + 'px'; $('knob').style.top = 110 + Math.sin(a) * s * 108 + 'px';
  $('knob').style.background = $('preview').style.background = hex;
  $('shade').style.opacity = 1 - v; $('wheelBright').value = v;
  if (document.activeElement !== $('hex')) $('hex').value = hex;
}
const apply = () => { paint(); const c = toHex(hsv); target ? api.update(target, { color:c }) : api.settings({ theme:{ accent:c } }); };
function openPicker(id) {
  const w = latest.widgets.find(x => x.id === id); target = w ? w.id : null;
  $('pickTitle').textContent = w ? `Color for ${w.data.title || NAMES[w.type]}` : 'Color for all widgets';
  $('useAll').hidden = !w; hsv = toHsv(w?.color || latest.theme.accent); $('picker').hidden = false; paint();
}
$('wheelBtn').onclick = () => openPicker(null);
$('wheel').onpointerdown = e => {
  const move = m => {
    const r = $('wheel').getBoundingClientRect(), x = m.clientX - r.left - 110, y = m.clientY - r.top - 110;
    hsv = [(Math.atan2(y, x) * 180 / Math.PI + 360) % 360, Math.min(1, Math.hypot(x, y) / 108), hsv[2]]; apply();
  };
  $('wheel').setPointerCapture(e.pointerId); $('wheel').onpointermove = move; $('wheel').onpointerup = () => $('wheel').onpointermove = null; move(e);
};
$('wheelBright').oninput = () => { hsv[2] = +$('wheelBright').value; apply(); };
$('hex').oninput = () => { const v = $('hex').value.trim().replace(/^#?/, '#'); if (/^#[0-9a-f]{6}$/i.test(v)) { hsv = toHsv(v); apply(); } };
$('done').onclick = () => $('picker').hidden = true;
$('useAll').onclick = () => { api.update(target, { color:'' }); $('picker').hidden = true; };
$('picker').onpointerdown = e => { if (e.target === $('picker')) $('picker').hidden = true; };
$('closeAction').onchange = e => api.settings({ closeAction:e.target.value });
$('quit').onclick = api.quit;
for (const [k, name] of [['', 'Classic'], ['emerald', 'Emerald Mist'], ['sakura', 'Sakura Night']]) $('themes').append(el('button', { 'data-p':k, onclick:() => api.preset(k) }, name));
$('arrange').onclick = () => api.arrange(); $('unarrange').onclick = () => api.unarrange();
$('wallpaper').onclick = async () => $('themeNote').textContent = await api.desktopWallpaper();
for (const [k, name] of Object.entries(STYLES)) { const b = el('button', { 'data-s':k, onclick:() => api.settings({ theme:{ style:k } }) }, name); b.style.backgroundImage = k === 'solid' ? 'linear-gradient(#26263c,#1b1b2e)' : `url(themes/s/${k}.jpg)`; $('styles').append(b); }
for (const [k, name] of Object.entries(SHAPES)) $('shapes').append(el('button', { 'data-f':k, title:k === 'circle' ? 'Clock, countdown and photo only' : name, onclick:() => api.settings({ theme:{ shape:k } }) }, el('i'), name));
$('bgpick').onclick = async () => { const [p] = await api.pick('image'); if (p) api.settings({ theme:{ bg:p } }); };
$('bgclear').onclick = () => api.settings({ theme:{ bg:'' } });
$('anim').onchange = e => api.settings({ theme:{ anim:e.target.checked } });
for (const k of ['opacity','radius','bright','sat']) $(k).oninput = e => api.settings({ theme:{ [k]:+e.target.value } });
for (const [k, n] of Object.entries(FONTS)) { const b = el('button', { 'data-font':k, onclick:() => api.settings({ theme:{ font:k } }) }, el('b', {}, 'Aa 12:45'), el('span', {}, n)); if (k) b.firstChild.style.fontFamily = `"${k}",sans-serif`; $('fonts').append(b); }
$('restWhen').onchange = e => api.desk('restSet', { when:e.target.value }); $('restBack').onchange = e => api.desk('restSet', { back:e.target.checked }); $('snap').onchange = e => api.desk('snap', e.target.checked);
$('two').onchange = e => api.settings({ theme:{ accent2:e.target.checked ? '#ff2b3a' : '' } }); $('accent2').oninput = e => api.settings({ theme:{ accent2:e.target.value } });
$('anim2').onchange = e => api.settings({ theme:{ anim:e.target.checked } });
for (const k of ['locked','onTop','startup']) $(k).onchange = e => api.settings({ [k]: e.target.checked });
function styleSelect(w) {
  const sel = el('select', { title:'Style for this widget', onchange:() => api.update(w.id, { style:sel.value }) },
    el('option', { value:'' }, 'Style: same as all'), ...Object.entries(STYLES).map(([k, n]) => el('option', { value:k }, n)));
  sel.value = w.style || ''; return sel;
}
function shapeSelect(w) {
  const sel = el('select', { title:'Shape for this widget', onchange:() => api.update(w.id, { shape:sel.value }) },
    el('option', { value:'' }, 'Shape: same as all'), ...Object.entries(SHAPES).filter(([k]) => k !== 'circle' || ROUND_OK.includes(w.type)).map(([k, n]) => el('option', { value:k }, n)));
  sel.value = w.shape || ''; return sel;
}
function draw(s) {
  latest = s;
  const p = s.theme.preset || '';
  for (const b of $('themes').children) b.classList.toggle('on', b.dataset.p === p);
  p ? document.body.dataset.preset = p : delete document.body.dataset.preset;
  $('wallpaper').hidden = !p && s.theme.style === 'solid'; $('unarrange').hidden = !s.beforeArrange;
  $('closeAction').value = s.closeAction || 'ask';
  document.body.style.setProperty('--accent', s.theme.accent);
  for (const b of $('styles').children) b.classList.toggle('on', b.dataset.s === s.theme.style);
  for (const b of $('shapes').children) b.classList.toggle('on', b.dataset.f === (s.theme.shape || 'rounded'));
  $('anim').checked = s.theme.anim !== false;
  for (const k of ['opacity','radius']) $(k).value = s.theme[k]; for (const k of ['bright','sat']) $(k).value = s.theme[k] ?? 1; for (const b of $('fonts').children) b.classList.toggle('on', b.dataset.font === (s.theme.font || '')); $('restWhen').value = s.rest?.when || 'games'; $('restBack').checked = s.rest?.back !== false; $('snap').checked = s.snap !== false; $('anim2').checked = s.theme.anim !== false; lookTokens(s.theme); document.body.dataset.style = s.theme.preset ? '' : s.theme.style; $('two').checked = !!s.theme.accent2; $('accent2').hidden = !s.theme.accent2; if (s.theme.accent2) $('accent2').value = s.theme.accent2;
  $('locked').checked = s.locked; $('onTop').checked = s.onTop;
  drawTools(s); $('list').replaceChildren(...s.widgets.map(w => {
    const badge = logo(w.type); badge.style.setProperty('--c', w.color || s.theme.accent); badge.style.setProperty('--h', TONES[w.type] ?? 250);
    const row = el('details', { class:'wid', open:openRows.has(w.id), ontoggle:() => row.open ? openRows.add(w.id) : openRows.delete(w.id) },
      el('summary', {}, badge, el('span', { class:'wname' }, w.data.title || NAMES[w.type], el('small', {}, w.data.title ? NAMES[w.type] : HINTS[w.type])), el('em', {}, 'Customize'), w.type === 'dock' ? null : el('button', { title:'Bring it to the front and flash it', onclick:e => { e.preventDefault(); api.widgetDo(w.id, 'find'); } }, 'Show me'), el('button', { onclick:e => { e.preventDefault(); api.remove(w.id); } }, 'Remove')),
      el('div', { class:'drawer' }, styleSelect(w), shapeSelect(w), el('button', { onclick:() => openPicker(w.id) }, 'Color'),
        el('button', { title:'Background picture for this widget', onclick:async () => { if (w.bg) return api.update(w.id, { bg:'' }); const [p] = await api.pick('image'); if (p) api.update(w.id, { bg:p }); } }, w.bg ? 'Clear picture' : 'Picture')));
    return row; }));
  if (!s.widgets.length) $('list').append(el('p', {}, 'No widgets yet.'));
}
function drawTools(s) { let t = document.getElementById('wtools'); if (!t) { t = el('div', { id:'wtools', class:'stud' }); $('list').before(t); } t.replaceChildren(...[el('button', { class:'main', disabled:!s.widgets.length, onclick:() => api.widgetDo('', 'front') }, 'Bring all widgets to the front'), el('button', { disabled:!s.widgets.length, onclick:() => api.widgetDo('', 'tidy') }, 'Line them up'), s.removed?.length ? el('button', { onclick:() => api.widgetDo('', 'undo') }, `Undo remove (${NAMES[s.removed.at(-1).type]})`) : null, el('button', { class:'del', disabled:!s.widgets.length, onclick:e => { const b = e.currentTarget; if (b.dataset.sure) return api.widgetDo('', 'clear'); b.dataset.sure = 1; b.textContent = 'Click again to remove all'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Remove all'; }, 4000); } }, 'Remove all')].filter(Boolean)); }
const askedFor = async () => { const id = await api.pickTarget(); if (id) openPicker(id); };
api.get().then(s => { draw(s); askedFor(); }); api.onState(s => { draw(s); window.studioState?.(s); }); api.onPickColor(() => latest && askedFor()); api.startup().then(v => $('startup').checked = v);
