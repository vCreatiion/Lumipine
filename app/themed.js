// Emerald Mist and Sakura Night: the themed versions of widgets and the extra widgets in that layout.
const PRESETS = { emerald:{ name:'Emerald Mist', accent:'#1ff0c6', wall:'themes/emerald.jpg' }, sakura:{ name:'Sakura Night', accent:'#ff8fd4', wall:'themes/sakura.jpg' } };
// design size of each widget, taken from the layout drawing
const REF = { clock:[390,320], weather:[432,232], system:[322,230], calendar:[404,300], search:[690,110], quick:[420,285], battery:[415,200], favorites:[692,196], gallery:[440,195] };
const EXTRA = ['weather','calendar','search','quick','battery','favorites','gallery'];
const preset = () => state.theme.preset in PRESETS ? state.theme.preset : '';
const wallFor = () => PRESETS[preset() || 'emerald'].wall;

const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...kids) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...kids); return n; };

// a fixed-size drawing that is scaled to whatever size the window is
function stage(type, cls) {
  const [w, h] = REF[type], s = el('div', { class:'stage ' + (cls || type) });
  s.style.width = w + 'px'; s.style.height = h + 'px';
  const fit = () => s.style.zoom = Math.max(0.3, Math.min(innerWidth / w, innerHeight / h));
  addEventListener('resize', fit); fit(); body.append(s); return s;
}
// light ribbons, and for Sakura blossoms, laid over the card's edges
function decorate() {
  const card = $('#card'); card.querySelector('.decor')?.remove();
  const p = preset(); if (!p || ['lofi','rune','wiki','clock','discord','web'].includes(me.type)) return;
  const w = card.clientWidth, h = card.clientHeight; if (!w || !h) return;
  const c = el('canvas', { class:'decor', width:w * 2, height:h * 2 }), g = c.getContext('2d'); g.scale(2, 2);
  const rgb = p === 'sakura' ? '255,150,215' : '40,240,200';
  g.globalCompositeOperation = 'lighter';
  for (const [a, lw, off] of [[0.5, 1.4, 0], [0.22, 5, 5], [0.12, 11, 9]]) {
    g.strokeStyle = `rgba(${rgb},${a})`; g.lineWidth = lw; g.beginPath(); g.moveTo(-10, h * 0.72 + off);
    g.bezierCurveTo(w * 0.22, h * 1.06 + off, w * 0.55, h * 0.86 - off, w * 0.74, h * 0.94); g.bezierCurveTo(w * 0.9, h * 1.0, w * 0.96, h * 0.72 - off, w + 10, h * 0.62); g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
  if (p === 'sakura') {
    let seed = me.type.length * 97 + 5; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const flower = (x, y, s, a) => { g.save(); g.translate(x, y); g.rotate(a);
      for (let i = 0; i < 5; i++) { g.rotate(Math.PI * 0.4); g.fillStyle = i % 2 ? '#ffc4e6' : '#ff9fd6'; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-s, -s * 0.5, -s * 0.6, -s * 1.35, -s * 0.14, -s * 1.1); g.lineTo(0, -s * 0.9); g.lineTo(s * 0.14, -s * 1.1); g.bezierCurveTo(s * 0.6, -s * 1.35, s, -s * 0.5, 0, 0); g.fill(); }
      g.fillStyle = '#d9508f'; g.beginPath(); g.arc(0, 0, s * 0.2, 0, 7); g.fill(); g.restore(); };
    const size = Math.max(4, Math.min(8.500, h / 32));
    for (const [cx, cy, n] of [[w - 8, h - 5, me.type === 'quick' || me.type === 'calendar' ? 2 : 6], [6, h - 5, me.type === 'weather' ? 5 : 2]])
      for (let i = 0; i < n; i++) flower(cx + (cx < w / 2 ? 1 : -1) * r() * size * 6, cy - r() * size * 2, size * (0.55 + r() * 0.6), r() * 7);
    for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(255,180,225,${0.35 + r() * 0.4})`; g.beginPath(); g.ellipse(r() * w, h * (0.75 + r() * 0.24), size * 0.45, size * 0.25, r() * 3, 0, 7); g.fill(); }
  }
  card.append(c);
}

function themedClock() {
  const root = stage('clock'), art = svg('svg', { viewBox:'0 0 390 320', class:'dial-art' });
  art.append(svg('circle', { cx:195, cy:160, r:136, class:'face' }), svg('circle', { cx:195, cy:160, r:134, class:'rim' }), svg('circle', { cx:195, cy:160, r:124, class:'rim thin' }));
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, long = i % 3 === 0 ? 14 : 8; art.append(svg('line', { x1:195 + Math.sin(a) * 116, y1:160 - Math.cos(a) * 116, x2:195 + Math.sin(a) * (116 - long), y2:160 - Math.cos(a) * (116 - long), class:'mark' })); }
  const orbit = svg('g', { class:'orbit' },
    svg('ellipse', { cx:195, cy:160, rx:168, ry:122, transform:'rotate(-24 195 160)', class:'ring' }), svg('ellipse', { cx:195, cy:160, rx:152, ry:136, transform:'rotate(34 195 160)', class:'ring soft' }));
  art.append(orbit);
  if (preset() === 'sakura') for (const [x, y, s] of [[62,62,19],[96,36,13],[46,100,12],[78,92,8],[330,252,14],[312,278,9],[124,26,7],[340,226,7]]) {
    const f = svg('g', { transform:`translate(${x} ${y})`, class:'bloom' }); for (let i = 0; i < 5; i++) f.append(svg('ellipse', { cx:0, cy:-s * 0.62, rx:s * 0.48, ry:s * 0.68, transform:`rotate(${i * 72})` }));
    f.append(svg('circle', { r:s * 0.22, class:'heart' })); art.append(f);
  } else for (const [x, y, rad] of [[338,56,9],[38,206,15],[318,282,10],[120,28,4]]) art.append(svg('circle', { cx:x, cy:y, r:rad, class:'bubble' }));
  const time = el('div', { class:'ctime' }), ap = el('div', { class:'cap' }), date = el('div', { class:'cdate' });
  root.append(art, el('div', { class:'readout' }, time, ap, el('hr'), date));
  every(1000, () => {
    const t = timeIn(data().zone), h24 = data().h24 ?? SYS24;
    time.textContent = `${h24 ? two(t.h) : t.h % 12 || 12}:${two(t.m)}`; ap.textContent = data().zone ? data().label || zoneCity(data().zone) : h24 ? '' : t.h < 12 ? 'AM' : 'PM';
    date.textContent = t.short;
  });
}

function themedSystem() {
  const root = stage('system');
  const gauge = label => {
    const arc = svg('circle', { cx:60, cy:60, r:50, class:'arc', pathLength:100 }), num = el('b');
    const g = el('div', { class:'dialg' }, svg('svg', { viewBox:'0 0 120 120' }, svg('circle', { cx:60, cy:60, r:50, class:'track-ring' }), arc), el('div', {}, num, el('span', {}, label)));
    return [g, v => { num.replaceChildren(String(v), el('small', {}, '%')); arc.style.strokeDasharray = `${v} 100`; }];
  };
  const [a, cpu] = gauge('CPU'), [b, ram] = gauge('RAM'), wave = el('canvas', { width:580, height:110, class:'wave' }), history = Array(48).fill(0);
  root.append(el('div', { class:'dials' }, a, b), wave);
  every(2000, async () => {
    const s = await api.stats(); cpu(s.cpu); ram(Math.round(100 * s.used / s.total));
    history.push(s.cpu); history.shift();
    const c = wave.getContext('2d'), color = PRESETS[preset() || 'emerald'].accent; c.clearRect(0, 0, 580, 110);
    for (const [amp, alpha, shift] of [[1, 0.95, 0], [0.6, 0.45, 9], [0.35, 0.25, 21]]) {
      c.strokeStyle = color; c.globalAlpha = alpha; c.lineWidth = 2.5; c.beginPath();
      history.forEach((v, i) => { const x = i * 580 / 47, y = 82 - (v / 100) * 62 * amp - Math.sin((i + shift) * 0.8) * 9 * amp; i ? c.quadraticCurveTo(x - 6, y, x, y) : c.moveTo(x, y); }); c.stroke();
    }
    c.globalAlpha = 0.28; if (preset() !== 'sakura') history.forEach((v, i) => { c.fillStyle = color; for (let k = 0; k < 3; k++) c.fillRect(i * 12.3 + k * 4, 110 - 8 - (v % 17) - ((i * 7 + k * 13) % 19), 1.5, 40); }); c.globalAlpha = 1;
  });
}

const PIN = 'M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.500a2.500 2.500 0 1 1 0-5 2.500 2.500 0 0 1 0 5z';
function sky(code, day) {   // [words, picture]
  const words = code === 0 ? (day ? 'Sunny' : 'Clear') : code <= 1 ? 'Mostly Clear' : code === 2 ? 'Partly Cloudy' : code === 3 ? 'Cloudy' : code <= 48 ? 'Foggy' : code <= 67 || (code >= 80 && code <= 82) ? 'Rain' : code <= 77 || code === 85 || code === 86 ? 'Snow' : 'Thunderstorms';
  const kind = words === 'Rain' || words === 'Thunderstorms' ? 'rain' : words === 'Snow' ? 'snow' : words === 'Cloudy' || words === 'Foggy' ? 'cloud' : words === 'Partly Cloudy' ? 'part' : '';
  return [words, kind];
}
function weatherView() {
  const root = stage('weather'), d = data();
  const orb = el('div', { class:'orb' }), cloud = el('div', { class:'clouds' }, el('i'), el('i'), el('i'), el('i')), fall = el('div', { class:'fall' }, ...Array.from({ length:9 }, (_, i) => { const n = el('i'); n.style.left = 24 + i * 17 + 'px'; n.style.animationDelay = -i * 0.23 + 's'; return n; }));
  const temp = el('div', { class:'temp' }, '—'), words = el('div', { class:'words' }, d.city ? 'Loading…' : 'Where are you?');
  const place = el('button', { class:'place', title:'Change city', onclick:() => { form.hidden = false; input.focus(); } }, svg('svg', { viewBox:'0 0 24 24' }, svg('path', { d:PIN })), el('span', {}, d.city || 'Set city'));
  const input = el('input', { class:'field', placeholder:'City, then Enter', value:d.city || '' }), unit = el('select', {}, el('option', { value:'F' }, '°F'), el('option', { value:'C' }, '°C'));
  unit.value = d.unit || 'F';
  const form = el('div', { class:'cityform', hidden:!!d.city }, input, unit);
  const save = () => { d.city = input.value.trim(); d.unit = unit.value; commit(); form.hidden = !!d.city; load(); };
  input.onkeydown = e => e.key === 'Enter' && save(); unit.onchange = save;
  async function load() {
    if (!d.city) return;
    const r = await api.weather(d.city, d.unit || 'F');
    if (r.error) { words.textContent = r.error; return; }
    const [text, kind] = sky(r.code, r.day);
    temp.replaceChildren(Math.round(r.temp) + '°', el('small', {}, d.unit || 'F')); words.textContent = text; place.lastChild.textContent = r.place;
    root.dataset.sky = kind; orb.classList.toggle('sun', !!r.day);
  }
  root.append(orb, cloud, fall, el('div', { class:'wtext' }, temp, words, place), form);
  every(15 * 60000, load);
}

function calendarView() {
  const root = stage('calendar'); let month = new Date(), stamp = '';
  const head = el('button', { class:'mname', title:'Back to today', onclick:() => { month = new Date(); draw(); } });
  const turn = by => { month = new Date(month.getFullYear(), month.getMonth() + by, 1); draw(); };
  const arrow = (t, by, label) => el('button', { class:'arrow', title:label, onclick:() => turn(by) }, t);
  const grid = el('div', { class:'days' });
  root.append(el('div', { class:'mhead' }, arrow('‹', -1, 'Previous month'), head, arrow('›', 1, 'Next month')), grid);
  function draw() {
    const y = month.getFullYear(), m = month.getMonth(), first = new Date(y, m, 1).getDay(), rows = Math.ceil((first + new Date(y, m + 1, 0).getDate()) / 7), today = new Date().toDateString();
    head.textContent = month.toLocaleDateString('en-US', { month:'long', year:'numeric' });
    grid.classList.toggle('six', rows > 5);
    grid.replaceChildren(...['Su','Mo','Tu','We','Th','Fr','Sa'].map(x => el('b', {}, x)), ...Array.from({ length:rows * 7 }, (_, i) => {
      const day = new Date(y, m, i - first + 1);
      return el('span', { class:(day.getMonth() !== m ? 'other ' : '') + (day.toDateString() === today ? 'today' : '') }, String(day.getDate()));
    }));
  }
  draw(); stamp = new Date().toDateString();
  every(60000, () => { if (stamp !== new Date().toDateString()) { stamp = new Date().toDateString(); month = new Date(); draw(); } });
}

function searchView() {
  const root = stage('search'), d = data();
  const input = el('input', { placeholder:'Search...', spellcheck:false });
  const go = () => { const q = input.value.trim(); if (!q) return input.focus(); api.open(toUrl(q, d.engine)); input.value = ''; };
  input.onkeydown = e => e.key === 'Enter' && go();
  const mag = el('button', { class:'round', title:'Search in your browser', onclick:go }, svg('svg', { viewBox:'0 0 24 24' }, svg('circle', { cx:10, cy:10, r:6.500 }), svg('path', { d:'M15 15l6 6' })));
  const mic = el('button', { class:'round mic', title:'Speak your search (Windows voice typing)', onclick:() => { input.focus(); api.voiceType(); } },
    svg('svg', { viewBox:'0 0 24 24' }, svg('rect', { x:9, y:3, width:6, height:11, rx:3 }), svg('path', { d:'M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21' })));
  root.append(mag, input, mic);
}

const QUICK = { wifi:['Wi-Fi','<path d="M3 9a13 13 0 0 1 18 0M6.500 12.800a8 8 0 0 1 11 0M10 16.500a3 3 0 0 1 4 0"/><circle cx="12" cy="20" r="1"/>'], bluetooth:['Bluetooth','<path d="m7 7 10 10-5 4V3l5 4L7 17"/>'],
  airplane:['Airplane','<path fill="currentColor" d="M22 12c0-1-1-1.500-2-1.500h-5L10 3H8l2.500 7.500H6L4 8H2.500L4 12l-1.500 4H4l2-2.500h4.500L8 21h2l5-7.500h5c1 0 2-.5 2-1.500z"/>'],
  settings:['Settings','<circle cx="12" cy="12" r="3.200"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100"/><circle cx="12" cy="12" r="6.500"/>'],
  dark:['Dark Mode','<path fill="currentColor" d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"/>'], lock:['Lock','<rect x="5" y="10" width="14" height="11" rx="2" fill="currentColor"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'],
  power:['Power','<path d="M12 3v9M7 6a8 8 0 1 0 10 0"/>'], apps:['Apps','<rect x="4" y="4" width="6" height="6" rx="1.500"/><rect x="14" y="4" width="6" height="6" rx="1.500"/><rect x="4" y="14" width="6" height="6" rx="1.500"/><rect x="14" y="14" width="6" height="6" rx="1.500"/>'] };
function quickView() {
  const root = stage('quick'), names = preset() === 'sakura' ? ['wifi','bluetooth','airplane','dark','lock','power'] : Object.keys(QUICK);
  const glyph = markup => { const s = el('span'); s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round">${markup}</svg>`; return s; };   // constant artwork above
  const tips = { wifi:'Open Wi-Fi settings', bluetooth:'Open Bluetooth settings', airplane:'Open Airplane mode settings', settings:'Open Windows settings', dark:'Open Windows color settings', lock:'Lock this PC', power:'Sleep, restart or shut down', apps:'All apps' };
  root.classList.toggle('three', names.length === 6);
  root.append(el('div', { class:'qhead' }, el('b', {}, 'Quick Actions'), el('button', { title:'Lumipine settings', onclick:api.panel }, glyph(QUICK.settings[1]))),
    el('div', { class:'qgrid' }, ...names.map(n => el('button', { title:tips[n], onclick:() => api.quick(n) }, el('i', {}, glyph(QUICK[n][1])), QUICK[n][0]))));
}

function batteryView() {
  const root = stage('battery'), level = el('div', { class:'level' }), pct = el('b'), sub = el('span');
  root.append(el('div', { class:'cell' }, el('div', { class:'cap-top' }), el('div', { class:'glass' }, level)), el('div', { class:'btext' }, pct, sub));
  navigator.getBattery().then(b => {
    const show = () => {
      const none = b.charging && b.level === 1 && b.dischargingTime === Infinity && b.chargingTime === 0, v = Math.round(b.level * 100), secs = b.charging ? b.chargingTime : b.dischargingTime;
      level.style.height = v + '%'; pct.textContent = v + '%';
      const span = Number.isFinite(secs) && secs > 0 ? `${Math.floor(secs / 3600)}h ${Math.round(secs % 3600 / 60)}m` : '';
      sub.textContent = none ? 'Plugged in' : b.charging ? (span ? span + ' to full' : 'Charging') : span || 'On battery';
    };
    for (const n of ['levelchange','chargingchange','chargingtimechange','dischargingtimechange']) b['on' + n] = show;
    show();
  }).catch(() => { pct.textContent = '—'; sub.textContent = 'Battery not available'; });
}

function favoritesView() {
  const root = stage('favorites'), d = data(), row = el('div', { class:'favrow' }), note = el('span', { class:'favnote' });
  const change = () => { commit(); draw(); };
  const nameOf = p => /^https?:/i.test(p) ? new URL(p).hostname.replace(/^www\./, '') : p.split(/[\\/]/).filter(Boolean).pop().replace(/\.(lnk|exe|url)$/i, '');
  const add = list => { for (const p of list.filter(Boolean)) if (d.items.length < 5) d.items.push({ path:p, name:nameOf(p) }); change(); };
  d.items ||= [];
  function draw() {
    row.replaceChildren(...d.items.map((it, i) => {
      const glyph = el('i', {}, it.name[0].toUpperCase());
      const b = el('button', { title:it.name + '  (right-click to remove)', onclick:async () => { note.textContent = await api.open(it.path) ? "Couldn't open " + it.name : ''; },
        oncontextmenu:e => { e.preventDefault(); d.items.splice(i, 1); change(); } }, glyph);
      api.icon(it.path).then(u => u && glyph.replaceChildren(el('img', { src:u, draggable:false })));
      return b;
    }), ...(d.items.length < 5 ? [el('button', { class:'plus', title:'Add an app, game or file', onclick:async () => add(await api.pick('file')) }, el('i', {}, '+'))] : []));
  }
  document.ondragover = e => e.preventDefault();
  document.ondrop = e => { e.preventDefault(); add([...e.dataTransfer.files].map(api.pathFor)); };
  root.append(el('div', { class:'fhead' }, icon('star'), 'Favorites', note), row); draw();
}

function galleryView() {
  const root = stage('gallery'), d = data(), pic = el('div', { class:'slide' }), dots = el('div', { class:'dots' });
  let at = 0;
  async function show(i) {
    const list = d.pictures?.length ? d.pictures : null, n = list ? list.length : 3;
    at = (i + n) % n;
    pic.style.backgroundImage = `url("${list ? await api.fileUrl(list[at]) : wallFor()}")`;
    // until you add your own pictures: three views of the theme's scene
    pic.style.backgroundSize = list ? 'cover' : '170%'; pic.style.backgroundPosition = list ? 'center' : (preset() === 'sakura' ? ['76% 60%','100% 20%','52% 52%'] : ['50% 62%','84% 66%','8% 40%'])[at];
    dots.replaceChildren(...Array.from({ length:Math.min(n, 8) }, (_, k) => el('button', { class:k === at % 8 ? 'on' : '', title:'Picture ' + (k + 1), onclick:() => show(k) })));
  }
  root.append(pic, dots, el('button', { class:'addpic', title:'Choose your own pictures', onclick:async () => { const p = await api.pick('images'); if (p.length) { d.pictures = p; commit(); show(0); } } }, '+'));
  show(0); every(8000, () => show(at + 1));
}
