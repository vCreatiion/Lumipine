// Reads the real, full-size icon out of Windows programs (.exe, .dll) and .ico files. Read-only.
const fs = require('fs');
function best(entries) { return entries.sort((a, b) => (b.w * b.w * 100 + b.bits) - (a.w * a.w * 100 + a.bits))[0]; }
// one icon picture -> { png } or { w, h, bgra } (premultiplied, top row first)
function decode(b) {
  if (b.length > 8 && b.readUInt32BE(0) === 0x89504e47) return { png:b };
  if (b.length < 40 || b.readUInt32LE(0) < 40) return null;
  const head = b.readUInt32LE(0), w = b.readInt32LE(4), h = Math.abs(b.readInt32LE(8)) >> 1, bits = b.readUInt16LE(14);
  if (w < 1 || h < 1 || w > 512 || h > 512 || ![4, 8, 24, 32].includes(bits)) return null;
  const colors = bits <= 8 ? (b.readUInt32LE(32) || 1 << bits) : 0, pal = head, px = head + colors * 4, row = ((w * bits + 31) >> 5) << 2, mrow = ((w + 31) >> 5) << 2, mask = px + row * h;
  if (px + row * h > b.length) return null;
  const out = Buffer.alloc(w * h * 4); let seen = false;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = px + (h - 1 - y) * row, o = (y * w + x) * 4; let c;
    if (bits === 32) { c = [b[s + x * 4], b[s + x * 4 + 1], b[s + x * 4 + 2], b[s + x * 4 + 3]]; if (c[3]) seen = true; }
    else if (bits === 24) c = [b[s + x * 3], b[s + x * 3 + 1], b[s + x * 3 + 2], 255];
    else { const i = bits === 8 ? b[s + x] : (b[s + (x >> 1)] >> (x & 1 ? 0 : 4)) & 15; c = [b[pal + i * 4], b[pal + i * 4 + 1], b[pal + i * 4 + 2], 255]; }
    out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = c[3];
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {   // older icons keep transparency in a separate mask
    const o = (y * w + x) * 4; if (bits !== 32 || !seen) { const m = mask + (h - 1 - y) * mrow + (x >> 3); out[o + 3] = m < b.length && b[m] >> (7 - (x & 7)) & 1 ? 0 : 255; }
    const a = out[o + 3]; if (a < 255) for (let k = 0; k < 3; k++) out[o + k] = out[o + k] * a / 255;
  }
  return { w, h, bgra:out };
}
function fromIco(b) {
  if (b.length < 22 || b.readUInt32LE(0) !== 0x10000) return null;
  const list = []; for (let i = 0; i < Math.min(40, b.readUInt16LE(4)); i++) { const o = 6 + i * 16; if (o + 16 > b.length) break; list.push({ w:b[o] || 256, bits:b.readUInt16LE(o + 6), size:b.readUInt32LE(o + 8), at:b.readUInt32LE(o + 12) }); }
  while (list.length) { const e = best(list); const d = decode(b.subarray(e.at, e.at + e.size)); if (d) return d; list.splice(list.indexOf(e), 1); } return null;
}
// index: 0, 1, 2… = the nth icon; negative = the icon with that resource number (how shortcuts point at icons)
function fromProgram(file, index = 0) {
  const fd = fs.openSync(file, 'r');
  try {
    const read = (at, n) => { const b = Buffer.alloc(n); return b.subarray(0, fs.readSync(fd, b, 0, n, at)); };
    const dos = read(0, 64); if (dos.toString('latin1', 0, 2) !== 'MZ') return null;
    const pe = dos.readUInt32LE(60), h = read(pe, 264); if (h.readUInt32LE(0) !== 0x4550) return null;
    const count = h.readUInt16LE(6), opt = h.readUInt16LE(20), plus = h.readUInt16LE(24) === 0x20b, rva = h.readUInt32LE(24 + (plus ? 112 : 96) + 16); if (!rva) return null;
    const table = read(pe + 24 + opt, count * 40), sections = Array.from({ length:count }, (_, i) => ({ va:table.readUInt32LE(i * 40 + 12), size:Math.max(table.readUInt32LE(i * 40 + 8), table.readUInt32LE(i * 40 + 16)), raw:table.readUInt32LE(i * 40 + 20) }));
    const at = v => { const s = sections.find(s => v >= s.va && v < s.va + s.size); if (!s) throw new Error('bad address'); return v - s.va + s.raw; }, root = at(rva);
    const list = off => { const d = read(root + off, 16), n = d.readUInt16LE(12) + d.readUInt16LE(14), e = read(root + off + 16, Math.min(n, 4000) * 8); return Array.from({ length:e.length >> 3 }, (_, i) => ({ id:e.readUInt32LE(i * 8), sub:e.readUInt32LE(i * 8 + 4) })); };
    const down = e => e.sub & 0x80000000 ? list(e.sub & 0x7fffffff) : [], leaf = e => { while (e.sub & 0x80000000) { e = down(e)[0]; if (!e) return null; } const d = read(root + e.sub, 16); return read(at(d.readUInt32LE(0)), Math.min(d.readUInt32LE(4), 4e6)); };
    const types = list(0), icons = down(types.find(t => t.id === 3) || { sub:0 }), groups = down(types.find(t => t.id === 14) || { sub:0 }); if (!groups.length) return null;
    const g = leaf((index < 0 ? groups.find(x => x.id === -index) : groups[index]) || groups[0]); if (!g) return null;
    const all = Array.from({ length:g.readUInt16LE(4) }, (_, i) => { const o = 6 + i * 14; return { w:g[o] || 256, bits:g.readUInt16LE(o + 6), id:g.readUInt16LE(o + 12) }; });
    while (all.length) { const e = best(all), r = icons.find(x => x.id === e.id), d = r && decode(leaf(r)); if (d) return d; all.splice(all.indexOf(e), 1); } return null;
  } finally { fs.closeSync(fd); }
}
const extract = (file, index) => { try { return /\.ico$/i.test(file) ? fromIco(fs.readFileSync(file)) : /\.(exe|dll|scr|cpl)$/i.test(file) ? fromProgram(file, index) : null; } catch { return null; } };
module.exports = { extract, fromIco };
