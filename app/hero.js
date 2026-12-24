// The lofi listener: our own original storm-fighter, drawn in hard-edged action-anime style.
// Uses P, shape, lin, glow, line, INK, many and sparkle from lofi.js.
const HAIR = { dark:'#1d1550', base:'#3a2a96', lit:'#6d57e0', tip:'#ff4f9d' };
function jag(points, bow = 0.12) {   // closed shape through sharp points, every edge slightly bowed
  const p = new Path2D(); p.moveTo(...points[0]);
  for (let i = 1; i <= points.length; i++) { const a = points[i - 1], b = points[i % points.length], k = bow * (i % 2 ? -1.25 : 0.95);   // one edge bulges and one cuts in, so each lock curves like a blade
    p.quadraticCurveTo((a[0] + b[0]) / 2 + (b[1] - a[1]) * k, (a[1] + b[1]) / 2 - (b[0] - a[0]) * k, b[0], b[1]); }
  p.closePath(); return p;
}
function cel(c, path, base, shadow, width = 3.4, paint) { c.fillStyle = base; c.fill(path); c.save(); c.clip(path); shadow?.(c); c.restore(); c.strokeStyle = INK; c.lineWidth = width; c.lineJoin = 'miter'; c.miterLimit = 4; c.stroke(path); }
function auraFlames(c, t, power, rgb) {
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let L = 0; L < 3; L++) {
    const g = c.createLinearGradient(0, 230, 0, -190); g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(0.35, `rgba(${rgb},${(0.20 + L * 0.12) * power})`); g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g; const k = 1.22 - L * 0.16, n = 15; c.beginPath(); c.moveTo(-150 * k, 240);
    for (let i = 0; i <= n; i++) { const u = i / n, x = (-150 + 300 * u) * k, mid = Math.sin(u * Math.PI), h = 60 + 250 * Math.pow(mid, 0.7), f = Math.sin(t * (5 + L) + i * 2.4 + L) * 16 + Math.sin(t * 9 + i * 5) * 8;
      c.quadraticCurveTo(x - 12 * k, 190 - h * k * 0.72, x + (u - 0.5) * 26, 190 - h * k - f); c.quadraticCurveTo(x + 6, 200 - h * k * 0.7, x + 13 * k, 200 - h * k * 0.62); }
    c.lineTo(150 * k, 240); c.fill();
  }
  c.restore();
}
function bolt(c, x, y, a, len, t, seed) { const r = seeded(seed + Math.floor(t * 9) * 13 + 1); c.beginPath(); c.moveTo(x, y); for (let i = 0; i < 5; i++) { a += (r() - 0.5) * 1.9; x += Math.cos(a) * len / 5; y += Math.sin(a) * len / 5; c.lineTo(x, y); } c.stroke(); }
function listener(c, x, y, t, o) {
  const beat = Math.sin(t * Math.PI * (o.bpm || 76) / 60), nod = beat * 0.02, w = Math.sin(t * 1.5) * (o.wind ?? 2), w2 = Math.sin(t * 1.5 + 0.9) * (o.wind ?? 2), b = Math.sin(t * 1.7) * 1.6;
  const skin = '#f0b48c', skin2 = '#c97f62', cloth = o.top, power = o.power ?? 0.8, rgb = o.aura || '170,90,255';
  const S = (d, fill) => { c.fillStyle = fill; c.fill(P(d)); }, L = (d, col = INK, wd = 2.4) => { c.strokeStyle = col; c.lineWidth = wd; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(P(d)); };
  c.save(); c.translate(x, y - 78); c.scale(0.5, 0.5);
  auraFlames(c, t, power, rgb);
  glow(c, 0, 40, 210, rgb, 0.28 * power);

  // ---- hair behind the head: one long mane blown to the side, tied low ----
  const tip = (x, y, k = 1) => [x + w * 2.2 * k, y + w2 * 1.2 * k];
  const mane = jag([[44, -34], tip(66, -82, .5), [24, -66], tip(30, -122, .7), [-10, -80], tip(-46, -136), [-40, -76], tip(-112, -112), [-64, -56], tip(-146, -62, 1.3), [-70, -26], tip(-150, -4, 1.4), [-66, 6], tip(-126, 50, 1.4), [-40, 40]], 0.13);
  const hairFill = lin(c, -130, -40, 60, 10, [[0, HAIR.tip], [0.24, '#c03fb8'], [0.42, HAIR.base], [1, HAIR.dark]]);
  cel(c, mane, hairFill, k => { k.fillStyle = 'rgba(14,8,50,.45)'; k.fill(jag([[40, 40], [36, -30], [-20, -60], [-100, -40 + w], [-60, -18], [-110, 14 + w], [-40, 50]], 0.1)); L(`M-30 -84Q-60 -104 ${-88 + w * 2} -106M-56 -44Q-90 -60 ${-122 + w * 2} -60M-62 -10Q-96 -14 ${-128 + w * 3} -6`, 'rgba(255,190,240,.75)', 3); });
  // scarf tails fly with the hair
  for (const [dy, len, k] of [[0, 1, 1], [16, .8, 1.5]]) cel(c, P(`M-30 ${72 + dy}C-70 ${60 + dy + w * 2} -100 ${84 + dy + w * 4} ${-158 * len} ${66 + dy + w * 7 * k}L${-146 * len} ${92 + dy + w * 7 * k}C-104 ${104 + dy + w * 4} -70 ${84 + dy + w * 2} -26 ${92 + dy}Z`), o.scarf || '#e23b5a', k2 => S(`M-20 ${86 + dy}C-70 ${76 + dy + w * 2} -100 ${98 + dy + w * 4} -170 ${84 + dy + w * 7 * k}L-170 120L-20 120Z`, 'rgba(60,0,50,.38)'), 3);

  // ---- body ----
  // back trapezius and neck
  cel(c, P(`M-24 40L-22 ${74 + b}C-44 ${86 + b} -70 ${92 + b} -84 ${98 + b}L84 ${98 + b}C70 ${92 + b} 46 ${86 + b} 26 ${74 + b}L26 36Z`), skin, () => { S('M-40 30L-40 110L-2 110C-8 84 -8 70 26 60L26 30Z', skin2); });
  L(`M-14 ${80 + b}Q-2 ${92 + b} 4 ${104 + b}M22 ${78 + b}Q14 ${92 + b} 10 ${104 + b}`, '#8f4a44', 2.4);
  // sleeveless fighting coat over a bare chest
  const torso = P(`M-84 ${98 + b}C-92 130 -84 180 -74 236L78 236C88 180 94 130 84 ${98 + b}C50 ${84 + b} -50 ${84 + b} -84 ${98 + b}Z`);
  cel(c, torso, cloth, () => {
    S(`M-26 ${84 + b}L8 176L40 ${84 + b}Z`, skin); S(`M-26 ${84 + b}L8 176L6 ${112 + b}Q-8 ${100 + b} -10 ${84 + b}Z`, skin2);
    L(`M7 ${116 + b}L8 160M-12 ${128 + b}Q0 ${140 + b} 7 ${132 + b}Q18 ${140 + b} 28 ${126 + b}`, '#8f4a44', 2.4);
    S('M-110 80L-52 80C-60 140 -52 190 -30 240L-110 240Z', 'rgba(10,4,40,.42)');
    L(`M78 ${104 + b}C86 140 80 190 72 236`, o.rim, 9);
  });
  // stand-up collar with a bright lining
  cel(c, P(`M-30 ${58 + b}C-50 ${64 + b} -60 ${80 + b} -62 ${96 + b}L-34 ${116 + b}L6 178L-2 ${120 + b}C-22 ${104 + b} -28 ${84 + b} -30 ${58 + b}Z`), cloth, () => { S(`M-30 ${50 + b}L-28 ${92 + b}L4 180L14 180L4 100Z`, o.trim || '#ffd25c'); S('M-70 50L-46 60L-40 130L-70 130Z', 'rgba(10,4,40,.35)'); }, 3);
  cel(c, P(`M34 ${56 + b}C54 ${64 + b} 62 ${80 + b} 64 ${96 + b}L44 ${116 + b}L10 178L20 ${120 + b}C32 ${104 + b} 34 ${84 + b} 34 ${56 + b}Z`), cloth, () => { S(`M34 ${46 + b}L33 ${92 + b}L10 180L2 180L18 100Z`, o.trim || '#ffd25c'); }, 3);
  // scarf wrapped round the neck, under the collar
  cel(c, P(`M-34 ${64 + b}C-14 ${82 + b} 18 ${84 + b} 38 ${62 + b}L42 ${80 + b}C20 ${104 + b} -18 ${102 + b} -40 ${82 + b}Z`), o.scarf || '#e23b5a', () => { S(`M-44 ${76 + b}C-14 ${96 + b} 16 ${98 + b} 46 ${74 + b}L46 110L-44 110Z`, 'rgba(60,0,50,.38)'); L(`M-22 ${76 + b}Q-10 ${86 + b} 4 ${86 + b}M22 ${76 + b}Q14 ${86 + b} 4 ${92 + b}`, 'rgba(60,0,50,.6)', 2); }, 3);
  // ---- arms: heavy shoulders, folded forearms with wraps ----
  const lit = () => 0;
  cel(c, P(`M-78 ${94 + b}C-110 ${88 + b} -132 ${106 + b} -132 136C-138 160 -138 186 -124 206C-112 222 -92 220 -80 208C-72 190 -72 160 -70 140C-68 122 -68 106 -78 ${94 + b}Z`), skin, () => { S(`M-150 80L-104 84C-122 110 -100 128 -112 150C-124 172 -112 196 -84 226L-150 226Z`, skin2); L(`M-108 ${132 + b * .5}Q-94 146 -78 138M-114 184Q-108 170 -110 156`, '#8f4a44', 2.6); });
  cel(c, P(`M80 ${94 + b}C112 ${88 + b} 134 ${106 + b} 134 136C140 160 140 186 126 206C114 222 94 220 82 208C74 190 74 160 72 140C70 122 70 106 80 ${94 + b}Z`), skin, () => { S('M60 90L84 100C78 130 96 140 88 160C82 180 92 200 104 226L60 226Z', skin2); L(`M126 ${108 + b}C136 124 128 142 134 160C136 178 132 194 124 204`, o.rim, 6); L('M80 140Q96 150 112 134M118 184Q112 172 114 158', '#8f4a44', 2.6); });
  // far forearm, hand gripping the biceps
  cel(c, P('M-122 196C-100 176 -60 172 -10 176L64 166C80 160 92 160 98 168C104 178 100 188 90 192L20 212C-40 222 -100 232 -122 214Z'), skin, () => { S('M-130 210C-60 214 0 204 100 180L100 240L-130 240Z', skin2); });
  cel(c, P('M-70 175C-40 170 0 172 34 169L42 203C0 216 -44 222 -64 222Z'), '#efe7dc', () => { S('M-80 206C-40 208 0 202 46 190L46 230L-80 230Z', '#b5a6b4'); L('M-52 173L-44 220M-28 172L-20 218M-4 172L4 212M18 170L26 206', '#8d7e92', 2.4); }, 3);
  L('M72 166L82 182M82 163L92 178M62 168L71 186', INK, 2.4);
  // near forearm across the front
  cel(c, P('M126 192C108 182 70 190 30 200L-52 196C-70 194 -82 200 -82 212C-82 224 -70 230 -56 230L40 242C90 246 122 236 130 218Z'), skin, () => { S('M140 216C90 226 40 226 -90 216L-90 250L140 250Z', skin2); L('M124 194C110 186 80 192 40 201', o.rim, 5); });
  cel(c, P('M84 190C62 192 30 200 0 199L-6 236C30 242 60 244 88 241Z'), '#efe7dc', () => { S('M100 216C60 222 20 222 -10 218L-10 250L100 250Z', '#b5a6b4'); L('M68 192L62 243M44 196L38 242M20 199L14 239', '#8d7e92', 2.4); }, 3);

  // ---- head ----
  c.translate(4, 62 + b); c.rotate(nod); c.translate(-4, -62);
  const face = P('M-41 -24C-43 2 -40 20 -33 33L-7 59Q4 67 15 60L36 37C44 22 47 2 43 -24C30 -56 -30 -56 -41 -24Z');
  cel(c, P('M-36 -2C-48 -8 -52 6 -47 18C-44 28 -36 30 -33 24Z'), skin, () => S('M-60 -10L-40 -10L-36 40L-60 40Z', skin2), 3);
  cel(c, face, skin, () => {
    S('M-50 -60L60 -60L60 -14L44 -2L36 -14L20 0L6 -12L-8 4L-22 -8L-30 14L-26 34L-2 62L-50 62Z', skin2);
    S('M-4 56Q6 50 22 48L14 64Z', skin2); L('M41 -14C44 6 42 22 35 36', o.rim, 5);
  });
  // eyes: narrow and sharp under heavy brows
  const blink = (t % 5.3) > 5.15 ? 0.12 : 1;
  for (const [d, cx, cy, r] of [['M-25 5L3 12L1 21Q-9 25 -20 18Z', -8, 14, 6.4], ['M17 12L40 4L37 17Q28 24 19 21Z', 27, 13, 6]]) {
    c.save(); c.translate(0, 14); c.scale(1, blink); c.translate(0, -14);
    const eye = P(d); c.fillStyle = '#fff'; c.fill(eye); c.save(); c.clip(eye);
    dot(c, cx, cy, r, o.eyes || '#19c8c0'); dot(c, cx, cy - 2, r * 0.95, 'rgba(0,30,60,.45)'); dot(c, cx, cy, r * 0.45, '#0a0620'); dot(c, cx + 2.4, cy - 2, 1.9, '#fff'); c.restore(); c.restore();
  }
  c.fillStyle = INK; c.fill(P('M-28 3L4 10.500L4 15.500L-22 9.500Z')); c.fill(P('M16 10.500L43 1.500L38.500 8L17 15.500Z'));
  c.fill(P('M-31 -9L-26 -15L5 1L4 8Z')); c.fill(P('M14 7L14 0L42 -17L45 -10Z'));
  L('M-19 19Q-10 25 -1 22M20 22Q28 25 36 18', '#8f4a44', 1.8);
  L('M12 14L16 31L9 34', INK, 2.4); L('M-6 46Q8 50 24 41', INK, 3); L('M24 41L28 37M2 55Q8 57 13 54', INK, 2);
  L('M-30 26L-16 36M-26 36L-19 27', '#b2504e', 2.6);   // old scar
  c.save(); c.globalAlpha = .9; dot(c, 48, 22, 2.6, '#ffd98a'); c.restore();
  // fringe: long blades swept across the brow, shaved line at the side
  const front = jag([[-46, 4], tip(-60, 34, .5), [-42, -14], tip(-34, 20, .3), [-24, -20], tip(-6, 8, .25), [2, -26], tip(24, 2, .25), [28, -26], tip(56, 10, .4), [48, -30], tip(76, -34, .6), [40, -56], tip(48, -98, .7), [2, -72], tip(-22, -116, .9), [-34, -64], tip(-78, -72, 1), [-52, -30]], 0.12);
  cel(c, front, lin(c, -50, 20, 60, -80, [[0, '#2a1d78'], [0.55, HAIR.base], [0.85, HAIR.lit], [1, HAIR.tip]]), () => {
    c.fillStyle = 'rgba(14,8,50,.42)'; c.fill(jag([[-60, 40], [-44, -30], [-10, -34], [30, -38], [70, -20], [60, 30], [20, 20], [-20, 26]], 0.05));
    c.fillStyle = 'rgba(190,170,255,.85)'; c.fill(jag([[-34, -44], [-20, -52], [-12, -40], [0, -56], [10, -42], [22, -56], [30, -42], [40, -48], [34, -58], [0, -66], [-30, -56]], 0.08));
    L(`M8 -74Q20 -88 ${40 + w} -90M-26 -70Q-30 -90 ${-24 + w * 2} -104M-44 -58Q-56 -68 ${-68 + w * 2} -68`, 'rgba(255,200,240,.8)', 2.6);
  });
  // headphones
  c.lineCap = 'butt'; for (const [col, wd] of [[INK, 15], [o.phones || '#ffd25c', 9.5]]) { c.strokeStyle = col; c.lineWidth = wd; c.stroke(P('M-49 4C-60 -84 58 -88 50 0')); } L('M-46 -26C-40 -74 30 -80 45 -34', 'rgba(255,255,255,.55)', 2.4);
  cel(c, P('M-62 -8C-62 -20 -40 -22 -38 -8L-37 22C-37 36 -60 36 -62 22Z'), o.phones || '#ffd25c', () => S('M-70 -30L-54 -30L-52 40L-70 40Z', 'rgba(60,10,70,.4)'), 3.2);
  c.save(); c.globalCompositeOperation = 'lighter'; c.restore(); c.fillStyle = `rgba(${rgb},${0.7 + 0.3 * beat})`; c.beginPath(); c.ellipse(-49, 7, 4.5, 11, 0, 0, 7); c.fill();
  cel(c, P('M44 -8C46 -16 58 -14 58 -4L57 20C56 30 46 30 44 22Z'), o.phones || '#ffd25c', null, 3.2);
  c.restore();
  // crackling energy
  c.save(); c.translate(x, y - 78); c.scale(0.5, 0.5); c.globalCompositeOperation = 'lighter'; c.lineJoin = 'round';
  for (let i = 0; i < 4; i++) if (Math.sin(t * (1.7 + i * .6) + i * 2) > 0.35) { const a = [-2.6, -0.5, 2.9, 0.3][i], q = [[-120, 60], [120, 70], [-60, -90], [70, -60]][i]; c.strokeStyle = `rgba(${rgb},.55)`; c.lineWidth = 7; bolt(c, ...q, a, 80, t, i * 31 + 5); c.strokeStyle = 'rgba(255,245,255,.95)'; c.lineWidth = 2.2; bolt(c, ...q, a, 80, t, i * 31 + 5); }
  many(16, 77, (p, q, s, i) => { const u = (q + t * (0.18 + s * 0.2)) % 1; dot(c, (p - 0.5) * 320 + Math.sin(t * 2 + i) * 10, 220 - u * 380, (1 + s * 2.6) * (1 - u), `rgba(${rgb},${0.9 * (1 - u) * power})`); });
  c.restore();
}
