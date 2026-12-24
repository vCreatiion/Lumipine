// Icon Studio's drawing: a spec goes in, a self-contained picture comes out.
const ICON_TILES = { squircle:'Rounded', circle:'Circle', hex:'Hexagon', shield:'Shield', diamond:'Diamond', none:'No tile' };
const TILE_D = { squircle:'M19 2h26a17 17 0 0 1 17 17v26a17 17 0 0 1-17 17H19A17 17 0 0 1 2 45V19A17 17 0 0 1 19 2z', circle:'M32 2a30 30 0 1 1 0 60 30 30 0 0 1 0-60z', hex:'M20 4.500h24a5 5 0 0 1 4.300 2.500l11.500 22.500a5 5 0 0 1 0 5L48.300 57a5 5 0 0 1-4.300 2.500H20a5 5 0 0 1-4.300-2.500L4.200 34.500a5 5 0 0 1 0-5L15.700 7A5 5 0 0 1 20 4.500z', shield:'M32 2 58 10.500a3 3 0 0 1 2 3V32c0 15-12 25-28 30C16 57 4 47 4 32V13.500a3 3 0 0 1 2-3z', diamond:'M36 3.700 60.300 28a5.600 5.600 0 0 1 0 8L36 60.300a5.600 5.600 0 0 1-8 0L3.700 36a5.600 5.600 0 0 1 0-8L28 3.700a5.600 5.600 0 0 1 8 0z' };
const blend = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const plain = t => String(t).replace(/[&<>"']/g, m => `&#${m.charCodeAt(0)};`);
const LINE_GLYPHS = ['star','heart','game','music','work','grid','window','book','trophy','coins','sword','download','palette','file','gear','launcher','emu','play','volume','web'];
function iconSvg(s, px = 256) {
  const t = s.tone, id = 'k' + (iconSvg.n = (iconSvg.n || 0) + 1), solid = s.bg === 'solid', d = TILE_D[s.tile];
  const hole = blend('#030a0a', t, solid ? .55 : .24), side = blend('#021210', t, .5);
  let g;
  if (s.img) g = `<image href="${s.img}" x="14" y="14" width="36" height="36" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id}p)"/>`;
  else if (s.glyph === 'text') g = `<text class="f" x="32" y="33" dy=".35em" text-anchor="middle" font-family="Segoe UI,Inter,Arial,sans-serif" font-weight="800" font-size="${[0, 32, 24, 17][Math.min(3, [...s.text].length)] || 30}">${plain(s.text || 'A')}</text>`;
  else if (GLYPHS[s.glyph]) g = GLYPHS[s.glyph]; else g = `<g class="u" transform="translate(14 13) scale(1.500)">${PATHS[s.glyph] || PATHS.star}</g>`;
  const at = `translate(32 31) rotate(${s.turn}) scale(${s.size}) translate(-32 -31)`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 -3 70 70" width="${px}" height="${px}"><defs>
  <linearGradient id="${id}t" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="${solid ? blend(t, '#ffffff', .22) : blend('#04100e', t, .5)}"/><stop offset=".55" stop-color="${solid ? t : blend('#030a0a', t, .2)}"/><stop offset="1" stop-color="${solid ? blend(t, '#000000', .3) : blend('#020707', t, .32)}"/></linearGradient>
  <linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="20" y1="13" x2="44" y2="49"><stop offset="0" stop-color="${blend('#ffffff', t, solid ? .06 : .25)}"/><stop offset="1" stop-color="${blend('#ffffff', t, solid ? .2 : .85)}"/></linearGradient>
  <linearGradient id="${id}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${blend('#ffffff', t, .4)}"/><stop offset=".45" stop-color="${t}" stop-opacity=".75"/><stop offset="1" stop-color="${blend('#ffffff', t, .4)}"/></linearGradient>
  <radialGradient id="${id}m"><stop offset="0" stop-color="${t}" stop-opacity=".6"/><stop offset="1" stop-color="${t}" stop-opacity="0"/></radialGradient>${d ? `<clipPath id="${id}c"><path d="${d}"/></clipPath>` : ''}<clipPath id="${id}p"><rect x="14" y="14" width="36" height="36" rx="8"/></clipPath>
  <filter id="${id}b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${(1 + s.glow * 2).toFixed(1)}"/></filter></defs>
  <style>.${id} .k{fill:${hole};stroke:none}.${id} .s,.${id} .c,.${id} .u{fill:none;stroke-linecap:round;stroke-linejoin:round}.${id} .c{stroke:${hole}}.${id} .u{stroke-width:2.100}.${id}.a .f{fill:url(#${id}g)}.${id}.a .s,.${id}.a .u{stroke:url(#${id}g);color:${blend('#ffffff', t, solid ? .1 : .5)}}.${id}.z .f{fill:${side}}.${id}.z .s,.${id}.z .u{stroke:${side};color:${side}}.${id}.z .k,.${id}.z .c{display:none}</style>
  ${d && s.bg !== 'clear' && s.glow > .02 ? `<path d="${d}" fill="none" stroke="${t}" stroke-width="3" opacity="${s.glow}" filter="url(#${id}b)"/>` : ''}
  ${d && s.bg !== 'clear' ? `<g clip-path="url(#${id}c)"><rect width="64" height="64" fill="url(#${id}t)"/><ellipse cx="14" cy="6" rx="34" ry="24" fill="url(#${id}m)"/>${s.pines ? `<ellipse cx="34" cy="58" rx="40" ry="15" fill="url(#${id}m)"/>${PINES}` : ''}</g>` : ''}
  ${d ? `<path d="${d}" fill="none" stroke="url(#${id}r)" stroke-width="1.800"/>` : ''}
  ${s.depth && !s.img ? `<g class="${id} z" transform="translate(-1.300 2) ${at}">${g}</g>` : ''}<g class="${id} a" transform="${at}">${g}</g></svg>`;
}
const iconUrl = (s, px) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(iconSvg(s, px));
async function iconPng(s, px = 512) {
  const img = new Image(); img.src = iconUrl(s, px); await img.decode();
  const c = document.createElement('canvas'); c.width = c.height = px; c.getContext('2d').drawImage(img, 0, 0, px, px); return c.toDataURL('image/png');
}
