// Everything people can share (themes, widgets, icons, folder looks) passes through here before Lumipine will use it.
// Nothing is kept unless it is a known field with a harmless value: no code, no local paths, no web pictures.
const STYLES = ['blurple','glass','light','solid','frost','midnight','ocean','sunset','forest','aurora','neon','rgb','synthwave','galaxy','waves','clean','vivid','clash','castle','snowfall','hearth'];
const SHAPES = ['rounded','sharp','soft','leaf','drop','cut','hex','ticket','arch','slant','circle'];
const PARTICLES = ['none','snow','petals','fireflies','stars','bubbles','embers','rain','leaves','orbs'], BORDERS = ['none','glow','pulse','comet','rainbow'], MOTIONS = ['none','float','breathe','tilt','shimmer'];
const F_SHAPES = ['classic','paper','tile','sqtile','pill','compact','round','square','box','book','hex','cloud','heart','shield','circle'], F_FINISH = ['classic','glass','neon','holo','crystal','gold','carbon','candy'], F_FX = ['none','glow','sparkle','ring','shadow'], F_ANIM = ['open','bounce','wobble','spin','float','pulse','none'];
const F_FONTS = ['','Outfit','Sora','Space Grotesk','Nunito','Quicksand','Exo 2','Orbitron','Playfair Display','Cinzel','JetBrains Mono','Rajdhani','Bebas Neue','Press Start 2P','Creepster','Bahnschrift','Georgia','Consolas','Trebuchet MS','Segoe Script','Impact','Comic Sans MS'];
const BLOCKS = ['text','time','date','greeting','countdown','ring','bar','icon','image','button','weather','counter','note','shape'];
const SOURCES = ['cpu','ram','battery','day','week','year','fixed'], TILES = ['squircle','circle','hex','shield','diamond','none'], KINDS = ['theme','widget','icon','folder','layout','wallpaper','profile'];

const str = (v, n = 40) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, n);
const num = (v, lo, hi, def) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def; };
const one = (v, list, def = list[0]) => list.includes(v) ? v : def;
const hex = (v, def = '#7c6cff') => /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : def;
const pic = (v, max = 900000) => typeof v === 'string' && v.length <= max && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '';
const word = v => typeof v === 'string' && /^[a-z0-9]{1,24}$/i.test(v) ? v : '';
const link = v => { try { const u = new URL(String(v)); return u.protocol === 'https:' ? u.href.slice(0, 500) : ''; } catch { return ''; } };

const fx = (f = {}) => ({ particles:one(f?.particles, PARTICLES), amount:num(f?.amount, 0.1, 2, 1), speed:num(f?.speed, 0.2, 2.5, 1), border:one(f?.border, BORDERS), motion:one(f?.motion, MOTIONS), ...(f?.desktop === true ? { desktop:true } : {}) });
const folder = (f = {}) => ({ ...(word(f?.skin) ? { skin:word(f.skin) } : {}), shape:one(f?.shape, F_SHAPES), finish:one(f?.finish, F_FINISH), color:hex(f?.color, '#4f7cff'), effect:one(f?.effect, F_FX), anim:one(f?.anim, F_ANIM), emblem:word(f?.emblem),
  ...(Array.isArray(f?.colors) && f.colors.length ? { colors:f.colors.slice(0, 2).map(x => hex(x)), angle:num(f.angle, 0, 360, 135) } : {}), alpha:num(f?.alpha, 0, 1, 1), fade:num(f?.fade, .15, 1, 1), veil:one(f?.veil, ['solid','frosted','clear']),
  border:num(f?.border, 0, 6, 0), edge:hex(f?.edge, '#ffffff'), ...(f?.round != null ? { round:num(f.round, 0, 50, 26) } : {}), ...(typeof f?.minis === 'boolean' ? { minis:f.minis } : {}), ...(pic(f?.cover, 200000) ? { cover:f.cover } : {}), ...(pic(f?.badge, 160000) ? { badge:f.badge, whole:f.whole === true, bsize:num(f.bsize, .3, 1, .55) } : {}), ...(f?.turn ? { turn:num(f.turn, -180, 180, 0) } : {}), ...(f?.lum != null ? { lum:num(f.lum, .4, 1.6, 1) } : {}), ...(f?.sat != null ? { sat:num(f.sat, 0, 2, 1) } : {}),
  ...(f?.label && typeof f.label === 'object' ? { label:{ font:one(f.label.font, F_FONTS), ...(f.label.color ? { color:hex(f.label.color, '#ffffff') } : {}), align:one(f.label.align, ['center','left','right']), size:num(f.label.size, 9, 20, 12), bold:f.label.bold === true } } : {}) });
const theme = (t = {}) => ({ style:one(t?.style, STYLES, 'glass'), accent:hex(t?.accent), accent2:hex(t?.accent2, ''), opacity:num(t?.opacity, 0.4, 1, 0.88), radius:num(t?.radius, 0, 44, 20), shape:one(t?.shape, SHAPES), mode:one(t?.mode, ['','minimal','creative']), font:one(t?.font, F_FONTS), bright:num(t?.bright, .4, 1.5, 1), sat:num(t?.sat, 0, 1.8, 1), fx:fx(t?.fx), ...(t?.folder ? { folder:folder(t.folder) } : {}), ...(pic(t?.picture) ? { picture:pic(t.picture) } : {}) });
const icon = (i = {}) => ({ glyph:word(i?.glyph) || 'star', text:str(i?.text, 3), img:pic(i?.img, 400000), tone:hex(i?.tone), tile:one(i?.tile, TILES), bg:one(i?.bg, ['glass','solid','clear']), pines:i?.pines === true, depth:i?.depth !== false, glow:num(i?.glow, 0, 1, 0.5), size:num(i?.size, 0.4, 1.6, 1), turn:num(i?.turn, -180, 180, 0) });
// trusted = made on this PC, so it may point at local files; anything from outside may only open https links
function block(b, trusted) {
  const type = one(b?.type, BLOCKS, ''); if (!type) return null;
  const target = trusted ? str(b.target, 600) : link(b.target);
  return { id:word(b.id) || 'b' + Math.random().toString(36).slice(2, 8), type, x:num(b.x, -200, 1400, 0), y:num(b.y, -200, 1000, 0), w:num(b.w, 8, 1400, 100), h:num(b.h, 4, 1000, 40),
    text:str(b.text, 400), size:num(b.size, 6, 200, 18), weight:num(b.weight, 200, 900, 500), align:one(b.align, ['left','center','right']), color:b.color ? hex(b.color, '') : '', opacity:num(b.opacity, 0.05, 1, 1), radius:num(b.radius, 0, 200, 12),
    source:one(b.source, SOURCES), value:num(b.value, 0, 100, 50), glyph:word(b.glyph), icon:pic(b.icon, 300000), img:pic(b.img), date:/^\d{4}-\d\d-\d\d$/.test(b.date) ? b.date : '', city:str(b.city, 60), unit:one(b.unit, ['F','C']), format:one(b.format, ['long','short','day','num','12','24','sec']),
    action:one(b.action, ['open','play','next','prev','lock','panel','none'], 'none'), target, fill:one(b.fill, ['solid','soft','line']) };
}
const design = (d = {}, trusted) => ({ w:num(d?.w, 120, 1400, 320), h:num(d?.h, 80, 1000, 200), bg:one(d?.bg, ['theme','color','none']), color:hex(d?.color, '#101626'), blocks:(Array.isArray(d?.blocks) ? d.blocks : []).slice(0, 60).map(b => block(b, trusted)).filter(Boolean) });
// A whole desktop setup. Only looks and positions are kept: never notes, tasks, shortcuts, cities, file paths or account details.
const WIDGETS = ['dock','clips','globe','xtree','mymusic','clock','notes','todo','folder','system','countdown','photo','spotify','launcher','web','claude','rune','wiki','discord','applemusic','ytmusic','lofi','weather','calendar','search','quick','battery','favorites','gallery','custom'];
const FACES = ['classic','arc','stack','analog','rings','flip','neon','words','dots','orbit','world','glass'];
function widgetLooks(d = {}) { const o = {}; for (const k of ['look','scene','version','design','record']) if (word(d?.[k])) o[k] = word(d[k]); if (FACES.includes(d?.face)) o.face = d.face; if (['bottom','top','left','right'].includes(d?.side)) o.side = d.side; for (const k of ['h24','seconds','bare','shut']) if (d?.[k] === true) o[k] = true; return o; }
const layout = (l = {}) => ({ preset:one(l?.preset, ['','emerald','sakura']), theme:theme({ ...l?.theme, folder:undefined, picture:l?.theme?.picture }), folder:folder(l?.folder || {}), sync:one(l?.sync, ['','same','shades']), w:num(l?.w, 800, 8000, 1920), h:num(l?.h, 500, 5000, 1040),
  widgets:(Array.isArray(l?.widgets) ? l.widgets : []).slice(0, 40).filter(w => WIDGETS.includes(w?.type)).map(w => ({ type:w.type, x:Math.round(num(w.x, -200, 8000, 40)), y:Math.round(num(w.y, -200, 5000, 40)), w:Math.round(num(w.w, 90, 4000, 300)), h:Math.round(num(w.h, 60, 3000, 200)),
    ...(STYLES.includes(w.style) ? { style:w.style } : {}), ...(SHAPES.includes(w.shape) ? { shape:w.shape } : {}), ...(/^#[0-9a-f]{6}$/i.test(w.color) ? { color:w.color } : {}), data:widgetLooks(w.data) })),
  designs:(Array.isArray(l?.designs) ? l.designs : []).slice(0, 12).filter(d => word(d?.id)).map(d => ({ id:d.id, name:str(d.name) || 'Widget', ...design(d) })), ...(pic(l?.shot, 400000) ? { shot:l.shot } : {}) });
const handle = v => { v = String(v ?? '').toLowerCase().replace(/^@/, ''); return /^[a-z0-9_]{3,20}$/.test(v) ? v : ''; };
const SCENES = [...STYLES, 'emerald', 'sakura'];
const wallpaper = (w = {}) => ({ thumb:pic(w?.thumb, 90000), w:Math.round(num(w?.w, 100, 20000, 1920)), h:Math.round(num(w?.h, 100, 20000, 1080)) });
const profile = (p = {}) => ({ bio:str(p?.bio, 160), pic:pic(p?.pic, 60000), accent:hex(p?.accent), scene:one(p?.scene, SCENES, 'galaxy') });
const CLEAN = { wallpaper, profile, theme, widget:design, icon, folder, layout };
function clean(item) {   // a whole shared creation, or null if it isn't one
  if (!item || typeof item !== 'object' || !KINDS.includes(item.kind) || !item.data || typeof item.data !== 'object') return null;
  const name = str(item.name).trim(); if (!name) return null;
  return { lumi:1, kind:item.kind, name, author:str(item.author, 30).trim(), ...(handle(item.handle) ? { handle:handle(item.handle) } : {}), about:str(item.about, 200).trim(), data:CLEAN[item.kind](item.data) };
}
module.exports = { handle, wallpaper, profile, layout, widgetLooks, clean, theme, icon, folder, fx, design, str, num, KINDS };
