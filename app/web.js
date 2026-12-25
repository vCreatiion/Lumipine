// The Web widget view: a small browser. Uses el/icon from common.js and the helpers in widget.js.
const SITES = [['YouTube','https://www.youtube.com'], ['Twitch','https://www.twitch.tv'], ['Reddit','https://www.reddit.com'], ['Google','https://www.google.com']];
const ENGINES = { google:['Google','https://www.google.com/search?q='], duck:['DuckDuckGo','https://duckduckgo.com/?q='], bing:['Bing','https://www.bing.com/search?q='] };
function toUrl(text, engine) {
  const v = text.trim();
  if (/^https?:\/\//i.test(v)) return v;
  if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(v)) return 'https://' + v;
  return ENGINES[engine || 'google'][1] + encodeURIComponent(v);
}
function webView() {
  if (!data().inside) return mineView();
  const d = data();
  const view = el('webview', { class:'page', partition:'persist:web', allowpopups:'', allowfullscreen:'', src:d.url || d.home || SITES[0][1] });
  const address = el('input', { class:'field', placeholder:'Search or type a web address', spellcheck:false });
  const nav = (name, title, fn) => el('button', { title, onclick:fn }, icon(name));
  const go = url => view.loadURL(url).catch(() => {});
  address.onfocus = () => address.select();
  address.onkeydown = e => { if (e.key === 'Enter' && address.value.trim()) { go(toUrl(address.value, d.engine)); address.blur(); } };
  const engine = el('select', { title:'Search with', onchange:() => { d.engine = engine.value; commit(); } },
    ...Object.entries(ENGINES).map(([k, [n]]) => el('option', { value:k }, n)));
  engine.value = d.engine || 'google';
  const note = el('span', { class:'dim' });
  async function addonList() {
    const rows = el('div', { class:'ws-list one' }, el('div', { class:'dim empty' }, 'Looking for your add-ons…'));
    const status = el('div', { class:'dim' });
    const sheet = el('div', { class:'sheet' },
      el('div', { class:'bar' }, el('button', { title:'Back', onclick:() => { sheet.remove(); view.reload(); } }, icon('back')), el('b', {}, 'Add-ons')),
      el('div', { class:'dim' }, 'Switch on an add-on to try it in this widget. Some will not work here, and their settings do not carry over. For all of them, use “Open in my browser”.'),
      status, rows);
    $('#card').append(sheet);
    async function draw() {
      const items = await api.addons();
      rows.replaceChildren(...items.map(a => el('label', { class:'addon' },
        el('input', { type:'checkbox', checked:a.on, onchange:async e => {
          e.target.disabled = true;
          const error = await api.addonSet(a.id, e.target.checked);
          status.textContent = error ? `${a.name} doesn't work here: ${error}` : '';
          draw();
        } }),
        el('span', {}, a.name, el('small', {}, a.browser)),
        a.page ? el('button', { onclick:e => { e.preventDefault(); api.addonOpen(a.id); } }, 'Open') : null)));
      if (!items.length) rows.append(el('div', { class:'dim empty' }, 'No add-ons found in Chrome, Edge, Brave, Vivaldi or Opera.'));
    }
    draw();
  }
  const seen = e => {
    if (e.isMainFrame === false) return;
    d.url = view.getURL(); if (document.activeElement !== address) address.value = d.url; commit();
  };
  view.addEventListener('did-navigate', seen);
  view.addEventListener('did-navigate-in-page', seen);
  // a video's own full screen button fills the monitor
  const full = async on => { document.body.classList.toggle('full', await api.fullscreen(id, on)); };
  view.addEventListener('enter-html-full-screen', () => { document.body.classList.add('video'); full(true); });
  view.addEventListener('leave-html-full-screen', () => { document.body.classList.remove('video'); full(false); });
  body.append(
    el('div', { class:'bar webbar' }, nav('back', 'Back', () => view.canGoBack() && view.goBack()), nav('refresh', 'Reload', () => view.reload()),
      address, nav('full', 'Full screen', () => full(!document.body.classList.contains('full'))),
      nav('external', 'Open in my default browser', () => api.openMine(view.getURL()))),
    el('div', { class:'sites' }, ...SITES.map(([n, u]) => el('button', { onclick:() => go(u) }, n)),
      el('button', { title:'Start on this page from now on', onclick:() => { d.home = view.getURL(); commit(); note.textContent = 'Saved as home'; setTimeout(() => note.textContent = '', 2000); } }, 'Set home'),
      el('button', { onclick:() => go(d.home || SITES[0][1]) }, 'Home'), el('button', { onclick:addonList }, 'Add-ons'), engine, el('button', { title:'Go back to using your default browser', onclick:() => { d.inside = false; commit(); render(); } }, 'Use my browser'), note),
    view);
}
// A real program held inside a widget: Discord, or the user's own browser.
function appZone({ key, name, open, other }) {
  const box = el('div', { class:'dockzone' }); let on = false; const room = () => { const r = box.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height }; }, say = (title, text, ...b) => box.replaceChildren(el('div', {}, el('b', {}, title), el('span', {}, text), el('div', { class:'row' }, ...b.filter(Boolean)))), again = () => el('button', { class:'playbig', onclick:() => z.show() }, icon('refresh'), 'Show it again');
  new ResizeObserver(() => { if (on && box.isConnected) api.dockMove(room()); }).observe(box);
  const z = { box, off:null, start:fn => say(name, 'It sits right here in the widget, signed in as you.', el('button', { class:'playbig', onclick:fn }, icon('play'), 'Show ' + name)), hide() { if (on) api.dockLeave(); on = false; },
    async show(open2 = open) { on = true; z.last = open2; say(`Opening ${name}…`, 'It shows up right here, already signed in.', other); await new Promise(r => setTimeout(r, 60)); const r = await open2(room()); if (r === 'missing') { on = false; say(`${name} wasn't found`, 'It may not be installed on this PC.', other); } if (r === 'outside') { on = false; say(`${name} is open`, "It opened in its own window, because it can't sit in here on this PC.", other); } } };
  appZone.now = z; z.heard = m => { if (m.key !== key || !on) return; if (m.state === 'slow') say(`${name} is still starting`, 'It may be updating. It moves in here when it is ready.', other); if (m.state === 'closed' || m.state === 'none') { on = false; if (z.closed) return z.closed(); say(m.state === 'closed' ? `${name} was closed` : `${name} didn't show a window`, 'Press the button to bring it back.', again(), other); } };
  if (!appZone.ears) { appZone.ears = true; api.onDockin(m => appZone.now?.heard(m)); } return z;
}
// pages from the user's own browser, with their sign-ins and add-ons
function mineHere(url, name, home) {
  const z = appZone({ key:'browser', name, open:r => api.dockApp('browser', url, r) }), back = () => { z.hide(); page.remove(); }, page = el('div', { class:'minepage' }, el('div', { class:'webtop' }, el('button', { title:'Back', onclick:back }, icon('back'), home), el('span', { class:'gap' }), el('button', { title:'Give the page its own window', onclick:back }, icon('external'), 'Let go')), z.box);
  z.closed = back; $('#card').append(page); z.show();
}
// The default view: a start page whose links open in the user's own default browser.
function mineView() {
  const d = data();
  d.sites ||= SITES.map(([name, url]) => ({ name, url }));
  const title = el('div', { class:'mybrowser' }, 'Your default browser'), note = el('div', { class:'dim' });
  let browser = 'Your browser', can = false; api.defaultBrowser().then(n => { if (n) title.textContent = browser = n; }); api.dockApp('has').then(h => can = !!h?.can);
  const open = async url => { if (can) return mineHere(url, browser, 'Start page'); note.textContent = 'Opening…'; note.textContent = await api.openMine(url) || ''; };
  const address = el('input', { class:'field big-search', placeholder:'Search or type a web address, then press Enter', spellcheck:false });
  address.onkeydown = e => { if (e.key === 'Enter' && address.value.trim()) { open(toUrl(address.value, d.engine)); address.value = ''; } };
  const tiles = el('div', { class:'dial' });
  function draw() {
    const face = s => { const m = monogram(s.name); api.icon(s.url).then(u => u && m.replaceWith(el('b', { class:'mono real' }, el('img', { src:u, draggable:false })))); return m; };
    tiles.replaceChildren(...d.sites.map((s, i) => el('div', { class:'site', tabIndex:0, title:s.url, onclick:() => open(s.url) },
      face(s), el('span', {}, s.name),
      el('button', { title:'Remove', onclick:e => { e.stopPropagation(); d.sites.splice(i, 1); commit(); draw(); } }, icon('close')))),
      el('div', { class:'site', tabIndex:0, onclick:() => { add.hidden = !add.hidden; add.focus(); } }, el('i', {}, '+'), el('span', {}, 'Add site')));
  }
  const add = el('input', { class:'field', placeholder:'Web address to add, then press Enter', hidden:true });
  add.onkeydown = e => {
    if (e.key !== 'Enter' || !add.value.trim()) return;
    const url = toUrl(add.value, d.engine);
    let host; try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { note.textContent = "That address doesn't look right."; return; }
    d.sites.push({ name:host.split('.')[0], url }); add.value = ''; add.hidden = true; commit(); draw();
  };
  const engine = el('select', { class:'looks', title:'Search with', onchange:() => { d.engine = engine.value; commit(); } },
    ...Object.entries(ENGINES).map(([k, [n]]) => el('option', { value:k }, n)));
  engine.value = d.engine || 'google';
  draw();
  body.append(el('div', { class:'starthead' }, title, el('div', { class:'dim' }, 'Pages open right here, with your sign-ins and add-ons')), el('label', { class:'searchbox' }, icon('search'), address), el('div', { class:'scroll' }, tiles), add, note,
    el('div', { class:'row' }, engine, el('button', { title:'Show pages inside the widget instead', onclick:() => { d.inside = true; commit(); render(); } }, 'Browse inside widget')));
}
