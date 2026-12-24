// Folder artwork, shared by the launcher, the folder widget and Folder Studio.
const DESIGNS = { classic:'Classic', glass:'Glass', neon:'Neon', holo:'Holographic', crystal:'Crystal', gold:'Treasure' };
const HUES = ['#f5b942','#ff6b8a','#a855f7','#4f7cff','#22c5c5','#4ade80','#fb923c','#94a3b8'];
const FOLDER = {
  shape:{ paper:'Paper folder', tile:'Rounded tile', sqtile:'Square tile', pill:'Pill', compact:'Compact', classic:'Classic', round:'Bubble', square:'Sharp', box:'Open box', book:'Book', hex:'Hexagon', cloud:'Cloud', heart:'Heart', shield:'Shield', circle:'Circle' },
  finish:{ classic:'Matte', glass:'Glass', neon:'Neon', holo:'Holographic', crystal:'Crystal', gold:'Treasure', carbon:'Carbon', candy:'Candy' },
  effect:{ none:'None', glow:'Glow', sparkle:'Sparkles', ring:'Orbit ring', shadow:'Deep shadow' },
  anim:{ open:'Lid opens', bounce:'Bounce', wobble:'Wobble', spin:'Spin', float:'Always floating', pulse:'Always pulsing', none:'Still' }
};
// picture folders designed by the owner of Lumipine
const SKINS = { emerald:'Emerald', sky:'Sky', cobalt:'Cobalt', violet:'Violet', rose:'Rose', gold:'Gold', silver:'Silver', ruby:'Ruby', royal:'Royal', teal:'Teal', leaf:'Leaf', mint:'Mint', lavender:'Lavender', amber:'Amber', steel:'Steel', smoke:'Smoke', lime:'Lime', cyan:'Cyan', blush:'Blush', amethyst:'Amethyst', pineforest:'Pine Forest', blueflame:'Blue Flame', violetsmoke:'Violet Smoke', sakura:'Sakura', goldenembers:'Golden Embers', icecrystal:'Ice Crystal', redfire:'Red Fire', lightning:'Lightning', bubbles:'Bubbles', vines:'Vines', sunset:'Sunset', space:'Space', whitesmoke:'White Smoke', rainbow:'Rainbow', magnolia:'Magnolia', nightpeaks:'Night Peaks' };
const GLASS = Object.keys(SKINS).slice(0, 20);
// what moves on each picture folder: [kind, color, second color]
const ALIVE = { pineforest:['fly','#b8ffcf'], blueflame:['fire','#5cc4ff','#e2f6ff'], violetsmoke:['smoke','#b27bff'], sakura:['petal','#ff9ecb','#ffd6ea'], goldenembers:['ember','#ffb02e','#ffe59a'], icecrystal:['snow','#e6f8ff'], redfire:['fire','#ff5a2a','#ffd36b'], lightning:['bolt','#cfe0ff'], bubbles:['bubble','#aeeaff'], vines:['fly','#b6ff8a'], sunset:['ember','#ff9a5c','#ffe0a8'], space:['star','#ffffff'], whitesmoke:['smoke','#eef2ff'], rainbow:['star','#fff2b0'], magnolia:['petal','#ffe3ee','#ffffff'], nightpeaks:['star','#cfe4ff'] };
const COUNT = { fire:7, ember:8, smoke:5, petal:6, snow:9, bubble:7, star:9, fly:7, bolt:2 };
function alive(skin) {
  const [kind, a, b] = ALIVE[skin] || ['sheen'], box = el('em', { class:'ffx x-' + kind }); if (kind === 'sheen' || kind === 'bolt') { box.style.setProperty('--mask', `url(folders/${skin}.webp)`); if (kind === 'sheen') { box.append(el('b')); return box; } }
  for (let i = 0; i < COUNT[kind]; i++) { const p = el('b'), r = n => ((i * 73 + n * 41 + skin.length * 17) % 97) / 97, s = p.style; s.left = 8 + r(1) * 80 + '%'; s.setProperty('--dx', (r(2) * 22 - 11).toFixed(1) + 'px'); s.setProperty('--c', i % 3 === 2 && b ? b : a); s.setProperty('--s', (.65 + r(3) * .7).toFixed(2)); s.setProperty('--y', 12 + r(4) * 66 + '%'); s.animationDuration = ({ fire:1.1, ember:2.4, smoke:4.2, petal:4.4, snow:4.6, bubble:3.4, star:2.6, fly:4.2, bolt:3.6 }[kind] * (.8 + r(5) * .6)).toFixed(2) + 's'; s.animationDelay = (-r(6) * 5).toFixed(2) + 's'; box.append(p); }
  return box;
}
// a guess at a fitting symbol and color from a folder's name
const NAME_HINTS = [[/game|steam|epic|mod|roblox|minecraft/i,'game','#7c6cff'],[/music|song|audio|beat|playlist/i,'music','#d4cc4f'],[/movie|film|video|clip|record|anime|show/i,'film','#6a68f5'],[/photo|pic|image|screenshot|camera|wallpaper/i,'photo','#4fb8e8'],[/work|job|office|client|business/i,'work','#d9944a'],[/school|homework|class|study|college|book|read|note/i,'book','#e86a5c'],[/download|install|setup/i,'download','#5fcf7a'],[/code|dev|script|project|github|program/i,'code','#ff6bab'],[/design|art|draw|paint|edit|creative/i,'brush','#6f9cf5'],
  [/money|tax|bank|bill|budget|finance|invoice/i,'coins','#cf6af0'],[/trip|travel|vacation|flight|holiday/i,'plane','#e0ac5a'],[/food|recipe|cook|meal/i,'food','#5fdc9a'],[/chat|friend|discord|social|message/i,'discord','#7480ff'],[/\bai\b|gpt|claude|bot/i,'bot','#5cc6e6'],[/web|site|link|browser|internet/i,'web','#45c4d8'],[/fav|best|star|important/i,'star','#7be060'],[/sale|chart|stat|report|data/i,'chart','#a9d65a'],[/system|setting|admin|config|tool|util/i,'cog','#ef7f5f'],[/love|family|home|personal/i,'heart','#ff7d9c'],[/backup|archive|old|zip/i,'box','#9aa7bd']];
const autoLook = (name, now = {}) => { const hit = NAME_HINTS.find(h => h[0].test(name)), h = hueOf(name); return { ...now, skin:undefined, shape:'paper', emblem:hit?.[1] || 'folder', color:hit?.[2] || hslHex(h, 72, 66), effect:now.effect || 'none', anim:now.anim || 'open' }; };
const hslHex = (h, s, l) => { s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return '#' + [0, 8, 4].map(n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))))).toString(16).padStart(2, '0')).join(''); };
const hexHsl = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m, l = (M + m) / 2; const h = !d ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [Math.round(h * 60), d ? Math.round(100 * d / (1 - Math.abs(2 * l - 1))) : 0, Math.round(l * 100)]; };
const SWATCHES = [...[0, 14, 28, 45, 62, 95, 135, 160, 178, 195, 212, 232, 255, 280, 305, 335].flatMap(h => [[h, 78, 68], [h, 88, 54], [h, 62, 38]]), [215, 14, 78], [215, 14, 52], [220, 16, 28], [30, 28, 46]].map(c => hslHex(...c));
const shuffleColor = () => hslHex(Math.random() * 360 | 0, 62 + Math.random() * 30 | 0, 56 + Math.random() * 14 | 0);
const TILES_F = ['tile','sqtile','pill','compact'], FONTS = { '':'Default', 'Outfit':'Outfit', 'Sora':'Sora', 'Space Grotesk':'Grotesk', 'Nunito':'Nunito', 'Quicksand':'Quicksand', 'Exo 2':'Exo', 'Orbitron':'Orbitron', 'Playfair Display':'Playfair', 'Cinzel':'Cinzel', 'JetBrains Mono':'Mono', 'Rajdhani':'Rajdhani', 'Bebas Neue':'Bebas', 'Press Start 2P':'Arcade', 'Creepster':'Spooky', 'Bahnschrift':'Bahnschrift', 'Georgia':'Georgia', 'Consolas':'Consolas', 'Trebuchet MS':'Trebuchet', 'Segoe Script':'Handwriting', 'Impact':'Impact', 'Comic Sans MS':'Comic' };
const seeThrough = (hex, a) => `rgba(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`;
// background for a folder: one color, or a two or three color gradient, at the chosen strength
function folderPaint(f) { const c = [f.color || HUES[0], ...(f.colors || [])], a = f.alpha ?? 1; return c.length > 1 ? `linear-gradient(${f.angle ?? 135}deg,${c.map(x => seeThrough(x, a)).join(',')})` : a < 1 ? seeThrough(c[0], a) : ''; }
// items: functions or links that give each app's picture, for the little previews inside
// your own picture on the front (or instead of the whole folder), and recoloring for the picture folders
function dressFolder(n, f) {
  if (f.skin && (f.turn || f.lum != null || f.sat != null)) { const i = n.querySelector('img'); if (i) i.style.filter = `hue-rotate(${f.turn || 0}deg) saturate(${f.sat ?? 1}) brightness(${f.lum ?? 1})`; }
  if (!f.badge) return; const i = el('img', { class:'fbadge', src:f.badge, draggable:false }); if (f.whole) { n.replaceChildren(i, ...n.querySelectorAll('em')); n.classList.add('whole'); } else { n.querySelectorAll(':scope>s>.icon,:scope>.plid>.icon,.tbox>.icon,.minis').forEach(x => x.remove()); i.style.height = (f.bsize ?? .55) * 100 + '%'; n.append(i); }
}
const GLASS_HUE = { emerald:160, sky:195, cobalt:216, violet:272, rose:335, gold:47, ruby:0, royal:228, teal:177, leaf:118, mint:168, lavender:254, amber:33, steel:212, lime:102, cyan:190, blush:342, amethyst:262 };
// Folder Color Sync: folders borrow the theme's color while it is on, and get their own back when it is off
function synced(look, color, seed) {
  const s = typeof state !== 'undefined' && state?.folderSync || typeof latest !== 'undefined' && latest?.folderSync; if (!s?.on || folderArt.raw) return look;
  const [h, sat, l] = hexHsl((typeof state !== 'undefined' && state ? state : latest).theme.accent), n = s.mode === 'same' ? 0 : [0, 24, -24, 46, -46, 12, -12, 34][hueOf(seed || '') % 8], hue = (h + n + 360) % 360, light = s.mode === 'same' ? l : Math.min(78, Math.max(42, l + [0, -7, 7, -12, 5][hueOf('x' + seed) % 5]));
  const f = typeof look === 'object' && look ? look : { finish:look || 'classic', color }, tint = sat < 12 ? hslHex(h, sat, light) : hslHex(hue, Math.max(45, sat), light), out = { ...f, color:tint, ...(f.colors ? { colors:f.colors.map((c, i) => hslHex((hue + 38 * (i + 1)) % 360, Math.max(45, sat), light)) } : {}) };
  if (f.skin) out.skin = sat < 12 ? 'silver' : Object.keys(GLASS_HUE).sort((a, b) => Math.min(Math.abs(GLASS_HUE[a] - hue), 360 - Math.abs(GLASS_HUE[a] - hue)) - Math.min(Math.abs(GLASS_HUE[b] - hue), 360 - Math.abs(GLASS_HUE[b] - hue)))[0]; return out;
}
function folderArt(look, color, items = [], seed = '') { look = synced(look, color, seed); const n = folderBase(look, color, items); if (look && typeof look === 'object') dressFolder(n, look); if (look?.fade < 1) n.style.opacity = look.fade; return n; }
function folderBase(look, color, items) {   // look: a full spec from Folder Studio, or just a finish name
  const f = typeof look === 'object' && look ? look : { finish:look || 'classic', color };
  if (SKINS[f.skin]) {
    const n = el('div', { class:`folder3d skin fe-${f.effect || 'none'} fa-${f.anim || 'open'}` }, el('img', { src:`folders/${f.skin}.webp`, draggable:false }));
    if (f.anim !== 'none') { n.append(alive(f.skin)); if (['redfire','blueflame'].includes(f.skin)) n.append(el('img', { class:'lick', src:`folders/${f.skin}.webp`, draggable:false })); }
    if (f.emblem && PATHS[f.emblem]) n.append(el('s', {}, icon(f.emblem)));
    if (f.effect === 'sparkle') n.append(el('em', {}, el('b'), el('b'), el('b'))); if (f.effect === 'ring') n.append(el('em'));
    n.style.setProperty('--f', f.color || '#7fe8ff'); return n;
  }
  const glyphs = () => el('div', { class:'minis m' + (items.length > 4 && f.shape !== 'compact' ? 9 : 4) }, ...items.slice(0, f.shape === 'compact' ? 4 : f.shape === 'pill' ? 3 : 9).map(get => { const m = el('img', { draggable:false, src:'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=' }); Promise.resolve(typeof get === 'function' ? get() : get).then(u => u && (m.src = u)); return m; }));
  if (TILES_F.includes(f.shape)) {   // app-style tiles that hold miniature icons
    const box = el('div', { class:'tbox' }), n = el('div', { class:`folder3d tiled t-${f.shape} v-${f.veil || 'solid'} fe-${f.effect || 'none'} fa-${f.anim || 'open'}` }, box);
    box.style.background = folderPaint(f) || f.color; if (f.cover) box.style.backgroundImage = `url("${f.cover}")`;
    if (f.border) box.style.boxShadow = `inset 0 0 0 ${f.border}px ${f.edge || '#ffffff'}`; if (f.round != null) box.style.borderRadius = f.round + '%';
    if (f.minis !== false && items.length) box.append(glyphs()); else box.append(icon(PATHS[f.emblem] ? f.emblem : 'folder'));
    if (f.effect === 'sparkle') n.append(el('em', {}, el('b'), el('b'), el('b'))); if (f.effect === 'ring') n.append(el('em'));
    n.style.setProperty('--f', f.color || HUES[0]); return n;
  }
  if (f.shape === 'paper') {   // matte card folder: tab behind, sheet edges along the bottom, symbol pressed in
    const lid = el('div', { class:'plid' }), tab = el('div', { class:'ptab' }), n = el('div', { class:`folder3d paper p-${f.finish || 'classic'} v-${f.veil || 'solid'} fe-${f.effect || 'none'} fa-${f.anim || 'open'}` }, tab, lid);
    const paint = folderPaint(f); if (paint) lid.style.background = paint; if (f.cover) lid.style.background = `center/cover url("${f.cover}")`; if (f.border) lid.style.boxShadow = `inset 0 0 0 ${f.border}px ${f.edge || '#ffffff'}`; if (f.round != null) lid.style.borderRadius = f.round * .3 + 'px'; if (f.alpha < 1) tab.style.opacity = Math.min(1, f.alpha + .25);
    if (f.minis && items.length) lid.append(glyphs()); else if (PATHS[f.emblem]) lid.append(icon(f.emblem));
    if (f.effect === 'sparkle') n.append(el('em', {}, el('b'), el('b'), el('b'))); if (f.effect === 'ring') n.append(el('em'));
    n.style.setProperty('--f', f.color || HUES[0]); return n;
  }
  const kids = [el('i'), el('u'), el('s')];
  if (f.emblem && (PATHS[f.emblem] || GLYPHS[f.emblem])) kids[2].append(icon(PATHS[f.emblem] ? f.emblem : 'star'));
  if (f.effect === 'sparkle') kids.push(el('em', {}, el('b'), el('b'), el('b')));
  if (f.effect === 'ring') kids.push(el('em'));
  const n = el('div', { class:`folder3d f-${f.finish || 'classic'} fs-${f.shape || 'classic'} fe-${f.effect || 'none'} fa-${f.anim || 'open'}` }, ...kids);
  n.style.setProperty('--f', f.color || color || HUES[0]);
  const lid = kids[2].style, paint = f.finish === 'classic' || !f.finish ? folderPaint(f) : ''; if (paint) lid.background = paint; if (f.cover) lid.background = `center/cover url("${f.cover}")`;
  if (f.border) lid.boxShadow = `inset 0 0 0 ${f.border}px ${f.edge || '#ffffff'}`; if (f.round != null && ['classic','round','square'].includes(f.shape || 'classic')) lid.borderRadius = f.round * .33 + 'px'; if (f.veil === 'frosted') lid.backdropFilter = 'blur(5px)';
  if (f.minis && items.length) kids[2].replaceChildren(glyphs());
  return n;
}
function folderLabel(node, look) {   // the name under a folder
  const l = look?.label; if (!l) return node; const s = node.style; if (l.font) s.fontFamily = `"${l.font}",sans-serif`; if (l.color) s.color = l.color; if (l.align) s.textAlign = l.align; if (l.size) s.fontSize = l.size + 'px'; if (l.bold) s.fontWeight = 750; return node;
}
// The whole editor, used by Folder Studio and by a single folder in the launcher. change(spec) is called after every edit.
const GLYPHSET = ['star','heart','game','music','film','photo','work','book','code','brush','coins','plane','food','bot','chart','cog','box','web','discord','trophy','sword','lofi','download','launcher','search','quick','weather','calendar','todo','notes','clock','battery'];
function folderEditor(first, change, saved = [], sample = [], named = null) {
  let f = structuredClone(first || {}), tab = folderEditor.tab || 'looks'; const root = el('div', { class:'fedit' });
  const set = (patch, quiet) => { f = { ...f, ...patch }; for (const k of Object.keys(f)) if (f[k] === undefined) delete f[k]; change(structuredClone(f)); quiet ? paint() : draw(); };
  const title = el('input', { class:'field fname', value:named?.name || 'My folder', maxLength:40, placeholder:'Folder name', oninput:() => { named?.rename?.(title.value.trim()); paint(); } });
  const stagebox = el('div', { class:'fstage' }), pane = el('div', { class:'fpane' });
  const paint = () => { const name = el('span', {}, title.value || 'My folder'); folderArt.raw = true; stagebox.replaceChildren(el('div', { class:'bigfold' }, folderArt(f, '', sample), folderLabel(name, f)), el('div', { class:'fsizes' }, ...[1, .62, .4].map(z => { const b = el('div', {}, folderArt(f, '', sample)); b.style.zoom = z; return b; }))); folderArt.raw = false; };
  const opt = (label, ...kids) => el('div', { class:'fopt' }, el('span', {}, label), ...kids);
  const chips = (list, now, pick) => el('div', { class:'fchips' }, ...Object.entries(list).map(([k, n]) => el('button', { class:now === k ? 'on' : '', onclick:() => pick(k) }, n)));
  const range = (min, max, step, value, fn) => el('input', { type:'range', min, max, step, value, oninput:e => fn(+e.target.value) });
  const hex = (value, fn) => { const box = el('input', { type:'color', value, oninput:() => { text.value = box.value; fn(box.value); } }), text = el('input', { class:'field hexin', value, maxLength:7, spellcheck:false, oninput:() => { const v = '#' + text.value.replace(/[^0-9a-f]/gi, ''); if (/^#[0-9a-f]{6}$/i.test(v)) { box.value = v; fn(v); } } }); return el('span', { class:'hexpair' }, box, text); };
  const drawn = () => f.skin ? { skin:undefined, shape:'paper' } : {};
  const hsl = () => { const v = hexHsl(f.color || HUES[0]), names = ['Hue', 'Strength', 'Lightness'], max = [359, 100, 100]; const bars = v.map((x, i) => { const s = el('input', { type:'range', class:'hslbar', min:0, max:max[i], value:x, title:names[i], oninput:() => { v[i] = +s.value; tint(); set({ color:hslHex(...v), ...drawn() }, true); } }); return s; });
    const tint = () => { const [h, s, l] = v; bars[0].style.setProperty('--track', 'linear-gradient(90deg,#f44,#fe4,#4e4,#4ef,#44f,#f4e,#f44)'); bars[1].style.setProperty('--track', `linear-gradient(90deg,hsl(${h} 0% ${l}%),hsl(${h} 100% ${l}%))`); bars[2].style.setProperty('--track', `linear-gradient(90deg,#000,hsl(${h} ${s}% 50%),#fff)`); }; tint(); return bars.map((b, i) => opt(names[i], b)); };
  const TABS = { looks:'Looks', icon:'Icon', shape:'Shape', color:'Color', border:'Border', cover:'Cover', label:'Label', motion:'Effects' };
  const own = async u => { if (u) set({ badge:u, minis:false }); }, small = async src => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'), k = Math.min(1, 192 / Math.max(i.width, i.height)); c.width = Math.max(1, i.width * k); c.height = Math.max(1, i.height * k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/webp', .86); };
  const PANES = {
    icon:() => [opt('Your own picture', el('button', { onclick:async () => { const [p] = await api.pick('image'); const u = p && await api.studio('pictureRaw', p); if (u) own(await small(u)); else if (p) say("That picture couldn't be opened."); } }, icon('photo'), 'Choose a picture…'), f.badge ? el('button', { onclick:() => set({ badge:undefined, whole:undefined, bsize:undefined }) }, icon('close'), 'Remove') : null),
      latest?.icons?.length ? opt('From Icon Studio', el('div', { class:'ownicons' }, ...latest.icons.map(i => el('button', { title:i.name, onclick:async () => own(await small(iconUrl(i.spec, 192))) }, el('img', { src:iconUrl(i.spec, 64) }))))) : opt('From Icon Studio', el('small', {}, 'Icons you make there show up here.')),
      f.badge ? opt('Use it as the whole folder', el('input', { type:'checkbox', checked:!!f.whole, onchange:e => set({ whole:e.target.checked }) })) : null, f.badge && !f.whole ? opt('Size', range(.3, 1, .02, f.bsize ?? .55, v => set({ bsize:v }, true))) : null,
      el('h3', {}, 'Symbols'), el('div', { class:'fchips glyphs' }, el('button', { class:f.emblem || f.badge ? '' : 'on', onclick:() => set({ emblem:undefined, badge:undefined }) }, 'None'), ...GLYPHSET.map(k => el('button', { class:f.emblem === k && !f.badge ? 'on' : '', title:k, onclick:() => set({ emblem:k, badge:undefined, whole:undefined }) }, icon(k))))],
    looks:() => folderShelf(f, spec => set({ ...spec, label:f.label, ...(spec.skin ? {} : { skin:undefined }) }), saved),
    shape:() => [el('div', { class:'folds' }, ...Object.entries(FOLDER.shape).map(([k, n]) => el('button', { class:'fold' + (!f.skin && (f.shape || 'classic') === k ? ' on' : ''), onclick:() => set({ skin:undefined, shape:k }) }, folderArt({ ...f, skin:undefined, shape:k }, '', sample), el('span', {}, n)))),
      opt('Miniature apps inside', el('input', { type:'checkbox', checked:TILES_F.includes(f.shape) ? f.minis !== false : !!f.minis, onchange:e => set({ minis:e.target.checked, ...drawn() }) })),
      TILES_F.includes(f.shape) && !f.skin ? null : opt('Material', chips(FOLDER.finish, f.finish || 'classic', k => set({ finish:k, ...drawn() })))],
    color:() => { const extra = f.colors || []; return [...(f.skin ? [el('h3', {}, 'Recolor this folder'), opt('Color shift', range(-180, 180, 2, f.turn || 0, v => set({ turn:v }, true))), opt('Strength', range(0, 2, .05, f.sat ?? 1, v => set({ sat:v }, true))), opt('Brightness', range(.4, 1.6, .02, f.lum ?? 1, v => set({ lum:v }, true))), opt('', el('button', { onclick:() => set({ turn:undefined, sat:undefined, lum:undefined }) }, 'Original colors')), el('h3', {}, 'Or paint a plain folder')] : []),
      opt('HEX color', hex(f.color || HUES[0], v => set({ color:v, ...drawn() }, true))), ...hsl(),
      opt('Palette', el('div', { class:'dots many' }, ...SWATCHES.map(h => { const b = el('button', { title:h, onclick:() => set({ color:h, ...drawn() }) }); b.style.background = h; return b; }))),
      opt('Gradient', chips({ 0:'One color', 1:'Two colors', 2:'Three colors' }, String(extra.length), n => set({ colors:+n ? [extra[0] || '#ff5cc8', extra[1] || '#3fd0ff'].slice(0, +n) : undefined, ...drawn() }))),
      ...extra.map((c, i) => opt(i ? 'Third color' : 'Second color', hex(c, v => { const next = [...(f.colors || [])]; next[i] = v; set({ colors:next }, true); }))),
      extra.length ? opt('Direction', range(0, 360, 5, f.angle ?? 135, v => set({ angle:v }, true))) : null,
      opt('Glass', chips({ solid:'Solid', frosted:'Frosted', clear:'Transparent' }, f.veil || 'solid', k => set({ veil:k, alpha:k === 'solid' ? 1 : k === 'frosted' ? .45 : .18, ...drawn() }))),
      opt('Fill strength', range(0, 1, .02, f.alpha ?? 1, v => set({ alpha:v, ...drawn() }, true)))]; },
    border:() => [opt('Thickness', range(0, 6, .5, f.border || 0, v => set({ border:v, ...drawn() }, true))), opt('Color', hex(f.edge || '#ffffff', v => set({ edge:v, border:f.border || 2, ...drawn() }, true))), opt('Roundness', range(0, 50, 1, f.round ?? 26, v => set({ round:v, ...drawn() }, true)))],
    cover:() => [el('div', { class:'row' }, el('button', { onclick:async () => { const [p] = await api.pick('image'); const u = p && await api.studio('picture', [p, 360]); if (u) set({ cover:u, minis:false, emblem:f.emblem, ...drawn() }); } }, icon('photo'), 'Choose a photo'), f.cover ? el('button', { onclick:() => set({ cover:undefined }) }, icon('close'), 'Remove cover') : null),
      el('div', { class:'covers' }, ...['emerald','sakura','glass','ocean','sunset','forest','aurora','neon','synthwave','galaxy','midnight','frost','light','rgb','blurple','waves'].map(k => { const b = el('button', { title:k, onclick:async () => { const u = await api.studio('cover', k); if (u) set({ cover:u, minis:false, ...drawn() }); } }); b.style.backgroundImage = `url(themes/s/${k}.jpg)`; return b; }))],
    label:() => { const l = f.label || {}, put = (p, q) => set({ label:{ ...(f.label || {}), ...p } }, q); return [opt('Font', el('div', { class:'fchips' }, ...Object.entries(FONTS).map(([k, n]) => { const b = el('button', { class:(l.font || '') === k ? 'on' : '', onclick:() => put({ font:k }) }, n); if (k) b.style.fontFamily = `"${k}",sans-serif`; return b; }))),
      opt('Color', hex(l.color || '#ffffff', v => put({ color:v }, true))), opt('Alignment', chips({ left:'Left', center:'Center', right:'Right' }, l.align || 'center', k => put({ align:k }))), opt('Size', range(9, 20, 1, l.size || 12, v => put({ size:v }, true))), opt('Bold', el('input', { type:'checkbox', checked:!!l.bold, onchange:e => put({ bold:e.target.checked }) }))]; },
    motion:() => [opt('Effect', chips(FOLDER.effect, f.effect || 'none', k => set({ effect:k }))), opt('Animation', chips(FOLDER.anim, f.anim || 'open', k => set({ anim:k }))), opt('Glow color', hex(f.color || HUES[0], v => set({ color:v }, true)))]
  };
  function draw() { paint(); folderArt.raw = true; pane.replaceChildren(...[PANES[tab]()].flat().filter(Boolean)); folderArt.raw = false; tabs.replaceChildren(...Object.entries(TABS).map(([k, n]) => el('button', { class:k === tab ? 'on' : '', onclick:() => { tab = folderEditor.tab = k; draw(); } }, n))); }
  const tabs = el('div', { class:'seg ftabs' }); const quickColor = el('input', { type:'color', value:f.color || HUES[0], title:'Color', oninput:() => set(f.skin ? { turn:Math.round(((hexHsl(quickColor.value)[0] - (GLASS_HUE[f.skin] ?? 200) + 540) % 360) - 180) || undefined } : { color:quickColor.value }, true) }), backs = el('div', { class:'backs' }, ...['galaxy','light','clean','vivid'].map(k => el('button', { title:'Preview on this background', style:`background-image:url(themes/s/${k}.jpg)`, onclick:() => { stagebox.style.backgroundImage = `url(themes/s/${k}.jpg)`; stagebox.classList.toggle('onlight', k === 'light'); } })));
  root.append(el('div', { class:'fleft' }, stagebox, backs, el('label', {}, 'Name', title), el('label', { class:'inline' }, 'Color', quickColor), el('label', {}, 'Transparency', range(0, .85, .01, 1 - (f.fade ?? 1), v => set({ fade:1 - v }, true)))), el('div', { class:'fside' }, tabs, pane)); draw(); return root;
}
// every look side by side; pick(spec) is called with a whole folder look
function folderShelf(current, pick, saved = []) {
  const same = spec => ['skin','shape','finish'].every(k => (spec[k] || '') === ((current || {})[k] || ''));
  const row = (title, list) => list.length ? [el('h3', {}, title), el('div', { class:'folds' }, ...list.map(([name, spec]) => el('button', { class:'fold' + (same(spec) ? ' on' : ''), title:name, onclick:() => pick({ ...spec }) }, folderArt(spec), el('span', {}, name))))] : [];
  const skins = Object.entries(SKINS).map(([k, n]) => [n, { effect:'none', anim:'open', ...(current?.skin ? { effect:current.effect, anim:current.anim, emblem:current.emblem, color:current.color } : {}), skin:k }]);
  return el('div', { class:'foldshelf' }, ...row('Saved looks', saved.map(f => [f.name, f.data])), ...row('Glowing glass', skins.slice(0, 20)), ...row('Scenes', skins.slice(20)),
    ...row('Build your own', Object.entries(FOLDER.shape).map(([k, n]) => [n, { shape:k, finish:current?.finish || 'classic', color:current?.color || HUES[3], effect:'none', anim:'open' }])));
}
