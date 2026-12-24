// The Discord widget view: Discord's own web app in a framed window. Designs style the frame, not Discord itself.
const FRAMES = ['blurple','rgb','neon','aurora','galaxy','synthwave','sunset','ocean','midnight','glass'];
function discordView() {
  const view = el('webview', { class:'page', partition:'persist:discord', allowpopups:'', allowfullscreen:'', src:'https://discord.com/app' });
  let zoom = data().zoom || 0.85;
  view.addEventListener('dom-ready', () => view.setZoomFactor(zoom));
  const size = by => { zoom = Math.min(1.4, Math.max(0.5, zoom + by)); data().zoom = zoom; commit(); view.setZoomFactor(zoom); };
  const badge = el('b', { class:'unread', hidden:true });
  // Discord puts the number of unread mentions at the start of its page title
  view.addEventListener('page-title-updated', e => { const n = e.title.match(/^\((\d+)\)/)?.[1]; badge.textContent = n || ''; badge.hidden = !n; });
  const note = el('div', { class:'dim', hidden:true }, "Discord couldn't load. Check your internet, then press reload.");
  view.addEventListener('did-fail-load', e => { if (e.isMainFrame && e.errorCode !== -3) note.hidden = false; });
  view.addEventListener('did-start-loading', () => note.hidden = true);
  const design = el('select', { class:'looks', title:'Frame design', onchange:() => api.update(id, { style:design.value }) },
    ...FRAMES.map(k => el('option', { value:k }, STYLES[k])));
  design.value = FRAMES.includes(me.style) ? me.style : 'blurple';
  const full = async on => { document.body.classList.toggle('full', await api.fullscreen(id, on)); };
  const nav = (name, title, fn) => el('button', { title, onclick:fn }, icon(name));
  view.addEventListener('enter-html-full-screen', () => { document.body.classList.add('video'); full(true); });
  view.addEventListener('leave-html-full-screen', () => { document.body.classList.remove('video'); full(false); });
  // Call view: a slim always-on-top column with the server list, channels, people in the call and the call buttons
  const slim = el('button', { title:'Slim always-on-top view of your servers and call', onclick:() => {
    const d = data();
    if (d.slim) { d.slim = false; api.resize(id, d.slim_w || 900, d.slim_h || 640); }
    else { d.slim = true; d.slim_w = innerWidth; d.slim_h = innerHeight; api.resize(id, 360, Math.max(innerHeight, 560)); }
    commit(); apply();
  } });
  function apply() {
    slim.textContent = data().slim ? 'Full view' : 'Call view';
    document.body.classList.toggle('slim', !!data().slim);
    api.pin(id, !!data().slim);
    try { view.setZoomFactor(data().slim ? 0.8 : zoom); } catch {}
  }
  view.addEventListener('dom-ready', apply);
  apply();
  body.append(el('div', { class:'bar webbar' }, slim, nav('refresh', 'Reload', () => view.reload()), el('button', { title:'Smaller', onclick:() => size(-0.05) }, 'A−'),
      el('button', { title:'Bigger', onclick:() => size(0.05) }, 'A+'), badge, el('span', { class:'gap' }), design,
      el('button', { title:'Open the Discord desktop app', onclick:async () => { if (!await api.discordApp()) { note.textContent = 'The Discord app was not found on this PC.'; note.hidden = false; } } }, icon('external'), 'App'),
      nav('full', 'Full screen', () => full(!document.body.classList.contains('full')))), note, view);
}
