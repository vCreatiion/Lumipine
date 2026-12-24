// Theme cards, shared by the Theme Gallery and the launcher's one-tap picker.
function themeCard(t, on, apply) {
  const d = t.data || t, scene = d.picture || (d.style === 'solid' ? '' : `themes/s/${d.style}.jpg`), c = el('button', { class:'tcard' + (on ? ' on' : ''), title:'Use ' + t.name, onclick:apply });
  const show = el('div', { class:'tshow sh-' + d.shape }, el('div', { class:'tw1' }, el('b', {}, '9:41'), el('i')), el('div', { class:'tw2' }, el('i'), el('i'), el('i')), rawFolder(d.folder || { shape:'paper', color:d.accent }));
  for (const n of [show]) { n.style.setProperty('--a', d.accent); n.style.setProperty('--light', ['light','frost'].includes(d.style) ? '#fffffff0' : '#0c0f1ecc'); }
  if (scene) show.style.backgroundImage = `url("${scene}")`; c.style.setProperty('--a', d.accent); c.style.setProperty('--light', ['light','frost'].includes(d.style) ? '#fffffff0' : '#0c0f1ecc');
  const canvas = el('canvas'); show.append(canvas); if (FXK[d.fx?.particles]) requestAnimationFrame(() => { const w = canvas.width = 260, h = canvas.height = 150, g = canvas.getContext('2d'); fxDraw(g, fxScene(d.fx.particles, w, h, 1.6, 3), 4, toneRgb(d.accent)); });
  c.append(show, el('span', { class:'tname' }, t.name)); return c;
}
const sameTheme = (d, now) => now && !now.preset && ['style','accent','shape','radius'].every(k => d[k] === now[k]);
async function themePicker(layer) {   // inside the launcher
  const list = [...(state.themes || []), ...(await api.studio('featured')).filter(x => x.kind === 'theme')], shut = () => { layer.hidden = true; layer.replaceChildren(); };
  let restyle = true; const grid = el('div', { class:'tgrid' });
  const draw = () => grid.replaceChildren(...list.map(t => themeCard(t, sameTheme(t.data, state.theme), async () => { await api.studio('themeApply', { theme:t.data, restyle }); setTimeout(draw, 60); })));
  draw(); layer.replaceChildren(el('div', { class:'menu themes' }, el('div', { class:'orgtop' }, el('b', {}, 'Pick a theme'), el('label', { class:'tick' }, el('input', { type:'checkbox', checked:true, onchange:e => restyle = e.target.checked }), 'Restyle my folders too'), el('button', { onclick:() => api.studio('themeUndo') }, icon('back'), 'Undo'), el('button', { title:'Close', onclick:shut }, icon('close'))), grid)); layer.hidden = false;
}

function rawFolder(look) { folderArt.raw = true; const n = folderArt(look); folderArt.raw = false; return n; }
