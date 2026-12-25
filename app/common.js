function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'class') n.className = v; else if (k in n) n[k] = v; else n.setAttribute(k, v); }
  n.append(...kids.filter(k => k != null)); if (n.type === 'range') slider(n); return n;
}
// sliders show how full they are; this keeps that in step however the value changes
function slider(n) {
  const own = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  const show = () => n.style.setProperty('--p', 100 * (own.get.call(n) - n.min) / ((n.max || 100) - n.min) + '%');
  Object.defineProperty(n, 'value', { configurable:true, get() { return own.get.call(n); }, set(v) { own.set.call(n, v); show(); } });
  n.addEventListener('input', show); show();
}
// the parts of a theme every window shares: mode, type and how strong the background is
const theState = () => (typeof state !== 'undefined' && state) || (typeof latest !== 'undefined' && latest) || null, dayQuery = matchMedia('(prefers-color-scheme: light)');
const shadeNow = () => { const s = theState()?.shade || ''; return s === 'auto' ? dayQuery.matches ? 'light' : 'dark' : s; };
dayQuery.addEventListener('change', () => { const s = theState(); if (s?.shade === 'auto') { if (typeof chrome === 'function') chrome(); else lookTokens(s.theme); } });
function lookTokens(t) {
  const b = document.body, s = document.documentElement.style; t.mode ? b.dataset.mode = t.mode : delete b.dataset.mode; t.font ? b.dataset.font = '' : delete b.dataset.font;
  const sh = shadeNow(), look = theState()?.iconStyle; sh ? b.dataset.shade = sh : delete b.dataset.shade; const wasLook = b.dataset.icons || ''; look ? b.dataset.icons = look : delete b.dataset.icons; if (wasLook !== (look || '') && typeof redrawLogos === 'function') redrawLogos();
  if (sh === 'dark' && ['light','frost'].includes(b.dataset.style)) { b.dataset.scene = b.dataset.style; b.dataset.style = 'dim'; } else delete b.dataset.scene;
  const e = theState()?.eco; e && e !== 'looks' ? b.dataset.eco = e : delete b.dataset.eco; if (e === 'saver') b.classList.add('still');
  t.accent2 ? (b.dataset.two = '', s.setProperty('--accent2', t.accent2)) : (delete b.dataset.two, s.setProperty('--accent2', 'var(--accent)'));
  s.setProperty('--font', t.font ? `"${t.font}"` : 'inherit'); s.setProperty('--bright', t.bright ?? 1); s.setProperty('--sat', t.sat ?? 1);
}
// a steady color for anything without a picture of its own
const hueOf = text => { let h = 7; for (const ch of String(text)) h = (h * 31 + ch.codePointAt(0)) % 360; return h; };
function monogram(name) { const n = el('b', { class:'mono' }, [...name.replace(/^[^\p{L}\p{N}]+/u, '')][0]?.toUpperCase() || '?'); n.style.setProperty('--h', hueOf(name)); return n; }
function applyTheme(t, color, style, shape, type) {
  let form = shape || t.shape || 'rounded';
  if (form === 'circle' && !ROUND_OK.includes(type)) form = 'soft';
  document.body.dataset.shape = form;
  const s = document.documentElement.style, a = color || t.accent;
  s.setProperty('--accent', a); s.setProperty('--alpha', (style || t.style) === 'solid' ? 1 : t.opacity); s.setProperty('--radius', t.radius + 'px');
  document.body.dataset.style = style || t.style;
  document.body.classList.toggle('still', t.anim === false); lookTokens(t);
  document.body.dataset.kind = type || '';
}
const STYLES = { blurple:'Blurple', glass:'Dark glass', light:'Light', solid:'Solid', frost:'Frost', midnight:'Midnight', ocean:'Ocean', sunset:'Sunset', forest:'Forest', aurora:'Aurora', neon:'Neon', rgb:'RGB', synthwave:'Synthwave', galaxy:'Galaxy', waves:'Silk waves', clean:'Soft gradient', vivid:'Color rush', clash:'Rival storm', snowfall:'Snowy village', hearth:'By the fire', castle:'Haunted castle' };
const MODES = { '':'My own look', minimal:'Minimal', creative:'Creative' };
const SHAPES = { rounded:'Rounded', sharp:'Sharp', soft:'Extra soft', leaf:'Leaf', drop:'Droplet', cut:'Cut corners', hex:'Hexagon', ticket:'Ticket', arch:'Arch', slant:'Slanted', circle:'Circle' };
const ROUND_OK = ['clock', 'countdown', 'photo'];   // circles only suit widgets with little on them
const NAMES = { globe:'Snow Globe', xtree:'Christmas Tree', mymusic:'My Music', clips:'Game Clips', dock:'Dock', custom:'My design', weather:'Weather', calendar:'Calendar', search:'Search', quick:'Quick Actions', battery:'Battery', favorites:'Favorites', gallery:'Slideshow', lofi:'Lofi Radio', discord:'Discord', applemusic:'Apple Music', ytmusic:'YouTube Music', rune:'RuneLite', wiki:'RuneScape Wiki', claude:'Claude', web:'Web', launcher:'Launcher', spotify:'Spotify', clock:'Clock', folder:'Folder', todo:'To-do', notes:'Notes', system:'System', countdown:'Countdown', photo:'Photo' };
const HINTS = { globe:'Shake it, it snows', xtree:'Decorate it yourself', mymusic:'Your own songs and covers', clips:'New clips as they land', dock:'Your programs on the edge', custom:'Made in Widget Studio', weather:'Your city’s weather', calendar:'This month', search:'Search the web', quick:'Lock, power, settings', battery:'Charge left', favorites:'Your top apps', gallery:'Your pictures', lofi:'Built-in chill music', discord:'Chat and calls', applemusic:'Your Apple Music', ytmusic:'Your YouTube Music', rune:'Game, plugins, music', wiki:'Look up anything', claude:'Open the Claude app', web:'YouTube and more', launcher:'Games and programs', spotify:'Play, skip, volume', clock:'Time and date', folder:'Apps, files, links', todo:'Tick things off', notes:'Quick scribbles', system:'CPU and memory', countdown:'Days until', photo:'A favorite picture' };
const PATHS = { snow:'<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500M4 11l3.300-1-.8-3.400M20 13l-3.300 1 .8 3.400M4 13l3.300 1-.8 3.400M20 11l-3.300-1 .8-3.400"/>', globe:'<circle cx="12" cy="10" r="7"/><path d="M6 19.500h12l-1.200-3.500H7.200zM12 6l2.500 4h-5z"/>', xtree:'<path d="M12 3 7.500 9H9l-3.500 5H8l-3 4.500h14L16 14h2.500L15 9h1.500zM12 18.500V21"/>', mymusic:'<path d="M9 17.500V6l10-2v11.500"/><circle cx="6.500" cy="17.500" r="2.500"/><circle cx="16.500" cy="15.500" r="2.500"/>', minus:'<path d="M5 12h14"/>', pad:'<path d="M7.500 7h9c2.300 0 3.600 1.500 4 3.700l.9 4.800c.4 2.400-2.300 3.700-3.900 2L15.200 15H8.800l-2.300 2.500c-1.600 1.700-4.300.4-3.900-2l.9-4.800C3.900 8.500 5.200 7 7.500 7z"/><path d="M8.500 9.500v3M7 11h3M15 10h.01M17 12h.01"/>', clips:'<rect x="3" y="5" width="18" height="14" rx="3.500"/><path d="m10 9 5 3-5 3z"/>', chat:'<path d="M12 4.500c4.900 0 8.700 3 8.700 6.900s-3.800 6.900-8.700 6.900c-.9 0-1.800-.1-2.600-.3L5 20l.9-3.600c-1.600-1.300-2.600-3-2.600-5C3.300 7.500 7.100 4.500 12 4.500z"/>', flag:'<path d="M6 21V4.500c4-2 7 2 12 0v9c-5 2-8-2-12 0"/>', shuffle:'<path d="M3 7h3.500c5 0 5.500 10 10.500 10h4m-3-3 3 3-3 3M3 17h3.500c1.500 0 2.600-.9 3.500-2.200M13.500 9c.9-1.200 2-2 3.500-2h4m-3-3 3 3-3 3"/>', wrench:'<path d="M14.700 6.300a1 1 0 0 0 0 1.400l1.600 1.600a1 1 0 0 0 1.400 0l3.770-3.770a6 6 0 0 1-7.940 7.940l-6.910 6.910a2.120 2.120 0 0 1-3-3l6.910-6.910a6 6 0 0 1 7.940-7.940z"/>', bin:'<path d="M4 7h16M9 7V4.500h6V7M6 7l1 13h10l1-13M10 11v5.500M14 11v5.500"/>',
  weather:'<circle cx="9" cy="9" r="4"/><path d="M8 19h9a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.500 1.500A3 3 0 0 0 8 19z"/>', calendar:'<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4m8-4v4"/>',
  search:'<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 5 5"/>', quick:'<path d="M13 3 5 13h6l-1 8 9-11h-6z"/>', battery:'<rect x="3" y="8" width="16" height="9" rx="2"/><path d="M22 11v3M6 11v3m3-3v3m3-3v3"/>',
  favorites:'<path d="m12 3 2.700 5.500 6 .9-4.400 4.200 1 6-5.300-2.800-5.300 2.800 1-6L3.300 9.400l6-.9z"/>', gallery:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m5 17 5-5 4 4 2-2 3 3"/><circle cx="15" cy="9.500" r="1.500"/>',
  lofi:'<path d="M4 9h16v10H4zM7 9l10-5"/><circle cx="9" cy="14" r="2.5"/><path d="M15 12.5h2M15 15.5h2"/>',
  discord:'<path d="M4 13v-1a8 8 0 0 1 16 0v1"/><rect x="3" y="13" width="5" height="7" rx="2"/><rect x="16" y="13" width="5" height="7" rx="2"/>',
  ytmusic:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.500"/><path d="m10.700 9.800 3.700 2.200-3.700 2.200z"/>',
  applemusic:'<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  palette:'<path d="M12 3a9 9 0 1 0 0 18c1.500 0 2-1 2-2s-.5-1.500 0-2.500 2-.5 3.500-.5c2 0 3.500-1 3.500-4 0-5-4-9-9-9z"/><path d="M7.500 11h.01M10 7.500h.01M14.500 7.500h.01"/>',
  book:'<path d="M12 6c-2-2-6-2-9-1v14c3-1 7-1 9 1 2-2 6-2 9-1V5c-3-1-7-1-9 1zm0 0v14"/>',
  coins:'<ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v5c0 1.7 2.7 3 6 3M15 7v3"/><ellipse cx="15" cy="14" rx="6" ry="3"/><path d="M9 14v4c0 1.700 2.700 3 6 3s6-1.300 6-3v-4"/>',
  trophy:'<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 4 3 4m10-4h3c0 3-1 4-3 4m-5 4v4m-4 2h8"/>',
  wiki:'<path d="M12 6.500C10 4.800 7 4.500 3.500 4.800v13c3.500-.3 6.500 0 8.500 1.700 2-1.700 5-2 8.500-1.700v-13C17 4.500 14 4.800 12 6.500z"/><path d="M12 6.500v13M6.500 9l2.500.3M6.500 12.300l2.500.3M17.500 9l-2.500.3M17.500 12.300l-2.500.3"/>',
  rune:'<path d="M12 3 4 6v6c0 5 4 8 8 9 4-1 8-4 8-9V6z"/><path d="M12 7v9M9 13h6"/>',
  sword:'<path d="M20 4v4L10 18l-4-4L16 4zM6 14l-2 2 4 4 2-2M5 19l-2 2"/>',
  stop:'<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>',
  muted:'<path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path d="m16 9 6 6m0-6-6 6"/>',
  claude:'<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
  keys:'<rect x="2.500" y="6" width="19" height="12" rx="2.500"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7.500 14h9"/>', save:'<path d="M12 3v10m-4-4 4 4 4-4"/><rect x="3.500" y="15" width="17" height="6" rx="2"/><path d="M17 18h.01"/>',
  thumb:'<path d="M7 11v9H4v-9zM7 11l4-8c1.500 0 2.500 1 2.500 2.500V9H19a2 2 0 0 1 2 2.300l-1.200 7A2 2 0 0 1 17.800 20H7"/>', people:'<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-3.600 2.900-6 6.500-6s6.500 2.400 6.500 6M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500c2.200.8 3.500 2.800 3.500 5.500"/>', shelf:'<path d="M4 4v16M9 4v16M13.500 4.500 18 19.500M4 20h16"/>',
  person:'<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500c.6-4 3.700-6.500 7.500-6.500s6.900 2.500 7.500 6.500"/>', shop:'<path d="M4 9h16l-1 11H5zM8 9V7a4 4 0 0 1 8 0v2"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.400 1.400M5.6 18.400 7 17M17 7l1.400-1.400"/>', moon:'<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"/>', auto:'<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500v17M12 7h6.500M12 11h8.400M12 15h7.800M12 19h4"/>', dock:'<rect x="2.500" y="13" width="19" height="7" rx="2.500"/><path d="M6 16.500h.01M10 16.500h.01M14 16.500h.01M18 16.500h.01"/>', screens:'<rect x="2.500" y="5" width="12" height="9" rx="2"/><path d="M8.500 14v3m-3 0h6M17 9h2.500a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H15"/>',
  external:'<path d="M14 4h6v6m0-6-9 9M19 14v6H4V5h6"/>',
  download:'<path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/>',
  rewind:'<path fill="currentColor" d="M11 6v12l-8-6zm10 0v12l-8-6z"/>', forward:'<path fill="currentColor" d="M13 6v12l8-6zM3 6v12l8-6z"/>',
  full:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>', shrink:'<path d="M9 4v5H4m11-5v5h5M9 20v-5H4m11 5v-5h5"/>',
  emu:'<rect x="6" y="3" width="12" height="18" rx="3"/><rect x="9" y="6" width="6" height="5" rx="1"/><path d="M10 14v3M8.500 15.500h3M15 14.500h.01M14 17h.01"/>',
  rows:'<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.500 6h.01M4.500 12h.01M4.500 18h.01" stroke-width="3"/>', film:'<rect x="4" y="4" width="16" height="16" rx="2.500"/><path d="M8.500 4v16M15.500 4v16M4 9h4.500M4 15h4.500M15.500 9H20M15.500 15H20M8.500 12h7"/>', code:'<path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.500 5l-3 14"/>', brush:'<path d="M20.500 3.500c-4 1-9 5.500-10.500 8.500l2.500 2.500c3-1.500 7-6.500 8-11zM9 13c-2.500 0-3.500 1.700-3.700 3.500-.1 1.300-.8 2.200-2.300 2.500 2.500 2 8.500 1.500 8.500-3z"/>',
  plane:'<path d="M10.500 13.500 3 11l1.500-1.500 7.500.5 4.500-4.500c1-1 3-1.700 3.700-1.200.5.700-.2 2.700-1.200 3.700L14.500 12.500l.5 7L13.500 21z"/>', food:'<path d="M4 11h16v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM2.500 11h19M7 7.500 18 5M12.500 6.300V4.500"/>', bot:'<rect x="4.500" y="8" width="15" height="11" rx="3"/><path d="M12 8V4.500M2.500 12.500v3M21.500 12.500v3M9 12.500v1.500M15 12.500v1.500"/><circle cx="12" cy="4" r="1"/>',
  chart:'<path d="M4 4v14a2 2 0 0 0 2 2h14M9 16v-4M13.500 16V8M18 16v-6"/>', cog:'<circle cx="12" cy="12" r="3"/><path d="m12 2.800 1.800 2.900 3.300-.7.7 3.300 2.900 1.800-1.500 3 1.500 3-2.900 1.800-.7 3.300-3.300-.7L12 21.200l-1.800-2.900-3.300.7-.7-3.300-2.900-1.800 1.500-3-1.500-3 2.900-1.800.7-3.300 3.300.7z" transform="translate(0 -.05)"/>', box:'<path d="M3.500 7.500 12 3l8.500 4.500v9L12 21l-8.500-4.500zM3.500 7.500 12 12l8.500-4.500M12 12v9"/>',
  back:'<path d="M19 12H5m6-6-6 6 6 6"/>',
  launcher:'<path d="M5 15c-1.5 1-2 5-2 5s4-.5 5-2m1-3-3-3c2-5 6-9 13-9 0 7-4 11-9 13z"/><circle cx="14.5" cy="9.5" r="1.5"/>',
  game:'<path d="M7 8h10a4 4 0 0 1 4 4l.5 4a2 2 0 0 1-3.5 1.5L16 15H8l-2 2.5A2 2 0 0 1 2.5 16L3 12a4 4 0 0 1 4-4zM8 10.5v3M6.5 12h3M15.5 11h.01M17.5 13h.01"/>',
  grid:'<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>',
  window:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18"/>',
  star:'<path d="m12 3 2.700 5.5 6 .9-4.400 4.200 1 6-5.300-2.800-5.300 2.800 1-6L3.300 9.400l6-.9z"/>',
  work:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M3 12h18"/>',
  heart:'<path d="M12 20S3 15 3 9a4.5 4.5 0 0 1 9-1.5A4.5 4.5 0 0 1 21 9c0 6-9 11-9 11z"/>',
  music:'<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  refresh:'<path d="M20 11a8 8 0 0 0-14-4.5L4 9m0-5v5h5M4 13a8 8 0 0 0 14 4.5l2-2.5m0 5v-5h-5"/>',
  spotify:'<circle cx="12" cy="12" r="9"/><path d="M7.5 9.5c3.5-1 6.5-.6 9 .9M8 12.8c2.8-.7 5.3-.4 7.3.8M8.5 15.8c2.2-.5 4-.3 5.5.6"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  todo:'<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.7 2.700L16.5 9.5"/>',
  notes:'<path d="M5 3h10l4 4v14H5z"/><path d="M8.5 10h7M8.5 13.5h7M8.5 17h4"/>',
  system:'<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  countdown:'<path d="M7 3h10M7 21h10M8 3c0 5 3 6 4 9-1 3-4 4-4 9m8-18c0 5-3 6-4 9 1 3 4 4 4 9"/>',
  photo:'<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="10" r="1.5"/><path d="m5 18 5-5 4 4 2-2 4 4"/>',
  web:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18"/>',
  file:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
  gear:'<path d="M4 7h10m4 0h2M4 17h2m4 0h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>', plus:'<path d="M12 5v14M5 12h14"/>',
  play:'<path fill="currentColor" d="M8 5.5v13l11-6.5z"/>', pause:'<path fill="currentColor" d="M7 5h3.5v14H7zm6.5 0H17v14h-3.5z"/>',
  next:'<path fill="currentColor" d="M5 6v12l9-6zm11 0h2.5v12H16z"/>', prev:'<path fill="currentColor" d="M19 6v12l-9-6zM5.5 6H8v12H5.5z"/>',
  volume:'<path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9c1.5 1.5 1.5 4.5 0 6m2.5-8.5c3 3 3 8 0 11"/>'
};
function icon(name) {
  const s = el('span', { class:'icon' });   // markup comes only from the constant table above
  s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;
  return s;
}
