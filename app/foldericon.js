async function showFolder(look) {
  folderArt.raw = true; const n = folderArt({ ...look, effect:look.effect === 'glow' ? 'glow' : 'none', anim:'none' }); document.body.replaceChildren(n);
  await Promise.all([...n.querySelectorAll('img')].map(i => i.decode().catch(() => {}))); const r = n.getBoundingClientRect(); n.style.zoom = Math.min(236 / r.width, 220 / r.height);
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return true;
}
