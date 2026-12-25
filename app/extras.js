// Back buttons. Windows' normal controller input leaves them out, so this reads the controller's own raw reports (or a key the button is set to send).
// Each back button is learned once by pressing it, and remembered per controller model. Nothing is opened unless back buttons are in use.
const win = require('./winapi'), SLOTS = ['bl','br','bl2','br2']; let hid = null, keyAt = null, D; const init = d => { D = d; };
const lib = () => { if (hid !== null) return hid; hid = false; if (process.platform === 'win32') try { hid = require('./vendor/node-hid/HID-win32-x64.node'); } catch (e) { console.error('raw controllers', e.message); } return hid; };
const keys = () => { if (keyAt !== null) return keyAt; keyAt = false; if (win.ok()) try { keyAt = require('./vendor/koffi/src/koffi/index.cjs').load('user32.dll').func('int16 __stdcall GetAsyncKeyState(int k)'); } catch {} return keyAt; }, down = vk => !!keys() && (keyAt(vk) & 0x8000) !== 0;
const VK = []; for (let i = 8; i <= 0xFE; i++) if (![0x10, 0x11, 0x12, 0x5B, 0x5C].includes(i) && (i < 0xAD || i > 0xB3)) VK.push(i);
const vkName = v => v >= 0x70 && v <= 0x87 ? 'F' + (v - 0x6F) : (v >= 48 && v <= 57) || (v >= 65 && v <= 90) ? String.fromCharCode(v) : 'key ' + v;
let fakeHid = null; const list = () => { const l = fakeHid ? fakeHid.devices() : lib() ? hid.devices() : []; return l.filter(d => d.usagePage === 1 && (d.usage === 4 || d.usage === 5) && d.path).map(d => ({ path:d.path, id:[d.vendorId, d.productId].map(n => n.toString(16).padStart(4, '0')).join(':'), name:String(d.product || '').slice(0, 60) })); }, open = p => fakeHid ? fakeHid.open(p) : new hid.HID(p);
const drain = (dev, each) => { for (let i = 0; i < 40; i++) { const r = dev.readTimeout(0); if (!r || !r.length) return; each(r); } };
// the PS5 Edge has fixed places for its back buttons over USB
const KNOWN = { '054c:0df2':{ bl:{ at:10, bit:6, on:1, id:1, len:64 }, br:{ at:10, bit:7, on:1, id:1, len:64 }, bl2:{ at:10, bit:4, on:1, id:1, len:64 }, br2:{ at:10, bit:5, on:1, id:1, len:64 } } };
const saved = () => D.state.pads?.extra || {}, mapOf = id => ({ ...KNOWN[id], ...saved()[id] });
// ---- reading, while a layout or the page is using them ----
let dev = null, map = null, now = {}, tried = 0, used = 0, idle = null, learning = false;
function close() { try { dev?.close(); } catch {} dev = null; map = null; now = {}; clearInterval(idle); idle = null; }
const isOn = (r, m) => m.at !== undefined && r.length === m.len && r[0] === m.id ? ((r[m.at] >> m.bit) & 1) === m.on : null;
function poll() {
  if (learning) return {}; used = Date.now(); const any = saved().any || {}; if (!dev && used - tried > 3000) { tried = used; const l = list(), d = l.find(x => Object.keys(mapOf(x.id)).length); if (d) try { dev = open(d.path); map = mapOf(d.id); now = {}; idle ||= setInterval(() => { if (Date.now() - used > 4000) close(); }, 2000); } catch (e) { close(); } }
  if (dev) try { drain(dev, r => { for (const s in map) { const v = isOn(r, map[s]); if (v !== null) now[s] = v; } }); } catch { close(); } const out = { ...now }; for (const s in any) if (any[s].vk && down(any[s].vk)) out[s] = true; return out;
}
const has = () => { const out = {}; for (const [id, m] of Object.entries({ any:saved().any || {}, ...Object.fromEntries((dev || learning ? [] : list()).map(d => [d.id, mapOf(d.id)])), ...(map ? { now:map } : {}) })) for (const s in m) out[s] = m[s].vk ? 'sends ' + vkName(m[s].vk) : 'ready'; return out; };
// ---- learning: watch while nothing is pressed, then see what changes with the button, twice ----
class Watch {   // finds bits that are steady at rest, flip while held, and flip back
  constructor() { this.kinds = new Map(); }
  rest(r) { const k = r[0] + '/' + r.length; let s = this.kinds.get(k); if (!s) this.kinds.set(k, s = { id:r[0], len:r.length, base:Buffer.from(r), noisy:Buffer.alloc(r.length), ok:null }); for (let i = 0; i < r.length; i++) s.noisy[i] |= r[i] ^ s.base[i]; }
  held(r) { const s = this.kinds.get(r[0] + '/' + r.length); if (!s) return; s.hold ||= { and:Buffer.alloc(r.length, 255), n:0 }; s.hold.n++; for (let i = 0; i < r.length; i++) s.hold.and[i] &= (r[i] ^ s.base[i]) & ~s.noisy[i]; }
  flipped() { return [...this.kinds.values()].some(s => s.now && s.now.some((v, i) => v & ~s.noisy[i])); }
  round() { for (const s of this.kinds.values()) { if (!s.hold || !s.hold.n) { s.ok = Buffer.alloc(s.len); continue; } s.ok = s.ok ? Buffer.from(s.ok.map((v, i) => v & s.hold.and[i])) : s.hold.and; s.hold = null; } }
  found() { const out = []; for (const s of this.kinds.values()) if (s.ok) for (let i = 1; i < s.len; i++) for (let b = 0; b < 8; b++) if ((s.ok[i] >> b) & 1) out.push({ at:i, bit:b, on:1 - ((s.base[i] >> b) & 1), id:s.id, len:s.len }); return out; }
}
const wait = ms => new Promise(r => setTimeout(r, ms)), STD = ['a','b','x','y','lb','rb','lt','rt','back','start','ls','rs','up','down','left','right']; let stop = false;
async function learn(slot, { std, tell }) {
  if (!SLOTS.includes(slot) || learning) return { error:'Finish the other button first.' }; close(); learning = true; stop = false; const open1 = []; try {
    for (const d of list().slice(0, 6)) try { open1.push({ d, dev:open(d.path), w:new Watch() }); } catch {} if (!open1.length && !std()) return { error:'No controller found. Connect it and try again.' };
    const each = f => { for (const o of open1) try { drain(o.dev, r => f(o, r)); } catch {} }; tell('rest'); each(() => {}); for (let i = 0; i < 110; i++) { each((o, r) => o.w.rest(r)); await wait(12); if (stop) return { stopped:true }; } const atRest = new Set(VK.filter(down)); const copies = {}, seenKeys = {}; const quiet = { ...std() };
    const busy = o => { let hit = false; drain(o.dev, r => { const s = o.w.kinds.get(r[0] + '/' + r.length); if (!s) return; s.last = Buffer.from(r); }); for (const s of o.w.kinds.values()) if (s.last) for (let i = 1; i < s.len; i++) if ((s.last[i] ^ s.base[i]) & ~s.noisy[i]) hit = true; return hit; };
    for (let turn = 0; turn < 2; turn++) { tell(turn ? 'again' : 'press'); let on = 0; const end = Date.now() + 12000; const pressed = () => { const s = std() || {}, c = STD.filter(b => s[b] && !quiet[b]), k = VK.filter(v => !atRest.has(v) && down(v)); let raw = false; for (const o of open1) try { raw = busy(o) || raw; } catch {} return { c, k, any:raw || c.length > 0 || k.length > 0 }; };
      for (;;) { if (stop) return { stopped:true }; if (Date.now() > end) return { none:true }; if (pressed().any) { if (++on > 5) break; } else on = 0; await wait(12); }
      let n = 0; for (let i = 0; i < 22; i++) { const s = std() || {}; for (const b of STD) if (s[b] && !quiet[b]) copies[b] = (copies[b] || 0) + 1; for (const v of VK) if (!atRest.has(v) && down(v)) seenKeys[v] = (seenKeys[v] || 0) + 1; each((o, r) => o.w.held(r)); n++; await wait(12); }
      for (const o of open1) o.w.round(); tell('release'); const e2 = Date.now() + 8000; let off = 0; while (off < 6) { if (stop) return { stopped:true }; if (Date.now() > e2) return { error:'Let go of the button, then try again.' }; off = pressed().any ? 0 : off + 1; await wait(12); } }
    const key = Object.keys(seenKeys).find(v => seenKeys[v] > 24), copy = Object.keys(copies).filter(b => copies[b] > 24); if (key) { put('any', slot, { vk:+key }); return { ok:true, key:vkName(+key) }; } if (copy.length) return { copies:copy[0] };
    for (const o of open1) { const f = o.w.found(); if (f.length && f.length <= 6) { const m = f[0], other = Object.entries(mapOf(o.d.id)).find(([s, x]) => s !== slot && x.at === m.at && x.bit === m.bit); if (other && saved()[o.d.id]?.[other[0]]) return { taken:other[0] }; put(o.d.id, slot, m); return { ok:true }; } } return { none:true };
  } finally { for (const o of open1) try { o.dev.close(); } catch {} learning = false; tried = 0; }
}
function put(id, slot, m) { const p = D.state.pads, e = p.extra ||= {}; for (const k of id === 'any' ? Object.keys(e) : ['any']) if (e[k]) delete e[k][slot]; (e[id] ||= {})[slot] = m; D.save(); }
const forget = slot => { const e = saved(); for (const k in e) if (!slot || k) slot ? delete e[k][slot] : delete e[k]; close(); tried = 0; D.save(); };
module.exports = { init, poll, has, learn, cancel:() => { stop = true; }, forget, close, SLOTS, fake:f => { fakeHid = f; close(); tried = 0; } };
