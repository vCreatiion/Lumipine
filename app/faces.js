// Clock faces. The same drawing runs in the widget and in the control panel's previews.
const FACES = { classic:['Classic',[320,170]], arc:['Halo',[420,400]], stack:['Big stack',[260,320]], analog:['Analog',[300,300]], rings:['Rings',[300,300]], flip:['Flip',[380,190]], neon:['Neon sign',[420,170]], words:['In words',[400,210]], dots:['Dot matrix',[420,170]], orbit:['Orbit',[320,320]], world:['World clocks',[400,300]], glass:['Glass ring',[390,320]] };
const FACE_BARE = ['arc','stack','neon','words','orbit','rings','analog'];   // these also look good with no card behind them
const clockParts = {}, SYS24 = !new Intl.DateTimeFormat([], { hour:'numeric' }).resolvedOptions().hour12;
function timeIn(zone) {   // the time in any time zone, or on this PC when no zone is given
  const key = zone || 'local', now = new Date(); let f = clockParts[key];
  if (!f) { try { f = new Intl.DateTimeFormat('en-US', { ...(zone ? { timeZone:zone } : {}), hourCycle:'h23', year:'numeric', month:'numeric', day:'numeric', hour:'numeric', minute:'numeric', second:'numeric' }); } catch { f = new Intl.DateTimeFormat('en-US', { hourCycle:'h23', year:'numeric', month:'numeric', day:'numeric', hour:'numeric', minute:'numeric', second:'numeric' }); } clockParts[key] = f; }
  const p = Object.fromEntries(f.formatToParts(now).map(x => [x.type, +x.value])), d = new Date(p.year, p.month - 1, p.day);
  return { h:p.hour, m:p.minute, s:p.second, ms:now.getMilliseconds(), date:d, weekday:d.toLocaleDateString([], { weekday:'long' }), long:d.toLocaleDateString([], { weekday:'long', month:'long', day:'numeric' }), short:d.toLocaleDateString([], { weekday:'short', month:'short', day:'numeric' }) };
}
const zoneCity = z => z ? z.split('/').pop().replace(/_/g, ' ') : 'Here';
const two = n => String(n).padStart(2, '0');
function gapFrom(zone) { const a = timeIn(), b = timeIn(zone), mins = Math.round(((b.date - a.date) / 6e4 + (b.h * 60 + b.m) - (a.h * 60 + a.m)) / 15) * 15; if (!mins) return 'Same time'; const h = Math.abs(mins) / 60; return `${Number.isInteger(h) ? h : h.toFixed(2).replace(/0$/, '')} hour${h === 1 ? '' : 's'} ${mins > 0 ? 'ahead' : 'behind'}`; }
const DOTS = { 0:'0E11131519110E', 1:'040C040404040E', 2:'0E11010204081F', 3:'1F02040201110E', 4:'02060A121F0202', 5:'1F101E0101110E', 6:'0608101E11110E', 7:'1F010204080808', 8:'0E11110E11110E', 9:'0E11110F01020C', ':':'00040400040400' };
const ONES = ['twelve','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','quarter','sixteen','seventeen','eighteen','nineteen','twenty'];
function sayTime(h, m) { const w = n => n <= 20 ? ONES[n] : 'twenty-' + ONES[n - 20], hour = x => ONES[x % 12]; return !m ? `${hour(h)} o’clock` : m === 30 ? `half past ${hour(h)}` : m < 30 ? `${w(m)} past ${hour(h)}` : `${w(60 - m)} to ${hour(h + 1)}`; }
// o: { face, zone, h24, seconds, label, zones }. Returns tick(), to be called often enough for the face.
function drawFace(root, o) {
  o = { ...o, h24:o.h24 ?? SYS24 };
  const face = FACES[o.face] ? o.face : 'classic', [W, H] = FACES[face][1], NS = 'http://www.w3.org/2000/svg';
  const g = (tag, at = {}, ...kids) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) n.setAttribute(k, v); n.append(...kids); return n; };
  root.className = 'face face-' + face; root.style.width = W + 'px'; root.style.height = H + 'px'; root.replaceChildren();
  const hour = t => o.h24 ? two(t.h) : String(t.h % 12 || 12), half = t => o.h24 ? '' : t.h < 12 ? 'AM' : 'PM', T = () => timeIn(o.zone), at = (a, r, c = W / 2) => [c + Math.sin(a) * r, c - Math.cos(a) * r];
  const place = el('div', { class:'fzone' }, o.label || (o.zone ? zoneCity(o.zone) : '')); if (!place.textContent) place.hidden = true;
  if (face === 'classic') { const time = el('div', { class:'ft' }), date = el('div', { class:'fd' }), bar = el('i'); root.append(place, time, date, el('div', { class:'fbar' }, bar)); return () => { const t = T(); time.replaceChildren(`${hour(t)}:${two(t.m)}${o.seconds ? ':' + two(t.s) : ''}`, el('small', {}, half(t))); date.textContent = t.long; bar.style.width = (t.h * 60 + t.m) / 14.4 + '%'; }; }
  if (face === 'arc') {
    const s = g('svg', { viewBox:'0 0 420 400' }), ticks = [], A0 = -1.94, A1 = 1.80, pt = (a, r) => [210 + Math.sin(a) * r, 212 - Math.cos(a) * r], p0 = pt(A0, 176), p1 = pt(A1, 176);
    s.append(g('defs', {}, g('filter', { id:'haloblur', x:'-20%', y:'-20%', width:'140%', height:'140%' }, g('feGaussianBlur', { stdDeviation:9 })), g('clipPath', { id:'haloin' }, g('circle', { cx:210, cy:212, r:175 }))));
    const arc = `M${p0}A176 176 0 1 1 ${p1}`; s.append(g('g', { 'clip-path':'url(#haloin)' }, g('path', { d:arc, fill:'none', stroke:'#fff', 'stroke-width':30, 'stroke-opacity':.5, filter:'url(#haloblur)' })), g('path', { d:arc, class:'arcline' }));
    for (let i = 0; i < 60; i++) { const a = A0 + .06 + (A1 - A0 - .12) * i / 59, [x1, y1] = pt(a, 186), [x2, y2] = pt(a, 204); const n = g('line', { x1, y1, x2, y2, class:'arctick' }); ticks.push(n); s.append(n); }
    const hh = el('b'), mm = el('b'), day = el('div', { class:'arcday' }); root.append(s, el('div', { class:'arctime' }, hh, mm), day, place);
    return () => { const t = T(); hh.textContent = two(o.h24 ? t.h : t.h % 12 || 12); mm.textContent = two(t.m); day.textContent = t.weekday; ticks.forEach((n, i) => { const back = (t.s - i + 60) % 60; n.style.opacity = i <= t.s ? Math.max(.35, 1 - back / 40) : .16; }); };
  }
  if (face === 'stack') { const hh = el('b'), mm = el('b'), date = el('div', { class:'fd' }); root.append(hh, mm, date, place); return () => { const t = T(); hh.textContent = two(o.h24 ? t.h : t.h % 12 || 12); mm.textContent = two(t.m); date.textContent = t.short; }; }
  if (face === 'analog') {
    const s = g('svg', { viewBox:'0 0 300 300' }); s.append(g('circle', { cx:150, cy:150, r:140, class:'plate' }), g('circle', { cx:150, cy:150, r:140, class:'rimline' }));
    for (let i = 0; i < 60; i++) { const a = i * Math.PI / 30, big = i % 5 === 0, [x1, y1] = at(a, 130), [x2, y2] = at(a, big ? 116 : 124); s.append(g('line', { x1, y1, x2, y2, class:big ? 'mk big' : 'mk' })); }
    for (let i = 1; i <= 12; i++) { const [x, y] = at(i * Math.PI / 6, 98), n = g('text', { x, y:y + 7, class:'num' }); n.textContent = i; s.append(n); }
    const hand = (len, back, cls) => { const n = g('line', { x1:150, y1:150 + back, x2:150, y2:150 - len, class:'hand ' + cls }); s.append(n); return n; }, h = hand(62, 14, 'hh'), m = hand(96, 16, 'mm'), sec = hand(108, 24, 'ss'); s.append(g('circle', { cx:150, cy:150, r:6, class:'cap' })); root.append(s, place);
    return () => { const t = T(), q = t.s + (o.smooth === false ? 0 : t.ms / 1000); h.setAttribute('transform', `rotate(${(t.h % 12 + t.m / 60) * 30} 150 150)`); m.setAttribute('transform', `rotate(${(t.m + t.s / 60) * 6} 150 150)`); sec.setAttribute('transform', `rotate(${q * 6} 150 150)`); };
  }
  if (face === 'rings') {
    const s = g('svg', { viewBox:'0 0 300 300' }), ring = (r, c) => { const n = g('circle', { cx:150, cy:150, r, pathLength:100, class:'ring ' + c, transform:'rotate(-90 150 150)' }); s.append(g('circle', { cx:150, cy:150, r, class:'ring base' }), n); return v => n.style.strokeDasharray = `${Math.max(.01, v)} 200`; }, a = ring(136, 'r1'), b = ring(116, 'r2'), c = ring(96, 'r3');
    const time = el('b'), date = el('span'); root.append(s, el('div', { class:'mid' }, time, date), place); return () => { const t = T(); a((t.s + t.ms / 1000) / .6); b((t.m + t.s / 60) / .6); c(((o.h24 ? t.h / 24 : (t.h % 12) / 12) + t.m / 60 / (o.h24 ? 24 : 12)) * 100); time.textContent = `${hour(t)}:${two(t.m)}`; date.textContent = t.short; };
  }
  if (face === 'flip') {
    const card = () => { const n = el('div', { class:'fcard' }, el('b')); n.set = v => { const b = n.firstChild; if (b.textContent === v) return; const old = b.textContent; b.textContent = v; if (old) { n.classList.remove('go2'); void n.offsetWidth; n.classList.add('go2'); } }; return n; }, a = card(), b = card(), c = o.seconds ? card() : null, foot = el('div', { class:'fd' });
    root.append(el('div', { class:'fcards' }, a, b, ...(c ? [c] : [])), foot, place); if (c) root.classList.add('three'); return () => { const t = T(); a.set(two(o.h24 ? t.h : t.h % 12 || 12)); b.set(two(t.m)); c?.set(two(t.s)); foot.textContent = `${half(t)}  ${t.long}`.trim(); };
  }
  if (face === 'neon') { const time = el('b'), date = el('span'); root.append(time, date, place); return () => { const t = T(); time.textContent = `${hour(t)}:${two(t.m)}${o.seconds ? ':' + two(t.s) : ''}`; date.textContent = t.weekday; root.classList.toggle('slim', !!o.seconds); }; }
  if (face === 'words') { const a = el('b'), b = el('span'); root.append(el('small', {}, 'It’s'), a, b, place); return () => { const t = T(); a.textContent = sayTime(t.h, t.m); b.textContent = `in the ${t.h < 12 ? 'morning' : t.h < 18 ? 'afternoon' : 'evening'}, ${t.weekday}`; }; }
  if (face === 'dots') {
    const s = g('svg', { viewBox:'0 0 420 120' }), date = el('div', { class:'fd' }), all = []; root.append(s, date, place); let was = '';
    return () => { const t = T(), text = `${two(o.h24 ? t.h : t.h % 12 || 12)}:${two(t.m)}`; date.textContent = t.long; if (text === was) return; was = text; if (!all.length) for (let c = 0; c < 5; c++) for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) { const n = g('circle', { cx:14 + c * 84 + x * 14 - (c === 2 ? 0 : 0), cy:14 + y * 15, r:5.2 }); s.append(n); all.push(n); }
      [...text].forEach((ch, c) => { for (let y = 0; y < 7; y++) { const row = parseInt(DOTS[ch].slice(y * 2, y * 2 + 2), 16); for (let x = 0; x < 5; x++) all[c * 35 + y * 5 + x].setAttribute('class', row >> (4 - x) & 1 ? 'on' : ch === ':' ? 'none' : ''); } }); };
  }
  if (face === 'orbit') {
    const s = g('svg', { viewBox:'0 0 320 320' }), ball = (r, size, c) => { s.append(g('circle', { cx:160, cy:160, r, class:'path' })); const n = g('circle', { r:size, class:'ball ' + c }); return [r, n]; }, set = [ball(88, 11, 'b1'), ball(118, 8, 'b2'), ball(144, 5, 'b3')]; set.forEach(x => s.append(x[1]));
    const time = el('b'), date = el('span'); root.append(s, el('div', { class:'mid' }, time, date), place); return () => { const t = T(), a = [(t.h % 12 + t.m / 60) / 12, (t.m + t.s / 60) / 60, (t.s + t.ms / 1000) / 60]; set.forEach(([r, n], i) => { const [x, y] = at(a[i] * Math.PI * 2, r); n.setAttribute('cx', x); n.setAttribute('cy', y); }); time.textContent = `${hour(t)}:${two(t.m)}`; date.textContent = t.short; };
  }
  if (face === 'world') {
    const rows = ['', ...(o.zones?.length ? o.zones : ['Europe/London','Asia/Tokyo','America/Los_Angeles'])].slice(0, 7).map(z => { const time = el('b'), sub = el('small'), dot = el('i'); const n = el('div', { class:'wrow' }, dot, el('div', {}, el('span', {}, z ? zoneCity(z) : 'Here'), sub), time); root.append(n); return [z, time, sub, dot]; }); root.style.height = Math.max(150, rows.length * 58 + 20) + 'px';
    return () => rows.forEach(([z, time, sub, dot]) => { const t = timeIn(z); time.replaceChildren(`${hour(t)}:${two(t.m)}`, el('em', {}, half(t))); sub.textContent = z ? `${gapFrom(z)}, ${t.weekday.slice(0, 3)}` : t.long; dot.className = t.h >= 6 && t.h < 18 ? 'sun' : 'moon'; });
  }
  return () => {};
}
const faceSpeed = f => ['analog','rings','orbit'].includes(f) ? 50 : 500;
function faceView(d) {
  const root = el('div'), tick = drawFace(root, d), fit = () => { const w = parseFloat(root.style.width), h = parseFloat(root.style.height), pad = document.body.classList.contains('bare') ? 16 : 34; root.style.zoom = Math.max(.25, Math.min((innerWidth - pad) / w, (innerHeight - pad) / h)); };
  document.body.classList.toggle('bare', !!d.bare); body.append(root); fit(); addEventListener('resize', fit); every(document.body.classList.contains('still') ? 1000 : faceSpeed(d.face), () => { if (!document.hidden) tick(); }); tick();
}
