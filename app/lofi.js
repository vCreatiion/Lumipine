// Lofi widget: music made live on this PC (no music app, no internet, no recordings) over an animated scene.
const LOFI = [
  { key:'rain',  name:'Rainy Window', mood:'mellow keys and rain', bpm:72, cut:3200, drums:'laid', amb:'rain',
    chords:[[50,53,57,60,64],[43,53,57,59,64],[48,52,55,59,62],[45,52,55,60,64]] },
  { key:'study', name:'Late Study', mood:'steady beats to focus', bpm:80, cut:3800, drums:'boom', amb:'night',
    chords:[[53,57,60,64,67],[52,55,59,62,66],[50,53,57,60,64],[48,52,55,59,62]] },
  { key:'sunset',name:'Sunset Rooftop', mood:'warm and upbeat', bpm:86, cut:4600, drums:'bounce', amb:'wind',
    chords:[[45,56,61,64,68],[42,54,57,61,64],[47,54,57,62,66],[40,56,59,62,66]] },
  { key:'train', name:'Night Train', mood:'rolling along', bpm:76, cut:3000, drums:'boom', amb:'train',
    chords:[[51,55,58,62,65],[48,55,58,63,67],[53,56,60,63,67],[46,53,56,62,65]] },
  { key:'cafe',  name:'Coffee Shop', mood:'light and jazzy', bpm:90, cut:5000, drums:'bounce', amb:'cafe',
    chords:[[43,54,59,62,66],[40,55,59,62,66],[45,55,60,64,67],[50,54,60,64,69]] },
  { key:'snow',  name:'Snowed In', mood:'slow, no drums, for sleep', bpm:62, cut:2400, drums:null, amb:'fire',
    chords:[[48,55,59,64,67],[45,55,60,64,69],[41,52,57,60,64],[43,52,57,59,62]] }];
const BEATS = { laid:{ kick:[0,10], snare:[4,12], hat:2 }, boom:{ kick:[0,7,8,10], snare:[4,12], hat:2 }, bounce:{ kick:[0,3,8,11], snare:[4,12], hat:1 } };
const hz = m => 440 * 2 ** ((m - 69) / 12);

// Builds one version on an audio context. schedule(t) queues every note up to time t.
function lofiEngine(ctx, v) {
  const gain = (value, to) => { const g = ctx.createGain(); g.gain.value = value; g.connect(to); return g; };
  const filter = (type, freq, to, q) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; if (q) f.Q.value = q; f.connect(to); return f; };
  const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -14; limit.connect(ctx.destination);
  const master = gain(0.6, limit), tone = filter('lowpass', v.cut, master), amb = gain(0.5, master);
  const keys = gain(1, tone), drums = gain(1, tone);
  const echo = ctx.createDelay(2), back = gain(0.3, echo); echo.delayTime.value = 45 / v.bpm; echo.connect(gain(0.35, tone)); echo.connect(back);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), brown = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), dust = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  let last = 0;
  noise.getChannelData(0).forEach((_, i, a) => { a[i] = Math.random() * 2 - 1; const b = brown.getChannelData(0); last = (last + 0.02 * a[i]) / 1.02; b[i] = last * 3.5; });
  dust.getChannelData(0).forEach((_, i, a) => a[i] = Math.random() < 0.0004 ? (Math.random() * 2 - 1) * Math.random() : (Math.random() - 0.5) * 0.012);
  const loop = (buffer, to) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.connect(to); s.start(); return s; };
  const wobble = (param, rate, depth) => { const o = ctx.createOscillator(), g = gain(depth, param); o.frequency.value = rate; o.connect(g); o.start(); };
  loop(dust, gain(0.22, master));   // vinyl crackle
  const wow = gain(5, ctx.destination); wow.disconnect();
  const tape = ctx.createOscillator(); tape.frequency.value = 0.45; tape.connect(wow); tape.start();
  if (v.amb === 'rain') { loop(noise, filter('highpass', 900, filter('lowpass', 6000, gain(0.11, amb)))); loop(brown, gain(0.12, amb)); }
  if (v.amb === 'wind') { const f = filter('bandpass', 420, gain(0.3, amb), 1.2); loop(noise, f); wobble(f.frequency, 0.08, 220); }
  if (v.amb === 'train') loop(brown, filter('lowpass', 220, gain(0.75, amb)));
  if (v.amb === 'cafe') for (const [f, rate] of [[320,2.3],[560,3.1],[850,1.7]]) { const g = gain(0.09, amb); loop(noise, filter('bandpass', f, g, 3)); wobble(g.gain, rate, 0.05); }
  if (v.amb === 'fire') loop(brown, filter('lowpass', 500, gain(0.3, amb)));
  if (v.amb === 'night') loop(brown, filter('lowpass', 300, gain(0.16, amb)));

  function env(at, peak, attack, length, to) {
    const g = ctx.createGain(); g.connect(to);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    return g;
  }
  function osc(type, freq, at, length, to, detune) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    if (detune !== undefined) { o.detune.value = detune; wow.connect(o.detune); o.onended = () => { try { wow.disconnect(o.detune); } catch {} }; }
    o.connect(to); o.start(at); o.stop(at + length + 0.05); return o;
  }
  const piano = (m, at, length, loud, to) => {   // soft electric piano: two detuned sines and a quiet bell
    const g = env(at, loud, 0.015, length, to);
    osc('sine', hz(m), at, length, g, -4); osc('triangle', hz(m), at, length, env(at, 0.35, 0.01, length * 0.7, g), 5);
    osc('sine', hz(m) * 4, at, 0.25, env(at, 0.06, 0.005, 0.25, g));
  };
  function hit(at, length, loud, type, freq, to) {
    const s = ctx.createBufferSource(); s.buffer = noise; s.connect(filter(type, freq, env(at, loud, 0.002, length, to)));
    s.start(at, Math.random() * 2, length + 0.02);
  }
  const kick = at => { const o = osc('sine', 120, at, 0.35, env(at, 0.6, 0.004, 0.35, drums)); o.frequency.exponentialRampToValueAtTime(42, at + 0.12); };
  const pick = a => a[Math.random() * a.length | 0];
  function ambient(at, len) {
    if (v.amb === 'rain') for (let i = 0; i < 4; i++) if (Math.random() < 0.5) hit(at + Math.random() * len, 0.03, 0.05 + Math.random() * 0.08, 'bandpass', 2000 + Math.random() * 4000, amb);
    if (v.amb === 'fire') for (let i = 0; i < 3; i++) if (Math.random() < 0.45) hit(at + Math.random() * len, 0.02, 0.05 + Math.random() * 0.25, 'highpass', 1800, amb);
    if (v.amb === 'train') for (const d of [0, 0.14]) if (step % 8 === 0) hit(at + d, 0.07, 0.22, 'bandpass', 900, amb);
    if (v.amb === 'cafe' && Math.random() < 0.05) osc('sine', 2200 + Math.random() * 1500, at, 0.2, env(at, 0.03, 0.002, 0.2, amb));
    if (v.amb === 'night' && step % 12 < 2) for (let i = 0; i < 4; i++) osc('sine', 4200, at + i * 0.045, 0.03, env(at + i * 0.045, 0.012, 0.005, 0.03, amb));
  }
  let step = 0, next = ctx.currentTime + 0.08;
  function schedule(until) {
    const sixteenth = 15 / v.bpm, beat = BEATS[v.drums];
    while (next < until) {
      const i = step % 16, bar = Math.floor(step / 16), chord = v.chords[bar % v.chords.length];
      const at = next + (i % 2 ? sixteenth * 0.22 : 0);   // swing
      if (i === 0) { chord.slice(1).forEach((m, n) => piano(m, at + n * 0.028, sixteenth * 15, 0.085, keys)); }
      if (i === 10 && bar % 2) chord.slice(2).forEach((m, n) => piano(m, at + n * 0.02, sixteenth * 5, 0.045, keys));
      if (i === 0 || (i === 10 && beat)) { const root = chord[0] - 12; osc('sine', hz(root), at, sixteenth * 6, env(at, 0.26, 0.02, sixteenth * 6, tone)); }
      // a sparse tune from the chord's own notes, resting every fourth bar
      if (i % 2 === 0 && bar % 4 !== 3 && bar > 0 && Math.random() < (beat ? 0.26 : 0.14)) piano(pick(chord.slice(1)) + 12, at, sixteenth * 5, 0.07, Math.random() < 0.6 ? echo : keys);
      if (beat) {
        if (beat.kick.includes(i)) kick(at);
        if (beat.snare.includes(i)) { hit(at, 0.16, 0.2, 'bandpass', 1700, drums); osc('triangle', 190, at, 0.09, env(at, 0.09, 0.002, 0.09, drums)); }
        if (i % beat.hat === 0) hit(at, 0.04, i % 4 === 2 ? 0.09 : 0.045, 'highpass', 7000, drums);
      }
      ambient(at, sixteenth);
      next += sixteenth; step++;
    }
  }
  return { schedule, volume:x => master.gain.value = x, ambience:x => amb.gain.value = x };
}

// ---- scenes: original drawings in a 480-wide space. back and fore are cached; live and top are redrawn each frame ----
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const lin = (c, x1, y1, x2, y2, stops) => { const g = c.createLinearGradient(x1, y1, x2, y2); stops.forEach((s, i) => Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (stops.length - 1), s)); return g; };
const box = (c, x, y, w, h, fill, r = 0) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const dot = (c, x, y, r, fill) => { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const oval = (c, x, y, rx, ry, fill, turn = 0) => { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, turn, 0, 7); c.fill(); };
const poly = (c, points, fill) => { c.fillStyle = fill; c.beginPath(); points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill(); };
const line = (c, x1, y1, x2, y2, stroke, width = 1) => { c.strokeStyle = stroke; c.lineWidth = width; c.lineCap = 'round'; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
function glow(c, x, y, r, rgb, a = 0.5) {   // additive light
  const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.45, `rgba(${rgb},${a * 0.35})`); g.addColorStop(1, `rgba(${rgb},0)`);
  c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.restore();
}
// ---- anime touches: inked outlines, cel shading, sparkles, petals and our own character ----
const INK = '#21143a';
function shape(c, path, fill, width = 1.8) { c.fillStyle = fill; c.fill(path); if (width) { c.strokeStyle = INK; c.lineWidth = width; c.lineJoin = c.lineCap = 'round'; c.stroke(path); } }
const P = d => new Path2D(d);
function cumulus(c, x, y, s, shade, body, light) {   // towering cel-shaded summer cloud with a flat base
  const puffs = [[-62,0,26],[-34,-16,36],[0,-34,44],[36,-18,38],[66,-2,27],[14,-2,40],[-20,4,34],[46,6,26]];
  const union = (dx, dy, k) => { const p = new Path2D(); for (const [px, py, r] of puffs) { p.moveTo(x + px * s + dx + r * s * k, y + py * s + dy); p.arc(x + px * s + dx, y + py * s + dy, r * s * k, 0, 7); } return p; };
  c.save(); c.beginPath(); c.rect(x - 130 * s, y - 120 * s, 260 * s, 134 * s); c.clip();
  c.fillStyle = shade; c.fill(union(0, 0, 1));
  c.clip(union(0, 0, 1));
  c.fillStyle = body; c.fill(union(-3 * s, -9 * s, 0.96));
  c.fillStyle = light; c.fill(union(-9 * s, -22 * s, 0.72));
  c.restore();
}
function sparkle(c, x, y, r, a = 1) { c.fillStyle = `rgba(255,255,255,${a})`; c.beginPath(); c.moveTo(x, y - r); for (const [px, py] of [[r, 0], [0, r], [-r, 0], [0, -r]]) c.quadraticCurveTo(x, y, x + px, y + py); c.fill(); }
const sparkles = (c, t, n, seed, h) => many(n, seed, (a, b, s, i) => { const k = Math.max(0, Math.sin(t * (0.7 + s) + i * 2.1)); if (k > 0.3) sparkle(c, a * 480, b * h, (2 + s * 5) * k, k * 0.85); });
const petals = (c, t, n, seed, fill) => many(n, seed, (a, b, s, i) => { const y = (b * 340 + t * (12 + s * 22)) % 340 - 10, x = ((a * 520 + t * (8 + s * 14) + Math.sin(t + i) * 14) % 520) - 20; c.save(); c.translate(x, y); c.rotate(t * (0.6 + s) + i); c.scale(1, 0.35 + 0.6 * Math.abs(Math.sin(t * 1.3 + i))); shape(c, P('M0 -4.5C4 -4 5 2 0 5C-5 2 -4 -4 0 -4.5Z'), fill, 0); c.restore(); });
function rays(c, x, y, t) { c.save(); c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 6; i++) { const a = 1.75 + i * 0.22 + Math.sin(t * 0.25 + i) * 0.04, w = 0.045 + (i % 3) * 0.015; poly(c, [[x, y], [x + Math.cos(a - w) * 420, y + Math.sin(a - w) * 420], [x + Math.cos(a + w) * 420, y + Math.sin(a + w) * 420]], 'rgba(255,230,190,.045)'); } c.restore(); }
const stars = (c, n, seed, bottom, t = 0) => { const r = seeded(seed); for (let i = 0; i < n; i++) { const x = r() * 480, y = r() * bottom, s = r(); dot(c, x, y, 0.3 + s * s * 1.1, `rgba(255,250,235,${(0.35 + s * 0.6) * (t ? 0.65 + 0.35 * Math.sin(t * (1 + s * 2) + i) : 1)})`); } };
const many = (n, seed, draw) => { const r = seeded(seed); for (let i = 0; i < n; i++) draw(r(), r(), r(), i); };
function cloud(c, x, y, w, rgb, a) { c.save(); c.filter = 'blur(6px)'; many(9, Math.round(x * 7 + y), (p, q, s) => oval(c, x + (p - 0.5) * w, y + (q - 0.5) * w * 0.12, w * (0.14 + s * 0.18), w * (0.05 + s * 0.05), `rgba(${rgb},${a})`)); c.restore(); }
function moon(c, x, y, r) {
  glow(c, x, y, r * 5, '190,200,255', 0.35); dot(c, x, y, r, lin(c, x - r, y - r, x + r, y + r, ['#fffdf0','#d9d6f2']));
  for (const [dx, dy, s] of [[-0.35,-0.2,0.22],[0.25,0.3,0.16],[0.3,-0.4,0.1],[-0.1,0.45,0.09]]) dot(c, x + dx * r, y + dy * r, s * r, 'rgba(140,135,185,.28)');
}
// a row of buildings with shaded sides, roof details and windows; returns the windows that can flicker
function skyline(c, o) {
  const r = seeded(o.seed), lamps = [];
  for (let x = -10; x < 490;) {
    const w = o.min + r() * o.wide, h = o.low + r() * o.tall, y = o.base - h;
    box(c, x, y, w, h + 220, lin(c, 0, y, 0, o.base, [o.top, o.bottom]));
    box(c, x, y, 2, h + 220, o.edge); box(c, x + w * 0.68, y, w * 0.32, h + 220, 'rgba(0,0,0,.18)');
    const roof = r();
    if (roof < 0.25) { line(c, x + w / 2, y, x + w / 2, y - 22, o.top, 2); dot(c, x + w / 2, y - 22, 1.4, '#ff7a7a'); }
    else if (roof < 0.45) box(c, x + w * 0.2, y - 8, w * 0.45, 9, o.top, 2);
    for (let wy = y + 7; wy < o.base - 5; wy += o.gap) for (let wx = x + 5; wx < x + w - 6; wx += o.gap * 0.8) {
      const p = r(); if (p > o.lit) continue;
      const color = o.colors[r() * o.colors.length | 0]; box(c, wx, wy, o.gap * 0.34, o.gap * 0.46, color);
      if (p < 0.03) { glow(c, wx + 2, wy + 3, 9, '255,210,140', 0.35); lamps.push([wx, wy, o.gap * 0.34, o.gap * 0.46, o.top]); }
    }
    x += w + o.space;
  }
  return lamps;
}
const haze = (c, y, h, rgb, a) => box(c, 0, y - h, 480, h * 2, lin(c, 0, y - h, 0, y + h, [`rgba(${rgb},0)`, `rgba(${rgb},${a})`, `rgba(${rgb},0)`]));
function cat(c, x, y, t, fur, rim) {   // curled up asleep: breathing, tail and ear twitching
  const b = Math.sin(t * 1.5) * 1.4, ear = Math.max(0, Math.sin(t * 0.9) - 0.96) * 80;
  oval(c, x, y - 1, 46, 4, 'rgba(0,0,0,.35)');
  const oval2 = (cx, cy, rx, ry) => { const p = new Path2D(); p.ellipse(cx, cy, rx, ry, 0, 0, 7); return p; };
  const parts = [oval2(x + 2, y - 16 - b / 2, 33, 16 + b), oval2(x + 18, y - 15, 19, 14 + b / 2), P(`M${x - 44} ${y - 24}L${x - 41 - ear} ${y - 46}L${x - 27} ${y - 34}Z`), P(`M${x - 27} ${y - 35}L${x - 12 + ear} ${y - 44}L${x - 13} ${y - 24}Z`), oval2(x - 27, y - 20, 18, 16)];
  c.strokeStyle = INK; c.lineWidth = 4; c.lineJoin = 'round'; parts.forEach(p => c.stroke(p)); c.fillStyle = fur; parts.forEach(p => c.fill(p));
  poly(c, [[x - 40, y - 30], [x - 40 - ear, y - 41], [x - 32, y - 34]], '#f79ab5'); poly(c, [[x - 22, y - 35], [x - 15 + ear, y - 40], [x - 16, y - 29]], '#f79ab5');
  c.strokeStyle = rim; c.lineWidth = 2; c.lineCap = 'round';
  c.beginPath(); c.ellipse(x + 2, y - 16 - b / 2, 31, 14 + b, 0, Math.PI * 1.12, Math.PI * 1.82); c.stroke();
  for (const dx of [-35, -20]) { c.lineWidth = 2; c.beginPath(); c.arc(x + dx, y - 23, 3.6, 0.25, 2.9); c.stroke(); oval(c, x + dx - 1, y - 14, 4, 2.2, 'rgba(255,110,150,.6)'); }
  c.lineWidth = 1.3; c.beginPath(); c.moveTo(x - 31, y - 16); c.quadraticCurveTo(x - 29, y - 13, x - 27.5, y - 16); c.quadraticCurveTo(x - 26, y - 13, x - 24, y - 16); c.stroke();
  const tail = P(`M${x + 31} ${y - 9}C${x + 46} ${y + 3} ${x + 16} ${y - 1 + Math.sin(t * 1.1) * 2} ${x - 8} ${y - 4 - Math.sin(t * 1.1) * 3}`);
  c.strokeStyle = INK; c.lineWidth = 11.500; c.stroke(tail); c.strokeStyle = fur; c.lineWidth = 8; c.stroke(tail);
}
function leaf(c, x, y, len, turn, a, b) { c.save(); c.translate(x, y); c.rotate(turn); c.fillStyle = lin(c, -6, 0, 6, -len, [a, b]); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-len * 0.3, -len * 0.55, 0, -len); c.quadraticCurveTo(len * 0.3, -len * 0.55, 0, 0); c.fill(); line(c, 0, -2, 0, -len * 0.85, 'rgba(255,255,255,.16)', 0.8); c.restore(); }
function plant(c, x, y, t, size = 1) {
  for (let i = -4; i <= 4; i++) leaf(c, x + i * 2, y - 20 * size, (50 - Math.abs(i) * 4) * size, i * 0.31 + Math.sin(t * 0.8 + i) * 0.025, '#1f5a45', i % 2 ? '#4fae7e' : '#6fc794');
  oval(c, x, y, 22 * size, 3, 'rgba(0,0,0,.35)');
  poly(c, [[x - 18 * size, y - 24 * size], [x + 18 * size, y - 24 * size], [x + 13 * size, y], [x - 13 * size, y]], lin(c, x - 18, 0, x + 18, 0, ['#d98660','#b0593a','#7c3a28']));
  box(c, x - 20 * size, y - 27 * size, 40 * size, 6 * size, '#c46e49', 2);
}
function vine(c, x, y, len, t, seed) { let px = x, py = y; many(len, seed, (a, b, s, i) => { const nx = x + Math.sin(i * 0.7 + t * 0.7 + seed) * (2 + i * 0.35), ny = y + i * 9; line(c, px, py, nx, ny, '#2d6b4c', 1.4); leaf(c, nx, ny, 9 + s * 5, (i % 2 ? 2.1 : -2.1) + Math.sin(t + i) * 0.08, '#24604a', '#5cbd88'); px = nx; py = ny; }); }
function steam(c, x, y, t) { for (let i = 0; i < 3; i++) { const p = (t * 0.28 + i / 3) % 1; c.strokeStyle = `rgba(255,255,255,${0.32 * Math.sin(p * Math.PI)})`; c.lineWidth = 2 + p * 3; c.lineCap = 'round'; c.beginPath(); const sx = x + i * 5, sy = y - p * 26; c.moveTo(sx, sy); c.bezierCurveTo(sx + Math.sin(t * 1.7 + i) * 9, sy - 9, sx - Math.sin(t * 1.3 + i) * 9, sy - 18, sx, sy - 27); c.stroke(); } }
function mug(c, x, y, a, b) { oval(c, x + 13, y, 18, 3, 'rgba(0,0,0,.35)'); c.strokeStyle = b; c.lineWidth = 4; c.beginPath(); c.arc(x + 25, y - 13, 7, -1.5, 1.5); c.stroke(); box(c, x, y - 25, 26, 25, lin(c, x, 0, x + 26, 0, [a, a, b]), [2, 2, 8, 8]); oval(c, x + 13, y - 25, 13, 3, '#3a2118'); }
function smoothHill(c, base, amp, step, shift, fill) { c.fillStyle = fill; c.beginPath(); c.moveTo(0, 640); for (let x = 0; x <= 486; x += 6) c.lineTo(x, base + Math.sin((x + shift) / step) * amp + Math.sin((x + shift) / (step * 0.41)) * amp * 0.45); c.lineTo(480, 640); c.fill(); }
function mountain(c, x, base, w, h, a, b, snow) {
  poly(c, [[x - w, base], [x, base - h], [x + w, base]], lin(c, 0, base - h, 0, base, [a, b]));
  poly(c, [[x, base - h], [x + w, base], [x + w * 0.18, base]], 'rgba(0,0,10,.22)');
  poly(c, [[x, base - h], [x + w * 0.3, base - h * 0.7], [x + w * 0.14, base - h * 0.74], [x + w * 0.02, base - h * 0.62], [x - w * 0.13, base - h * 0.73], [x - w * 0.3, base - h * 0.7]], snow);
}
function pine(c, x, y, h, fill, snow) { for (let i = 0; i < 4; i++) { const top = y - h + i * h * 0.2, w = h * (0.13 + i * 0.06); poly(c, [[x, top], [x + w, top + h * 0.34], [x - w, top + h * 0.34]], fill); if (snow) poly(c, [[x, top], [x + w * 0.55, top + h * 0.19], [x, top + h * 0.13], [x - w * 0.55, top + h * 0.19]], snow); } box(c, x - h * 0.025, y - h * 0.1, h * 0.05, h * 0.12, fill); }
function aurora(c, t, y) {
  c.save(); c.globalCompositeOperation = 'lighter';
  for (const [rgb, off, a] of [['70,255,180', 0, 0.2], ['90,170,255', 2.2, 0.14], ['190,110,255', 4.1, 0.12]])
    for (let x = 0; x < 484; x += 5) { const top = y + Math.sin(x / 70 + off + t * 0.16) * 26 + Math.sin(x / 23 - t * 0.3 + off) * 7, len = 62 + Math.sin(x / 31 + off * 3 + t * 0.22) * 30, k = a * (0.55 + 0.45 * Math.sin(x / 13 + t * 0.5 + off));
      c.fillStyle = lin(c, 0, top, 0, top + len, [[0, `rgba(${rgb},0)`], [0.75, `rgba(${rgb},${k})`], [1, `rgba(${rgb},0)`]]); c.fillRect(x, top, 6, len); }
  c.restore();
}
function curtain(c, x, w, h, a, b, dir) { const folds = 4; for (let i = 0; i < folds; i++) { const fx = x + i * w / folds; box(c, fx, 0, w / folds + 1, h, lin(c, fx, 0, fx + w / folds, 0, dir ? [b, a, b] : [b, a, b]), [0, 0, 7, 7]); } box(c, x - 2, h * 0.62, w + 4, 8, '#e6b85c', 4); }
let flicker = [];
const twinkle = (c, t) => flicker.forEach(([x, y, w, h, off], i) => Math.sin(t * 0.35 + i * 2.3) < -0.55 && box(c, x - 0.3, y - 0.3, w + 0.6, h + 0.6, off));

// painted skies and cities: loaded once, then the still layers are redrawn
const PLATES = {}; let platesReady = 0;
function plate(c, name, x, y, w, h) {   // fill a box with a painted picture, cropped to fit
  let p = PLATES[name];
  if (!p) { p = PLATES[name] = new Image(); p.onload = () => platesReady++; p.src = 'themes/' + name; }
  if (!p.naturalWidth) return;
  const k = Math.max(w / p.naturalWidth, h / p.naturalHeight), sw = w / k, sh = h / k;
  c.imageSmoothingQuality = 'high'; c.drawImage(p, (p.naturalWidth - sw) / 2, p.naturalHeight - sh, sw, sh, x, y, w, h);
}
function strip(c, name, shift, y, h) {   // a painted range that scrolls by for ever, mirrored so the ends always meet
  let p = PLATES[name];
  if (!p) { p = PLATES[name] = new Image(); p.onload = () => platesReady++; p.src = 'themes/' + name; }
  if (!p.naturalWidth) return;
  const w = h * p.naturalWidth / p.naturalHeight, from = ((shift % (w * 2)) + w * 2) % (w * 2);
  for (let i = 0, x = -from; x < 480; i++, x += w) if (x + w > 0) { c.save(); c.translate(x, y); if (i % 2) { c.translate(w, 0); c.scale(-1, 1); } c.drawImage(p, 0, 0, w + 0.6, h); c.restore(); }
}

// the table he leans on, nearest to us, so nothing ends in mid-air when the controls fade out
const table = (c, y, a, b, edge) => { box(c, -200, y, 880, 420, lin(c, 0, y, 0, y + 130, [a, b])); box(c, -200, y, 880, 3, edge); many(26, 71, (p, q, s) => line(c, p * 520 - 20, y + 10 + q * 110, p * 520 + 20 + s * 70, y + 10 + q * 110, 'rgba(0,0,0,.14)', 1)); };
const SCENES = {
  rain:{ name:'Rainy city', floor:'#140f22',
    back(c) { plate(c, 'lofi_city.jpg', -20, 0, 520, 292); flicker = []; },
    live(c, t) {
      twinkle(c, t);
      const flash = Math.max(0, Math.sin(t * 0.23) - 0.993) * 120; if (flash) box(c, 0, 0, 480, 290, `rgba(200,210,255,${flash * 0.5})`);
      for (const [n, speed, len, a, seed] of [[150, 190, 7, 0.22, 5], [70, 340, 15, 0.45, 9]]) { c.strokeStyle = `rgba(185,205,255,${a})`; c.lineWidth = len > 10 ? 1.1 : 0.7; c.beginPath(); many(n, seed, (p, q, s) => { const y = (q * 320 + t * speed * (0.8 + s * 0.4)) % 320 - 16, x = p * 520 - y * 0.16; c.moveTo(x, y); c.lineTo(x - len * 0.16, y + len); }); c.stroke(); }
    },
    fore(c) {
      const wood = lin(c, 0, 0, 480, 0, ['#2a1a2e','#47304a','#2a1a2e']);
      box(c, 0, 0, 480, 12, wood); box(c, 236, 0, 8, 270, lin(c, 236, 0, 244, 0, ['#5a3f60','#2a1a2e'])); box(c, 0, 96, 480, 4, 'rgba(42,26,46,.85)');
      curtain(c, 44, 46, 268, '#8e3a68', '#43173c'); curtain(c, 390, 46, 268, '#8e3a68', '#43173c');
      box(c, 0, 288, 480, 140, lin(c, 0, 288, 0, 420, ['#241830','#120c1e'])); box(c, 0, 278, 480, 12, lin(c, 0, 278, 0, 290, ['#8d648a','#4a3052']), 2); line(c, 0, 279, 480, 279, 'rgba(255,200,230,.5)', 1);
    },
    top(c, t) {
      many(34, 61, (p, q, s, i) => { const slide = i % 4 ? 0 : (t * (8 + s * 14) + q * 260) % 260, x = 90 + p * 300, y = i % 4 ? 20 + q * 240 : 15 + slide; if (!(i % 4)) line(c, x, Math.max(15, y - 16), x, y, 'rgba(200,215,255,.18)', 1.2); oval(c, x, y, 1.3 + s, 1.8 + s * 1.3, 'rgba(160,180,240,.4)'); dot(c, x - 0.5, y - 0.8, 0.7, 'rgba(255,255,255,.85)'); });
      cat(c, 112, 279, t, '#3a2c58', 'rgba(255,170,215,.9)'); plant(c, 392, 279, t, 0.95);
      mug(c, 310, 279, '#f0788c', '#a8405e'); steam(c, 317, 250, t);
      const f = Math.sin(t * 11) * 0.8 + Math.sin(t * 7); box(c, 351, 260, 11, 19, lin(c, 351, 0, 362, 0, ['#fff1dc','#c9a88c']), 2); oval(c, 356.5 + f * 0.4, 253, 3, 7 + f, '#ffc14d'); oval(c, 356.5, 255, 1.4, 3.5, '#fff6c8'); glow(c, 356, 254, 62, '255,170,80', 0.3 + f * 0.02);
      listener(c, 236, 266, t, { bpm:72, top:'#4a3f8f', rim:'rgba(255,160,220,.8)', phones:'#ff7fae' }); table(c, 305, '#4a3152', '#1a1024', '#a878a4'); sparkles(c, t, 10, 90, 240);
    } },

  study:{ name:'Study desk', floor:'#3a241e',
    back(c) {
      box(c, 0, 0, 480, 420, lin(c, 0, 0, 0, 300, ['#1d1430','#35223f','#4a2c42'])); for (let x = 0; x < 480; x += 22) box(c, x, 0, 9, 300, 'rgba(255,255,255,.018)');
      box(c, 232, 46, 186, 160, '#6b4a58', [88, 88, 8, 8]);
      c.save(); c.beginPath(); c.roundRect(240, 54, 170, 144, [80, 80, 3, 3]); c.clip();
      plate(c, 'lofi_city.jpg', 240, 54, 170, 144);
      c.restore();
      box(c, 322, 54, 6, 144, '#6b4a58'); box(c, 240, 124, 170, 5, '#6b4a58'); box(c, 224, 198, 202, 9, lin(c, 0, 198, 0, 207, ['#94687a','#57384a']), 2);
      for (const [x, y, w, h, a, b] of [[152,70,44,58,'#f7a072','#6d3b6e'], [186,140,34,42,'#6fc3df','#2d4a7a']]) { box(c, x - 3, y - 3, w + 6, h + 6, '#20121f', 2); box(c, x, y, w, h, lin(c, 0, y, 0, y + h, [a, b])); dot(c, x + w * 0.6, y + h * 0.36, w * 0.17, '#ffe6b0'); poly(c, [[x, y + h], [x + w * 0.4, y + h * 0.56], [x + w * 0.75, y + h], ], '#2a1a35'); }
      box(c, 46, 106, 100, 7, '#8a5c44', 2); const r = seeded(9); for (let x = 52; x < 136;) { const h = 26 + r() * 24, w = 8 + r() * 7, col = ['#d8657a','#5f9fc4','#e3b45c','#6fab86','#a77fc4'][r() * 5 | 0]; box(c, x, 106 - h, w, h, lin(c, x, 0, x + w, 0, [col, '#2a1a30']), 1.5); line(c, x + 1.5, 106 - h + 6, x + w - 2, 106 - h + 6, 'rgba(255,240,200,.6)'); x += w + 1.5; }
      glow(c, 104, 190, 170, '255,180,90', 0.26);
    },
    live(c, t) {
      const p = (t % 11) / 1.1; if (p < 1) line(c, 392 - p * 100, 66 + p * 34, 410 - p * 100, 60 + p * 34, `rgba(255,255,255,${1 - p})`, 1.2);
      c.strokeStyle = 'rgba(20,10,25,.8)'; c.lineWidth = 1; c.beginPath(); c.moveTo(20, 28); c.quadraticCurveTo(130, 62, 240, 26); c.quadraticCurveTo(350, 56, 470, 22); c.stroke();
      for (let i = 0; i < 17; i++) { const x = 34 + i * 26, u = x < 240 ? (x - 20) / 220 : (x - 240) / 230, y = (x < 240 ? 28 : 26) + Math.sin(u * Math.PI) * (x < 240 ? 18 : 15), k = 0.65 + 0.35 * Math.sin(t * 1.8 + i * 1.7), rgb = ['255,200,110','255,130,170','130,210,255'][i % 3]; glow(c, x, y + 5, 15, rgb, 0.5 * k); oval(c, x, y + 5, 2.2, 3.2, `rgba(${rgb},1)`); }
      vine(c, 52, 112, 9, t, 3); vine(c, 140, 112, 6, t, 8);
    },
    fore(c) {
      box(c, 0, 280, 480, 140, lin(c, 0, 280, 0, 380, ['#8a573c','#5a362a','#2e1c18'])); line(c, 0, 281, 480, 281, '#d79a6a', 1.5); many(46, 12, (a, b, s) => line(c, a * 480, 288 + b * 110, a * 480 + 30 + s * 60, 288 + b * 110, 'rgba(30,12,8,.22)', 1));
      glow(c, 112, 282, 92, '255,185,100', 0.45);
      line(c, 76, 278, 84, 222, '#141019', 5); line(c, 84, 222, 112, 194, '#141019', 5); oval(c, 76, 279, 18, 4, '#141019'); dot(c, 84, 222, 4, '#e6b85c');
      poly(c, [[104, 186], [122, 184], [140, 210], [98, 218]], lin(c, 98, 184, 140, 218, ['#f0c368','#a56e2a'])); oval(c, 119, 214, 21, 5, '#fff3cc', -0.16);
      poly(c, [[99, 218], [140, 210], [178, 280], [70, 280]], lin(c, 0, 212, 0, 280, ['rgba(255,220,150,.3)','rgba(255,200,120,0)']));
      box(c, 184, 224, 112, 54, '#24243a', 6); box(c, 189, 229, 102, 44, lin(c, 189, 229, 291, 273, ['#1b2748','#2c3f6e']), 3); box(c, 172, 274, 136, 7, lin(c, 0, 274, 0, 281, ['#8a8aa8','#44445f']), 3);
      line(c, 206, 292, 274, 292, 'rgba(120,200,255,.25)', 3);
    },
    top(c, t) {
      rays(c, 376, 70, t);
      glow(c, 240, 252, 78, '110,190,255', 0.22);
      for (let i = 0; i < 6; i++) { const w = 20 + ((i * 37 + Math.floor(t * 1.4 + i) * 13) % 55), x = 195 + (i % 3 === 1 ? 9 : 0); box(c, x, 234 + i * 6, w, 2.4, ['#7de0ff','#ff9ac4','#b8f08a'][i % 3], 1); }
      if (Math.sin(t * 5) > 0) box(c, 262, 264, 4, 3, '#fff');
      cat(c, 392, 280, t, '#d97f45', 'rgba(255,225,170,.75)'); for (const dx of [-6, 6, 18]) line(c, 392 + dx, 251, 396 + dx, 260, '#a8552c', 3);
      mug(c, 310, 280, '#f5ecdf', '#b9a58e'); steam(c, 317, 251, t); plant(c, 84, 296, t, 0.55);
      listener(c, 236, 266, t, { aura:'60,220,170',  bpm:80, top:'#2f6b58', rim:'rgba(255,240,190,.85)', phones:'#6fd8e8', seat:'#3c5a78', band:'#e2455a', wind:1.2 }); table(c, 305, '#8a573c', '#2e1c18', '#d79a6a'); sparkles(c, t, 9, 91, 190);
      many(30, 41, (a, b, s, i) => dot(c, 80 + a * 110 + Math.sin(t * 0.4 + i) * 8, 190 + ((b * 100 + t * (3 + s * 5)) % 100), 0.5 + s * 0.8, `rgba(255,225,170,${0.2 + 0.3 * Math.sin(t + i)})`));
    } },

  sunset:{ name:'Sunset rooftop', line:326, floor:'#150d22',
    back(c) { plate(c, 'lofi_sunset.jpg', -50, 0, 580, 326); flicker = []; },
    live(c, t) {
      twinkle(c, t);
      many(8, 11, (a, b, s) => { const x = (a * 560 + t * (13 + s * 11)) % 560 - 40, y = 55 + b * 95 + Math.sin(t * 0.7 + a * 9) * 6, f = Math.sin(t * 6 + a * 20) * 4; c.strokeStyle = '#2c1440'; c.lineWidth = 1.2 + s; c.beginPath(); c.moveTo(x - 7, y - f); c.quadraticCurveTo(x - 3, y - 1, x, y + 1); c.quadraticCurveTo(x + 3, y - 1, x + 7, y - f); c.stroke(); });
      const x = (t * 9) % 620 - 70; line(c, x - 46, 39, x - 4, 34, 'rgba(255,220,190,.45)', 1.2); dot(c, x, 33.5, 1.6, Math.sin(t * 5) > 0.5 ? '#ff5a6a' : '#fff0d0');
    },
    fore(c) {
      const dark = '#1a0f2a';
      for (const x of [86, 96, 106, 116]) line(c, x, 326, 101, 268, dark, 2); box(c, 80, 232, 42, 40, lin(c, 80, 0, 122, 0, ['#6a3050','#1a0f2a']), 3); poly(c, [[76, 234], [101, 216], [126, 234]], dark); for (const y of [244, 258]) line(c, 80, y, 122, y, '#c86a6a', 1);
      line(c, 408, 326, 408, 196, dark, 3); for (const y of [204, 220, 236]) line(c, 396, y, 420, y - 3, dark, 2);
      box(c, 0, 338, 480, 90, lin(c, 0, 338, 0, 420, ['#2a1838','#120a1e'])); box(c, 0, 326, 480, 14, lin(c, 0, 326, 0, 340, ['#5a2e56','#2a1838']), 2); line(c, 0, 326.5, 480, 326.5, '#ff9a7a', 1.4);
      for (let x = 8; x < 480; x += 34) box(c, x, 298, 3, 29, dark); box(c, 0, 295, 480, 5, dark); line(c, 0, 295, 480, 295, 'rgba(255,160,120,.7)', 1);
    },
    top(c, t) {
      glow(c, 408, 196, 12, '255,80,90', Math.sin(t * 2.4) > 0 ? 0.8 : 0.1); dot(c, 408, 196, 2.4, '#ff6a70');
      const sway = Math.sin(t * 0.8) * 2;
      c.strokeStyle = '#1a0f2a'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, 22); c.quadraticCurveTo(240, 82 + sway * 2, 480, 14); c.stroke();
      for (let i = 1; i < 14; i++) { const u = i / 14, x = u * 480, y = (1 - u) * (1 - u) * 22 + 2 * u * (1 - u) * (82 + sway * 2) + u * u * 14, k = 0.7 + 0.3 * Math.sin(t * 2 + i * 1.3); glow(c, x, y + 7, 22, '255,200,110', 0.55 * k); line(c, x, y, x, y + 4, '#1a0f2a', 1.6); oval(c, x, y + 8, 3, 4.2, '#fff0b8'); }
      cat(c, 366, 295, t, '#3c2450', 'rgba(255,190,130,.95)'); plant(c, 142, 326, t, 0.85);
      rays(c, 240, 190, t); listener(c, 244, 300, t, { aura:'255,140,70', scarf:'#f2ead8',  bpm:86, top:'#8a2f46', rim:'rgba(255,210,140,.95)', phones:'#ffd25c', band:'#f4efe4', wind:5 }); table(c, 339, '#5a2e56', '#1a0f2a', '#ff9a7a');
      petals(c, t, 22, 14, '#ffc0d4'); sparkles(c, t, 9, 92, 200);
    } },

  train:{ name:'Night train', floor:'#2a1622',
    back(c) { plate(c, 'lofi_train.jpg', -20, 0, 520, 292); },
    live(c, t) {
      strip(c, 'range_far.webp', t * 5, 118, 126); haze(c, 226, 26, '120,170,215', 0.28); strip(c, 'range_near.webp', 300 + t * 16, 160, 88);
      box(c, 0, 240, 480, 40, lin(c, 0, 240, 0, 280, ['#1f4a70','#0a1a32']));
      many(46, 23, (a, b, s, i) => { const y = 243 + b * 30; line(c, (a * 480 + Math.sin(t + i) * 4), y, a * 480 + 6 + s * 14, y, `rgba(180,230,255,${0.12 + 0.2 * Math.abs(Math.sin(t * 1.3 + i))})`, 0.9); });
      line(c, 135, 246, 135, 272, 'rgba(230,235,255,.18)', 9);
      many(16, 5, (a, b, s) => { const x = ((a * 700 - t * 30) % 700 + 700) % 700 - 100; glow(c, x, 240, 9, '255,200,120', 0.55); box(c, x - 1.5, 237 + b * 4, 3, 3, '#ffd58a'); box(c, x - 1, 248 + b * 8, 2, 9, 'rgba(255,200,120,.25)'); });
      strip(c, 'pines.webp', t * 95, 222, 62);
      const x = 620 - (t * 330) % 1100; box(c, x, 34, 7, 250, '#030710'); box(c, x - 13, 50, 33, 4, '#030710'); glow(c, x + 3, 46, 46, '255,205,130', 0.7); dot(c, x + 3, 46, 3.5, '#fff0c8');
    },
    fore(c) {
      // carriage wall with a rounded window cut into it
      c.save(); c.beginPath(); c.rect(0, 0, 480, 420); c.roundRect(62, 14, 356, 254, 34); c.fillStyle = lin(c, 0, 0, 0, 420, ['#4a2a38','#5e3442','#2a1622']); c.fill('evenodd'); c.restore();
      c.strokeStyle = '#c99a5a'; c.lineWidth = 4; c.beginPath(); c.roundRect(62, 14, 356, 254, 34); c.stroke(); c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 3; c.beginPath(); c.roundRect(67, 19, 346, 244, 30); c.stroke();
      poly(c, [[100, 20], [150, 20], [80, 190], [68, 190], [68, 100]], 'rgba(255,255,255,.035)'); box(c, 70, 60, 340, 3, 'rgba(201,154,90,.55)');
      curtain(c, 46, 40, 230, '#b0405a', '#5a1a30'); curtain(c, 394, 40, 230, '#b0405a', '#5a1a30'); box(c, 40, 6, 400, 7, '#c99a5a', 3);
      box(c, 40, 278, 400, 13, lin(c, 0, 278, 0, 291, ['#c48a5e','#6e4230']), 5); line(c, 46, 279.5, 434, 279.5, '#f0c394', 1); box(c, 224, 291, 16, 90, '#3a2028');
    },
    top(c, t) {
      const j = Math.sin(t * 11) * 0.6 + (Math.sin(t * 2.7) > 0.9 ? Math.sin(t * 30) : 0);
      box(c, 335, 275, 22, 4, '#8a6a3a', 2); line(c, 346, 275, 346, 250, '#c99a5a', 3); poly(c, [[332, 252], [360, 252], [354, 232], [338, 232]], lin(c, 0, 232, 0, 252, ['#ffe4a8','#e89a54'])); glow(c, 346, 250, 90, '255,185,100', 0.38 + Math.sin(t * 13) * 0.01);
      cat(c, 122, 279 + j * 0.5, t, '#f4ece0', 'rgba(255,180,110,.9)');
      mug(c, 306, 279 + j, '#f5ecdf', '#b9a58e'); steam(c, 313, 250, t);
      box(c, 210, 272 + j * 0.5, 46, 7, '#3f6f8f', 2); box(c, 214, 266 + j * 0.5, 40, 6, '#c9584f', 2); line(c, 214, 275, 252, 275, '#e8e0cc', 1);
      listener(c, 236, 266 + j * 0.5, t, { aura:'70,170,255',  bpm:76, top:'#3a4a68', rim:'rgba(255,215,150,.9)', phones:'#ff8a6a', seat:'#8e3b52', wind:1.5 }); table(c, 305, '#a06a48', '#3a2028', '#f0c394'); sparkles(c, t, 12, 93, 180);
    } },

  cafe:{ name:'Coffee shop', floor:'#3a2418',
    back(c) {
      box(c, 0, 0, 480, 420, lin(c, 0, 0, 0, 300, ['#3a2224','#6a3f34','#7a4a38']));
      for (let y = 0, row = 0; y < 280; y += 13, row++) for (let x = (row % 2) * -15; x < 480; x += 31) box(c, x, y, 29, 11, `rgba(${(x + y) % 3 ? '150,75,55' : '120,55,45'},.5)`, 1.5);
      box(c, 96, 34, 222, 228, '#2a1712', [110, 110, 6, 6]);
      c.save(); c.beginPath(); c.roundRect(104, 42, 206, 218, [102, 102, 2, 2]); c.clip();
      plate(c, 'lofi_day.jpg', 104, 42, 206, 184); box(c, 104, 224, 206, 40, lin(c, 0, 224, 0, 260, ['#7a4a50','#3a2430']));
      for (const x of [128, 290]) { line(c, x, 244, x, 176, '#2a1820', 3); dot(c, x, 172, 5, '#ffe6a8'); glow(c, x, 172, 26, '255,210,130', 0.7); }
      for (let i = 0; i < 10; i++) poly(c, [[104 + i * 21, 110], [125 + i * 21, 110], [125 + i * 21, 124], [114.500 + i * 21, 131], [104 + i * 21, 124]], i % 2 ? 'rgba(245,235,215,.9)' : 'rgba(190,75,70,.9)');
      c.restore();
      box(c, 204, 42, 6, 218, '#2a1712'); box(c, 104, 152, 206, 5, '#2a1712'); box(c, 90, 258, 234, 8, '#a8704a', 2);
      box(c, 338, 92, 82, 96, '#8a5c3c', 4); box(c, 343, 97, 72, 86, '#1f2a28', 2);
      c.strokeStyle = 'rgba(240,235,215,.85)'; c.lineWidth = 1.4; c.lineCap = 'round'; c.beginPath(); c.roundRect(362, 108, 20, 16, [2, 2, 9, 9]); c.stroke(); c.beginPath(); c.arc(384, 115, 4, -1.5, 1.5); c.stroke(); for (let i = 0; i < 5; i++) { line(c, 351, 137 + i * 9, 351 + 24 + (i * 17) % 20, 137 + i * 9, 'rgba(240,235,215,.6)', 1.6); dot(c, 406, 137 + i * 9, 1.4, '#ffd58a'); }
      box(c, 336, 224, 100, 6, '#a8704a', 2); for (const [x, col] of [[344,'#efe6da'],[366,'#7fb08a'],[388,'#d8657a']]) box(c, x, 208, 15, 16, col, [2, 2, 6, 6]);
    },
    live(c, t) {
      c.save(); c.beginPath(); c.rect(104, 224, 206, 34); c.clip();
      many(5, 29, (a, b, s, i) => { const dir = i % 2 ? 1 : -1, x = ((a * 320 + t * dir * (9 + s * 10)) % 320 + 320) % 320 + 50, y = 244 + Math.abs(Math.sin(t * 5 + i)) * -1.5; dot(c, x, y - 17, 4.500, '#2c1a28'); box(c, x - 5.500, y - 13, 11, 24, '#2c1a28', 5); });
      c.restore();
      vine(c, 70, 0, 12, t, 4); vine(c, 410, 0, 8, t, 6); vine(c, 90, 0, 7, t, 9);
      for (const x of [150, 265, 372]) { const s = Math.sin(t * 0.7 + x) * 3; line(c, x, 0, x + s, 44, '#1b100c', 1.6); c.fillStyle = lin(c, 0, 40, 0, 62, ['#3a5a50','#1f332e']); c.beginPath(); c.arc(x + s, 61, 18, Math.PI, 0); c.fill(); box(c, x + s - 18, 60, 36, 2.500, '#c99a5a', 1); oval(c, x + s, 63, 9, 3.500, '#fff3cc'); glow(c, x + s, 66, 70, '255,200,120', 0.42); }
    },
    fore(c) {
      box(c, 0, 280, 480, 140, lin(c, 0, 280, 0, 390, ['#a0673f','#6e4128','#33201a'])); line(c, 0, 281, 480, 281, '#f0bd8a', 1.6); for (let x = 20; x < 480; x += 58) line(c, x, 296, x, 420, 'rgba(30,14,8,.3)', 2);
      glow(c, 265, 284, 100, '255,200,130', 0.22);
      for (const x of [322, 340, 358]) { oval(c, x, 273, 11, 7, lin(c, 0, 266, 0, 280, ['#f0b660','#a8602c'])); line(c, x - 5, 270, x - 2, 277, '#8a4a22', 1.4); line(c, x + 2, 269, x + 5, 276, '#8a4a22', 1.4); }
      box(c, 306, 279, 68, 4, '#e8e0d0', 2); c.fillStyle = 'rgba(210,235,255,.14)'; c.strokeStyle = 'rgba(230,245,255,.65)'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(308, 279); c.bezierCurveTo(308, 240, 372, 240, 372, 279); c.fill(); c.stroke(); dot(c, 340, 249, 3.500, '#c99a5a');
    },
    top(c, t) {
      mug(c, 100, 280, '#f5ecdf', '#b9a58e'); steam(c, 107, 251, t + 2);
      cat(c, 410, 280, t, '#2a1a18', 'rgba(255,195,120,.85)'); plant(c, 66, 280, t, 0.8);
      rays(c, 290, 40, t); listener(c, 236, 266, t, { aura:'255,170,80', scarf:'#d8433f',  bpm:90, top:'#d8d2c4', rim:'rgba(255,200,130,.95)', phones:'#7a8cf0', seat:'#7a3a3a', wind:1 }); table(c, 305, '#a0673f', '#33201a', '#f0bd8a'); petals(c, t, 8, 15, '#ffd9a8'); sparkles(c, t, 8, 94, 200);
      many(26, 71, (a, b, s, i) => glow(c, a * 480 + Math.sin(t * 0.3 + i) * 10, 40 + ((b * 230 - t * (2 + s * 4)) % 230 + 230) % 230, 3 + s * 5, '255,220,160', 0.2 + 0.2 * Math.sin(t + i)));
    } },

  snow:{ name:'Snowy cabin', line:308, floor:'#b9c8ea',
    back(c) { plate(c, 'lofi_snow.jpg', -34, 0, 548, 308); },
    fore(c) {
      smoothHill(c, 280, 6, 70, 10, lin(c, 0, 250, 0, 330, ['#e4ecff','#b9c8ea']));
      
      // the cabin
      box(c, 214, 218, 130, 72, '#4a2a22'); for (let y = 220; y < 290; y += 9) { box(c, 212, y, 134, 7, lin(c, 0, y, 0, y + 7, ['#7a4a34','#452418']), 3.500); dot(c, 214, y + 3.500, 3.500, '#a8704a'); dot(c, 344, y + 3.500, 3.500, '#a8704a'); }
      box(c, 312, 162, 17, 42, lin(c, 312, 0, 329, 0, ['#6a3c34','#2e1a18'])); box(c, 309, 159, 23, 6, '#eef3ff', 3);
      poly(c, [[196, 224], [279, 166], [362, 224]], '#3a211c'); poly(c, [[194, 222], [279, 160], [364, 222], [352, 224], [279, 174], [206, 224]], '#eef3ff');
      for (let x = 208; x < 352; x += 11) { const y = x < 279 ? 224 - (x - 206) * 0.69 : 174 + (x - 279) * 0.69; poly(c, [[x - 2, y], [x + 2, y], [x, y + 6 + (x * 7) % 8]], '#cfe2ff'); }
      dot(c, 279, 196, 9, '#2a1812'); dot(c, 279, 196, 7, '#ffd58a'); line(c, 279, 189, 279, 203, '#4a2a22', 1.4); line(c, 272, 196, 286, 196, '#4a2a22', 1.4);
      for (const x of [226, 306]) { box(c, x - 2, 232, 32, 32, '#2a1812', 3); box(c, x, 234, 28, 28, lin(c, 0, 234, 0, 262, ['#fff0b8','#ffab4a']), 2); line(c, x + 14, 234, x + 14, 262, '#4a2a22', 2); line(c, x, 248, x + 28, 248, '#4a2a22', 2); box(c, x - 3, 262, 34, 5, '#eef3ff', 2.500); }
      box(c, 266, 244, 27, 46, lin(c, 266, 0, 293, 0, ['#5a3422','#2a1812']), [13, 13, 0, 0]); dot(c, 287, 270, 2, '#e6b85c');
      poly(c, [[266, 290], [293, 290], [326, 336], [224, 336]], 'rgba(255,200,130,.28)');
      smoothHill(c, 298, 6, 95, 200, lin(c, 0, 292, 0, 340, ['rgba(238,244,255,.55)','#c3d2f0']));
      dot(c, 176, 289, 14, '#f4f8ff'); dot(c, 176, 270, 10, '#f4f8ff'); dot(c, 176, 256, 7, '#f4f8ff'); box(c, 169, 262, 15, 4, '#c9484f', 2); dot(c, 173.500, 255, 1.1, '#222'); dot(c, 178.500, 255, 1.1, '#222'); poly(c, [[176, 257], [185, 259], [176, 260]], '#f0913a');
    },
    top(c, t) {
      listener(c, 140, 286, t, { aura:'110,220,255',  bpm:62, top:'#27594a', sleeves:true, scarf:'#c8485c', rim:'rgba(200,225,255,.9)', phones:'#7fe0c0', seat:'#33508a', wind:3 }); smoothHill(c, 314, 4, 60, 40, lin(c, 0, 308, 0, 350, ['#e9f0ff', '#b9c8ea'])); sparkles(c, t, 14, 95, 280);
      const f = 0.5 + Math.sin(t * 9) * 0.03 + Math.sin(t * 5.3) * 0.03;
      for (const x of [240, 320]) glow(c, x, 248, 46, '255,170,80', f); glow(c, 279, 196, 24, '255,190,100', f); glow(c, 275, 306, 70, '255,160,70', 0.24);
      for (let i = 0; i < 7; i++) { const p = (t * 0.12 + i / 7) % 1; oval(c, 320 + Math.sin(p * 6 + i) * 7 + p * 34, 156 - p * 92, 4 + p * 13, 3.500 + p * 9, `rgba(205,215,240,${0.34 * (1 - p)})`); }
      for (let i = 0; i < 15; i++) { const x = 200 + i * 11.300, y = (x < 279 ? 226 - (x - 200) * 0.66 : 174 + (x - 279) * 0.66), rgb = ['255,90,100','255,200,90','100,230,150','120,190,255'][i % 4], k = 0.6 + 0.4 * Math.sin(t * 2.4 + i * 1.9); glow(c, x, y + 3, 8, rgb, 0.7 * k); dot(c, x, y + 3, 1.7, `rgb(${rgb})`); }
      for (const [n, speed, size, a, seed] of [[90, 13, 0.7, 0.55, 19], [55, 24, 1.4, 0.8, 37], [16, 42, 2.800, 0.5, 53]]) many(n, seed, (p, q, s, i) => dot(c, p * 480 + Math.sin(t * 0.8 + i) * (8 + size * 4), (q * 420 + t * speed * (0.8 + s * 0.5)) % 420, size * (0.7 + s * 0.6), `rgba(240,246,255,${a})`));
    } } };
// soft darkened corners and fine film grain, drawn over everything
const grain = (() => { const g = document.createElement('canvas'); g.width = g.height = 160; const c = g.getContext('2d'), img = c.createImageData(160, 160); for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 255; img.data.set([v, v, v, 14], i); } c.putImageData(img, 0, 0); return g; })();

function lofiView() {
  document.body.classList.add('lofi');
  const d = data(), card = $('#card');
  const canvas = el('canvas', { class:'lofiscene' }); card.prepend(canvas);
  let current = LOFI.find(v => v.key === d.version) || LOFI[0], ctx, engine, timer, playing = false, muted = false, scene, still;
  const level = () => muted ? 0 : (d.volume ?? 0.6), ambLevel = () => d.ambience ?? 0.5;
  function stopSound() { clearInterval(timer); ctx?.close(); ctx = engine = null; }
  function startSound() {
    stopSound(); ctx = new AudioContext(); engine = lofiEngine(ctx, current); engine.volume(level()); engine.ambience(ambLevel());
    const fill = () => engine.schedule(ctx.currentTime + 1.6);   // queued well ahead so a busy PC doesn't cause gaps
    fill(); timer = setInterval(fill, 250);
  }
  const title = el('div', { class:'ltitle' }), mood = el('div', { class:'dim' });
  const btn = (name, label, fn) => el('button', { title:label, onclick:fn }, icon(name));
  const play = btn('play', 'Play / pause', () => { playing = !playing; playing ? startSound() : stopSound(); show(); }); play.className = 'main';
  const mute = btn('volume', 'Mute', () => { muted = !muted; engine?.volume(level()); show(); });
  const choose = v => { current = v; d.version = v.key; commit(); if (playing) startSound(); show(); };
  const skip = by => choose(LOFI[(LOFI.indexOf(current) + by + LOFI.length) % LOFI.length]);
  const slider = (label, value, fn) => { const s = el('input', { type:'range', min:0, max:1, step:0.02, value, title:label, oninput:() => fn(+s.value) }); return el('label', {}, label, s); };
  const chips = LOFI.map(v => el('button', { class:'chip', onclick:() => { playing = true; choose(v); startSound(); show(); } }, v.name));
  const pickScene = el('select', { class:'looks', title:'Background', onchange:() => { d.scene = pickScene.value; commit(); paintBack(); } },
    el('option', { value:'' }, 'Background: match the music'), ...Object.entries(SCENES).map(([k, s]) => el('option', { value:k }, 'Background: ' + s.name)));
  pickScene.value = SCENES[d.scene] ? d.scene : '';
  let deck;
  const fullBtn = btn('full', 'Full screen', () => full(!document.body.classList.contains('full')));
  async function full(on) {
    const is = await api.fullscreen(id, on); document.body.classList.toggle('full', is);
    fullBtn.replaceChildren(icon(is ? 'shrink' : 'full'));
  }
  function show() {
    title.textContent = current.name; mood.textContent = (playing ? 'Playing · ' : '') + current.mood;
    play.replaceChildren(icon(playing ? 'pause' : 'play'));
    mute.replaceChildren(icon(muted ? 'muted' : 'volume')); mute.title = muted ? 'Unmute' : 'Mute';
    chips.forEach((c, i) => c.classList.toggle('on', LOFI[i] === current));
    paintBack();
  }
  function paintBack() {
    const key = SCENES[d.scene] ? d.scene : current.key; if (scene !== key) { scene = key; still = null; }
    paint(performance.now() / 1000);
  }
  function inked(art, px) {   // only solid shapes get a line, so glows and glass stay soft
    const solid = document.createElement('canvas'); solid.width = art.width; solid.height = art.height;
    const s = solid.getContext('2d'); s.drawImage(art, 0, 0);
    const img = s.getImageData(0, 0, solid.width, solid.height);
    for (let i = 0; i < img.data.length; i += 4) { const a = img.data[i + 3] > 170 ? 255 : 0; img.data[i] = 33; img.data[i + 1] = 20; img.data[i + 2] = 58; img.data[i + 3] = a; }
    s.putImageData(img, 0, 0);
    const out = document.createElement('canvas'); out.width = art.width; out.height = art.height;
    const o = out.getContext('2d');
    for (const [x, y] of [[1,0],[-1,0],[0,1],[0,-1]]) o.drawImage(solid, x * px, y * px);
    o.drawImage(art, 0, 0); return out;
  }
  // the parts that never move are drawn once per size, at the screen's real resolution
  function cache(w, h, top) {
    const S = SCENES[scene], base = S.line || 290, k = Math.max(w / 480, top / base), at = [k, 0, 0, k, (w - 480 * k) / 2, top - base * k];
    const layer = draw => { const n = document.createElement('canvas'); n.width = w; n.height = h; const c = n.getContext('2d'); c.setTransform(...at); draw(c); return n; };
    const back = layer(c => { box(c, 0, 0, 480, 900, S.floor); S.back(c); });
    const lamps = flicker;
    const fore = S.fore && inked(layer(S.fore), Math.max(1, Math.round(k * 1.3)));
    const shade = layer(c => {
      c.setTransform(1, 0, 0, 1, 0, 0);
      const g = c.createRadialGradient(w / 2, top * 0.55, Math.min(w, h) * 0.3, w / 2, top * 0.55, Math.max(w, h) * 0.85); g.addColorStop(0, 'transparent'); g.addColorStop(1, 'rgba(4,2,12,.55)');
      c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = c.createPattern(grain, 'repeat'); c.fillRect(0, 0, w, h);
    });
    return { key:`${platesReady} ${scene} ${w} ${h} ${top}`, at, back, fore, shade, lamps };
  }
  function paint(t) {
    if (!scene || !deck.isConnected) return;
    const r = devicePixelRatio || 1, w = Math.round(canvas.clientWidth * r), h = Math.round(canvas.clientHeight * r);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    // keep the foreground (ledge, cat, mug) just above the control deck, whatever the widget's size
    const top = Math.round(Math.max(120, deck.offsetTop + deck.offsetParent.offsetTop - canvas.offsetTop) * r);
    if (still?.key !== `${platesReady} ${scene} ${w} ${h} ${top}`) still = cache(w, h, top);
    const c = canvas.getContext('2d'), S = SCENES[scene];
    flicker = still.lamps;
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(still.back, 0, 0);
    c.setTransform(...still.at); S.live?.(c, t);
    if (still.fore) { c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(still.fore, 0, 0); c.setTransform(...still.at); }
    S.top?.(c, t);
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(still.shade, 0, 0);
  }
  let drawn = 0;
  const frame = now => { if (now - drawn > 32 && !document.hidden && !document.body.classList.contains('still')) { drawn = now; paint(now / 1000); } requestAnimationFrame(frame); };
  new ResizeObserver(() => paint(performance.now() / 1000)).observe(canvas);
  document.onkeydown = e => { if (e.key === 'Escape' && document.body.classList.contains('full')) full(false); if (e.key === ' ' && e.target === document.body) { e.preventDefault(); play.click(); } };
  body.append(el('div', { class:'lofigap' }), deck = el('div', { class:'lofideck' }, title, mood,
    el('div', { class:'controls' }, mute, btn('prev', 'Previous version', () => skip(-1)), play, btn('next', 'Next version', () => skip(1)), fullBtn),
    el('div', { class:'sliders' }, slider('Music', d.volume ?? 0.6, x => { d.volume = x; muted = false; engine?.volume(x); commit(); show(); }),
      slider('Ambience', ambLevel(), x => { d.ambience = x; engine?.ambience(x); commit(); })),
    el('div', { class:'chips' }, ...chips), pickScene));
  api.onLofi(c => { if (c === 'toggle') play.click(); if (c === 'next') skip(1); if (c === 'prev') skip(-1); if (c === 'mute') mute.click(); if (c === 'up' || c === 'down') { d.volume = Math.min(1, Math.max(0, level() + (c === 'up' ? .08 : -.08))); muted = false; engine?.volume(d.volume); commit(); } });
  let idle;
  document.onmousemove = () => { clearTimeout(idle); document.body.classList.remove('idle'); idle = setTimeout(() => document.body.classList.add('idle'), 4000); };
  show(); requestAnimationFrame(frame);
}
