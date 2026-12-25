// Live effects: particles drawn on a canvas. Used in widgets, on the desktop, in previews and by Wallpaper Studio.
const FX = { particles:{ none:'None', snow:'Snow', petals:'Petals', leaves:'Leaves', rain:'Rain', fireflies:'Fireflies', stars:'Twinkling stars', bubbles:'Bubbles', embers:'Embers', orbs:'Light orbs' },
  border:{ none:'None', glow:'Soft glow', pulse:'Pulse', comet:'Comet', rainbow:'Rainbow' }, motion:{ none:'Still', float:'Float', breathe:'Breathe', tilt:'Tilt to mouse', shimmer:'Shimmer' } };
const FXK = {   // how many per 100,000 square pixels, then how one is made, moved and drawn
  snow:[26, p => { p.r = 1 + p.z * 2.6; p.vy = 14 + p.z * 26; p.sw = 12; }], petals:[9, p => { p.r = 4 + p.z * 5; p.vy = 16 + p.z * 22; p.vx = 10 + p.z * 12; p.sw = 18; }], leaves:[7, p => { p.r = 5 + p.z * 6; p.vy = 20 + p.z * 22; p.vx = -10; p.sw = 26; }],
  rain:[34, p => { p.r = 8 + p.z * 14; p.vy = 420 + p.z * 320; p.vx = -46; }], fireflies:[9, p => { p.r = 1.6 + p.z * 1.8; p.vx = 6 - p.z * 12; p.vy = -4 + p.z * 6; p.sw = 26; }], stars:[22, p => { p.r = .7 + p.z * p.z * 1.9; p.vy = 0; }],
  bubbles:[8, p => { p.r = 2 + p.z * 7; p.vy = -14 - p.z * 24; p.sw = 9; }], embers:[16, p => { p.r = .8 + p.z * 1.8; p.vy = -26 - p.z * 44; p.vx = 8; p.sw = 12; }], orbs:[2.4, p => { p.r = 16 + p.z * 38; p.vy = -4 - p.z * 5; p.vx = 4; p.sw = 20; }]
};
function fxScene(kind, w, h, amount = 1, seed = 1, scale = 1) {
  const def = FXK[kind]; if (!def) return null;
  let n = seed * 7919 + 13; const r = () => (n = (n * 16807) % 2147483647) / 2147483647;
  const area = w * h / scale / scale, count = Math.min(420, Math.max(4, Math.round(area / 1e5 * def[0] * amount)));
  const list = Array.from({ length:count }, () => { const p = { x:r() * w, y:r() * h, z:r(), a:r() * 6.283, q:r(), vx:0, vy:0, sw:0 }; def[1](p); for (const k of ['r','vx','vy','sw']) p[k] *= scale; return p; });
  return { kind, w, h, list };
}
function fxDraw(c, s, t, tone) {
  const { w, h, list, kind } = s, wrap = (v, m, pad) => ((v % (m + pad * 2)) + m + pad * 2) % (m + pad * 2) - pad;
  for (const p of list) {
    const pad = p.r * 2 + 10, x = wrap(p.x + p.vx * t + Math.sin(t * (.5 + p.q * .7) + p.a) * p.sw, w, pad), y = wrap(p.y + p.vy * t + (kind === 'fireflies' ? Math.cos(t * .6 + p.a * 2) * p.sw : 0), h, pad), blink = .5 + .5 * Math.sin(t * (1 + p.q * 2) + p.a);
    c.globalAlpha = 1;
    if (kind === 'snow') { c.fillStyle = c.strokeStyle = '#fff'; if (p.z > .86) { c.globalAlpha = .8; c.lineWidth = Math.max(.7, p.r * .2); c.save(); c.translate(x, y); c.rotate(p.a + t * (.2 + p.q * .4)); const L = p.r * 1.9; for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -L); c.moveTo(-L * .28, -L * .86); c.lineTo(0, -L * .56); c.lineTo(L * .28, -L * .86); c.stroke(); } c.restore(); } else { c.globalAlpha = (.35 + p.z * .5) * .28; c.beginPath(); c.arc(x, y, p.r * 1.9, 0, 7); c.fill(); c.globalAlpha = .35 + p.z * .55; c.beginPath(); c.arc(x, y, p.r * .9, 0, 7); c.fill(); } }
    else if (kind === 'rain') { c.strokeStyle = `rgba(190,220,255,${.16 + p.z * .28})`; c.lineWidth = Math.max(1, p.r * .06); c.beginPath(); c.moveTo(x, y); c.lineTo(x - p.r * .1, y + p.r); c.stroke(); }
    else if (kind === 'petals' || kind === 'leaves') { c.save(); c.translate(x, y); c.rotate(t * (.4 + p.q) + p.a); c.scale(1, .35 + .6 * Math.abs(Math.sin(t * (.8 + p.q) + p.a)));
      c.fillStyle = kind === 'petals' ? `hsla(${328 + p.q * 18} 90% ${76 + p.z * 12}% / ${.55 + p.z * .4})` : `hsla(${14 + p.q * 34} 78% ${44 + p.z * 14}% / ${.6 + p.z * .35})`;
      c.beginPath(); c.moveTo(0, -p.r); c.bezierCurveTo(p.r, -p.r * .8, p.r * .8, p.r * .6, 0, p.r); c.bezierCurveTo(-p.r * .8, p.r * .6, -p.r, -p.r * .8, 0, -p.r); c.fill(); if (kind === 'leaves') { c.strokeStyle = 'rgba(60,20,0,.35)'; c.lineWidth = p.r * .1; c.beginPath(); c.moveTo(0, -p.r * .8); c.lineTo(0, p.r * 1.3); c.stroke(); } c.restore(); }
    else if (kind === 'stars') { c.globalAlpha = .15 + blink * .85; c.fillStyle = '#fff'; const q = p.r * (1 + blink); c.beginPath(); if (p.z > .75) { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, d = i % 2 ? q * .5 : q * 2.4; c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } } else c.arc(x, y, q * .8, 0, 7); c.fill(); }
    else if (kind === 'bubbles') { c.strokeStyle = `rgba(210,245,255,${.3 + p.z * .35})`; c.lineWidth = Math.max(.8, p.r * .13); c.beginPath(); c.arc(x, y, p.r, 0, 7); c.stroke(); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.arc(x - p.r * .35, y - p.r * .35, p.r * .2, 0, 7); c.fill(); }
    else {   // soft lights: fireflies, embers, orbs
      const rgb = kind === 'embers' ? `255,${120 + p.q * 90 | 0},50` : kind === 'fireflies' ? '225,255,140' : tone, R = kind === 'orbs' ? p.r : p.r * 5, a = kind === 'orbs' ? .10 + blink * .13 : (.25 + blink * .7) * (kind === 'embers' ? Math.min(1, y / h * 1.5) : 1);
      c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(kind === 'orbs' ? .8 : .25, `rgba(${rgb},${a * (kind === 'orbs' ? .55 : .35)})`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(x - R, y - R, R * 2, R * 2);
      if (kind !== 'orbs') { c.fillStyle = `rgba(255,250,225,${a})`; c.beginPath(); c.arc(x, y, p.r * .8, 0, 7); c.fill(); } c.globalCompositeOperation = 'source-over'; }
  }
  c.globalAlpha = 1;
}
const toneRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(',');
// keeps one canvas moving at a relaxed 30 frames a second; call set() when anything changes
function fxCanvas(canvas) {
  let now = { particles:'none' }, scene, last = 0, raf = 0, tone = '255,255,255', clock = 0, key = '';
  function size() { const r = Math.min(1.5, devicePixelRatio || 1), w = Math.round(canvas.clientWidth * r), h = Math.round(canvas.clientHeight * r); const k = `${w} ${h} ${now.particles} ${now.amount}`; if (k === key) return; key = k; canvas.width = w; canvas.height = h; scene = w && h ? fxScene(now.particles, w, h, now.amount, 1 + w % 97, r) : null; }
  function frame(t) { if (document.body.classList.contains('nap')) { raf = 0; return; } raf = requestAnimationFrame(frame); const gap = t - last; if (gap < 31 || document.hidden) return; last = t; clock += Math.min(gap, 100) / 1000 * (now.speed || 1); if (!scene) return; const c = canvas.getContext('2d'); c.clearRect(0, 0, canvas.width, canvas.height); fxDraw(c, scene, clock, tone); }
  new ResizeObserver(() => now.particles !== 'none' && size()).observe(canvas);
  addEventListener('fxwake', () => { if (!canvas.hidden && now.particles !== 'none' && !raf) { last = 0; raf = requestAnimationFrame(frame); } });
  return { set(fx = {}, accent = '#ffffff', still = false) {
    now = { particles:'none', amount:1, speed:1, ...fx }; tone = toneRgb(accent); const on = FXK[now.particles] && !still; canvas.hidden = !on;
    if (on) { size(); if (!raf) raf = requestAnimationFrame(frame); } else { cancelAnimationFrame(raf); raf = 0; }
  } };
}
