// The Launcher widget view. Uses el/icon from common.js and the helpers in widget.js.
const TAB_ICONS = ['folder', 'star', 'game', 'work', 'heart', 'music'];
const SIDE = { all:['all',165], steam:['pad',205], epic:['shop',265], app:['apps',190], emu:['handheld',330], workshop:['puzzle',38], mods:['mods',12], watch:['watch',345], get:['get',130], files:['folder',45], folder:['folder',210], star:['favorites',48], game:['pad',285], work:['briefcase',28], heart:['heart',345], music:['applemusic',310] };
// what each store offers: its web pages, shown right here, and shortcuts into its own app
const STORES = {
  steam:{ name:'Steam', web:{ store:['Store','https://store.steampowered.com/'], community:['Community','https://steamcommunity.com/'], chat:['Chat','https://steamcommunity.com/chat/'], market:['Market','https://steamcommunity.com/market/'] }, acts:[['downloads','Downloads','download'], ['friends','Friends','people'], ['settings','Settings','cog'], ['big','Big Picture','full']] },
  epic:{ name:'Epic Games', web:{ store:['Store','https://store.epicgames.com/'], free:['Free games','https://store.epicgames.com/free-games'] }, acts:[['library','Library','grid'], ['store','Store in the app','shop']] },
  gog:{ name:'GOG', web:{ store:['Store','https://www.gog.com/'], games:['My GOG games','https://www.gog.com/account'] }, acts:[] }, ubi:{ name:'Ubisoft Connect', web:{ store:['Store','https://store.ubisoft.com/'] }, acts:[] }, ea:{ name:'EA', web:{ store:['Store','https://www.ea.com/games'] }, acts:[] }, bnet:{ name:'Battle.net', web:{ store:['Store','https://shop.battle.net/'] }, acts:[] } };
Object.assign(SIDE, { gog:['shop',285], ubi:['shop',220], ea:['shop',5], bnet:['shop',200] });
// pages shown by the store's own program when it is installed: [page, name, what to ask it for]
const INAPP = { steam:[['library','Library'], ['store','Store'], ['community','Community'], ['market','Market'], ['downloads','Downloads'], ['profile','My profile']], epic:[['library','Library'], ['store','Store']], gog:[['open','GOG Galaxy']], ubi:[['open','Ubisoft Connect']], ea:[['open','EA app']], bnet:[['open','Battle.net']] };
function launcherView() {
  const d = data();
  d.folders ||= [{ id:'fav', name:'Favorites', icon:'star', items:[] }];
  d.overrides ||= {};
  d.tab ||= 'all'; for (const k in d.pages || {}) if (String(d.pages[k]).startsWith('app:')) d.pages[k] = 'games';
  let library = [], loading = true, query = '';
  const save = () => commit();
  const folder = () => d.folders.find(f => f.id === d.tab);
  const nameOf = it => d.overrides[it.id]?.name || it.name;
  const BUILTIN = [['all','All','grid'], ['steam','Steam','game'], ['epic','Epic','launcher'], ['app','Programs','window'], ['emu','Emulators','emu'],
    ['workshop','Workshop','work'], ['mods','Mods','wrench'], ['watch','Watch','film'], ['get','Install','download'], ['files','Files','folder']];
  const SOURCES = { gog:'GOG', ubi:'Ubisoft', steam:'Steam', epic:'Epic', app:'Program', file:'Shortcut', emu:'Emulated' }, retroBox = el('div', { class:'retrobox', hidden:true });
  const belongs = (x, t) => t === 'get' ? x.installed === false : x.installed !== false && (t === 'all' || (t === 'workshop' ? x.workshop : x.source === t));

  const tabs = el('nav', { class:'side' });
  const search = el('input', { class:'field', placeholder:'Search your library' });
  const grid = el('div', { class:'tiles' }), status = el('div', { class:'dim status' });
  const layer = el('div', { class:'layer', hidden:true });
  const shut = () => { layer.classList.remove('free'); layer.hidden = true; layer.replaceChildren(); };
  layer.onpointerdown = e => { if (e.target === layer) shut(); };

  let spot = null; body.addEventListener('pointerdown', e => { spot = [e.clientX, e.clientY]; }, true);
  function menu(title, rows) {   // opens where the pointer is, and stays inside the window
    const m = el('div', { class:'menu pop', role:'menu' }, el('b', {}, title),
      ...rows.map(([label, glyph, fn]) => el('button', { role:'menuitem', class:/^(remove|delete|uninstall|hide)/i.test(label) ? 'danger' : '', onclick:() => { shut(); fn(); } }, el('i', {}, icon(glyph)), el('span', {}, label))));
    m.onkeydown = e => { const l = [...m.querySelectorAll('button')], i = l.indexOf(document.activeElement), to = { ArrowDown:i + 1, ArrowUp:i - 1, Home:0, End:l.length - 1 }[e.key]; if (to !== undefined) { e.preventDefault(); l[(to + l.length) % l.length].focus(); } if (e.key === 'Escape') shut(); };
    layer.replaceChildren(m); layer.hidden = false; const L = layer.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    if (spot && L.width > w + 40) { layer.classList.add('free'); m.style.left = Math.max(10, Math.min(spot[0] - L.left + 4, L.width - w - 10)) + 'px'; m.style.top = Math.max(10, Math.min(spot[1] - L.top + 4, L.height - h - 10)) + 'px'; } m.querySelector('button')?.focus({ preventScroll:true });
  }
  function ask(title, value, done) {
    const input = el('input', { class:'field', value, maxLength:40 });
    const ok = () => { const v = input.value.trim(); shut(); if (v) done(v); };
    input.onkeydown = e => { if (e.key === 'Enter') ok(); if (e.key === 'Escape') shut(); };
    layer.classList.remove('free'); layer.replaceChildren(el('div', { class:'menu' }, el('b', {}, title), input, el('button', { onclick:ok }, 'Save')));
    layer.hidden = false; input.focus(); input.select();
  }

  const newFolder = then => ask('New folder', '', name => {
    const f = { id:'f' + Date.now().toString(36), name, icon:'folder', items:[] };
    d.folders.push(f); then?.(f); d.tab = f.id; save(); draw();
  });
  const addTo = (f, it) => {
    if (!f.items.some(x => x.id === it.id)) f.items.push({ id:it.id, name:it.name, path:it.custom ? it.path : undefined });
    save(); draw();
  };
  function folderMenu(f) {
    menu(f.name, [
      ['Rename folder', 'notes', () => ask('Rename folder', f.name, v => { f.name = v; save(); draw(); })],
      ['Change folder icon', f.icon, () => { f.icon = TAB_ICONS[(TAB_ICONS.indexOf(f.icon) + 1) % TAB_ICONS.length]; save(); draw(); folderMenu(f); }],
      ['Delete folder', 'close', () => menu(`Delete "${f.name}"?`, [
        ['Yes, delete it', 'close', () => { d.folders = d.folders.filter(x => x !== f); d.tab = 'all'; save(); draw(); }],
        ['Keep it', 'folder', () => {}]])]
    ]);
  }
  function madeIcons(done) {   // pictures from Icon Studio
    const grid = el('div', { class:'folds' }, ...state.icons.map(i => { const b = el('button', { class:'fold', onclick:async () => { const u = await api.thumb(i.file); shut(); if (u) done(u); } }, el('span', {}, i.name)); api.fileUrl(i.file).then(u => b.prepend(el('img', { src:u, width:56, height:56 }))); return b; }));
    layer.replaceChildren(el('div', { class:'menu wide' }, el('b', {}, 'Icons you made'), grid)); layer.hidden = false;
  }
  function itemMenu(it) {
    const f = folder(), o = () => d.overrides[it.id] ||= {};
    menu(nameOf(it), [
      ...(it.source === 'steam' ? [['Workshop content', 'work', () => workshop(it)], ['Steam options…', 'game', () => menu(nameOf(it), [['Open its page in Steam', 'external', 'page'], ['Store page', 'shop', 'shop'], ['Community hub', 'people', 'hub'], ['Achievements', 'trophy', 'achievements'], ...(it.installed === false ? [] : [['Properties', 'cog', 'props'], ['Check files for problems', 'refresh', 'verify'], ['Uninstall…', 'close', 'uninstall']])].map(([n, g, a]) => [n, g, () => told('steam', api.storeAct('steam', a, it.id.slice(6)))]))]] : []),
      ...(['steam','epic','gog','ubi'].includes(it.source) && it.installed !== false ? [['Mods', 'wrench', () => { d.modGame = it.id; d.tab = 'mods'; save(); draw(); }]] : []),
      ...(it.source === 'emu' ? emu.emulators.filter(x => x.systems.includes(it.system)).map(x => [`Always run with ${x.name}`, 'play', () => api.emuChoose(it.id, x.key)]) : []),
      ...d.folders.filter(x => x !== f).map(x => [`Add to ${x.name}`, x.icon, () => addTo(x, it)]),
      ['Add to a new folder…', 'plus', () => newFolder(x => x.items.push({ id:it.id, name:it.name, path:it.custom ? it.path : undefined }))],
      ...(f ? [['Remove from this folder', 'close', () => { f.items = f.items.filter(x => x.id !== it.id); save(); draw(); }]] : []),
      ...(it.source === 'emu' ? [['Find mods for this game', 'wrench', () => { d.modGame = it.id; d.tab = 'mods'; save(); draw(); }]] : []),
      ...(it.installed === false || it.source === 'app' || it.source === 'emu' ? [] : [['Controller layout…', 'game', () => api.panelAt('pads', { id:it.id, name:nameOf(it) })]]),
      ...(it.installed === false ? [] : [['Set a keyboard shortcut…', 'keys', () => api.panelAt('hotkeys', { action:'launch', arg:it.custom ? it.path : it.id, label:nameOf(it) })]]),
      ['Rename', 'notes', () => ask('Rename', nameOf(it), v => { o().name = v; save(); draw(); })],
      ...(state.icons?.length ? [['Use an icon I made…', 'star', () => madeIcons(url => { o().icon = url; save(); draw(); })]] : []),
      ['Change icon…', 'photo', async () => { const [p] = await api.pick('image'); const img = p && await api.thumb(p); if (img) { o().icon = img; save(); draw(); } }],
      ...(d.overrides[it.id] ? [['Reset name and icon', 'refresh', () => { delete d.overrides[it.id]; save(); draw(); }]] : [])
    ]);
  }

  // tries each picture in turn, so a missing cover never leaves a broken tile
  function firstThatLoads(urls, done) { const next = i => { if (i >= urls.length) return done(null); const img = new Image(); img.onload = () => img.naturalWidth > 1 ? done(img) : next(i + 1); img.onerror = () => next(i + 1); img.src = urls[i]; }; next(0); }
  async function paintArt(art, it) {
    if (it.custom) { const u = await api.icon(it.path); if (u) iconArt(art, u); return; }
    const c = await api.cover(it.id);
    firstThatLoads(c.urls, img => {
      if (img) { img.className = 'cover-art'; img.draggable = false; art.replaceChildren(img); return; }
      if (!c.header) return c.icon && iconArt(art, c.icon);
      firstThatLoads([c.header], h => { if (!h) return c.icon && iconArt(art, c.icon); h.className = 'wideart'; h.draggable = false; const blur = el('i', { class:'blur' }); blur.style.backgroundImage = `url("${h.src}")`; art.replaceChildren(blur, h); });
    });
  }
  function iconArt(art, url) { const blur = el('i', { class:'blur' }); blur.style.backgroundImage = `url("${url}")`; art.classList.add('own'); art.replaceChildren(blur, el('img', { src:url, draggable:false })); }
  const watcher = new IntersectionObserver(seen => seen.forEach(s => {
    if (!s.isIntersecting) return;
    watcher.unobserve(s.target);
    paintArt(s.target, s.target.item);
  }), { root:grid });

  function tile(it) {
    const flat = it.source === 'app' || it.source === 'file';
    const art = el('div', { class:'art' }, monogram(nameOf(it)));
    const own = d.overrides[it.id]?.icon;
    if (own) art.replaceChildren(el('img', { src:own, draggable:false, class:'cover-art' }));
    else { art.item = it; watcher.observe(art); }
    const open = () => d.tab === 'workshop' ? workshop(it) : null;
    const node = el('div', { class:'tile' + (flat ? ' flat' : '') + (it.missing ? ' missing' : '') + (it.installed === false ? ' get' : ''), title:it.missing ? nameOf(it) + ' (not installed)' : nameOf(it), tabIndex:0 },
      el('div', { class:'frame' }, art, el('i', { class:'go' }, icon(d.tab === 'workshop' ? 'work' : it.installed === false ? 'download' : 'play'))), el('span', {}, nameOf(it)), it.system && d.tab !== 'emu' ? el('em', {}, it.system) : d.tab === 'workshop' ? el('em', {}, icon('box'), it.workshop === true ? 'Open' : `${it.workshop} item${it.workshop === 1 ? '' : 's'}`) : null, it.installed === false ? el('em', {}, icon('download'), 'Install') : !flat && !it.system && d.tab === 'all' ? el('em', { class:'from' }, SOURCES[it.source]) : null,
      el('button', { class:'more', title:'Options', onclick:e => { e.stopPropagation(); itemMenu(it); } }, '⋯'));
    node.onclick = async () => {
      if (d.tab === 'workshop') return open();
      start(it);
    };
    node.onkeydown = e => { if (e.key === 'Enter') node.click(); };
    node.oncontextmenu = e => { e.preventDefault(); itemMenu(it); };
    return node;
  }
  // the big picture at the top: what you played last, or something to try
  let pick = null;
  function hero(library) {
    const games = library.filter(x => x.installed !== false && ['steam','epic','gog','ubi','emu'].includes(x.source)), it = games.find(x => x.id === pick) || games.find(x => x.id === d.recent?.[0]) || games[0]; if (!it) return null;
    const back = el('div', { class:'heroart' }), n = el('div', { class:'herobox' }, back); n.style.setProperty('--h', hueOf(nameOf(it))); n.item = it;
    api.cover(it.id, true).then(w => firstThatLoads(w.urls, img => { if (img) back.style.backgroundImage = `url("${img.src}")`; else api.cover(it.id).then(c => firstThatLoads(c.urls, k => { if (k) { back.style.backgroundImage = `url("${k.src}")`; back.classList.add('soft'); } })); }));
    const at = d.played?.[it.id], days = at ? Math.floor((new Date().setHours(0,0,0,0) - new Date(at).setHours(0,0,0,0)) / 864e5) : -1;
    n.append(el('div', { class:'herotext' }, el('small', {}, [it.system || SOURCES[it.source], days === 0 ? 'Played today' : days === 1 ? 'Played yesterday' : days > 1 ? `Played ${days} days ago` : 'Ready to play'].join('  ·  ')), el('b', {}, nameOf(it)),
      el('div', { class:'row' }, el('button', { class:'playbig', onclick:() => start(it) }, icon('play'), 'Play'), el('button', { title:'Options', onclick:() => itemMenu(it) }, '⋯'), games.length > 1 ? el('button', { title:'Pick a random game', onclick:() => { const rest = games.filter(g => g !== it); pick = rest[Math.random() * rest.length | 0].id; draw(); } }, icon('refresh'), 'Surprise me') : null)));
    return n;
  }
  async function start(it) {
    status.textContent = it.installed === false ? `Opening ${it.source === 'steam' ? 'Steam' : 'Epic'} to install ${nameOf(it)}…` : 'Starting ' + nameOf(it) + '…';
    const error = await (it.custom ? api.open(it.path) : api.launch(it.id));
    if (!error && it.installed !== false) { d.recent = [it.id, ...(d.recent || []).filter(x => x !== it.id)].slice(0, 9); (d.played ||= {})[it.id] = Date.now(); save(); }
    if (error) status.textContent = it.source === 'emu' ? error : "Couldn't start " + nameOf(it); else setTimeout(() => { if (status.textContent.startsWith('Starting')) status.textContent = ''; }, 2500);
  }
  async function workshop(game) {
    const appid = game.id.slice(6), list = el('div', { class:'ws-list' }, ...Array.from({ length:8 }, () => el('div', { class:'skel land' })));
    const find = el('input', { class:'field', placeholder:'Search your Workshop items' }), stats = el('small', {}, 'Loading…'), art = el('div', { class:'heroart' });
    const by = el('select', { class:'looks', title:'Sort by' }, el('option', { value:'title' }, 'A to Z'), el('option', { value:'updated' }, 'Newest first'), el('option', { value:'size' }, 'Biggest first'));
    const sheet = el('div', { class:'sheet' },
      el('div', { class:'herobox wshero' }, art, el('button', { class:'heroback', title:'Back', onclick:() => sheet.remove() }, icon('back')), el('div', { class:'herotext' }, el('small', {}, 'Steam Workshop'), el('b', {}, nameOf(game)), el('div', { class:'row' }, el('button', { class:'playbig', onclick:() => start(game) }, icon('play'), 'Play'), el('button', { onclick:() => api.workshopOpen(appid, null, 'browse') }, icon('external'), 'Get more items'), stats))),
      el('div', { class:'bar' }, el('label', { class:'searchbox' }, icon('search'), find), by), list);
    sheet.style.setProperty('--h', hueOf(nameOf(game))); $('#card').append(sheet);
    api.cover(game.id, true).then(c => firstThatLoads(c.urls, img => { if (img) art.style.backgroundImage = `url("${img.src}")`; }));
    const items = await api.workshop(game.id), mb = n => n > 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : (n / 1048576).toFixed(1) + ' MB', total = items.reduce((n, i) => n + i.size, 0);
    stats.textContent = items.length ? `${items.length} item${items.length === 1 ? '' : 's'}${total ? '  ·  ' + mb(total) : ''}` : '';
    const picture = i => { const gap = () => el('div', { class:'noimg' }, icon('box')); if (!i.preview) return gap(); const p = el('img', { src:i.preview, loading:'lazy', draggable:false, onerror:() => p.replaceWith(gap()) }); return p; };
    const day = i => i.updated ? new Date(i.updated * 1000).toLocaleDateString([], { month:'short', day:'numeric', year:'numeric' }) : '';
    function detail(i) {
      const fact = (k, v) => v ? el('div', {}, el('small', {}, k), el('b', {}, v)) : null;
      const view = el('div', { class:'sheet' }, el('div', { class:'bar' }, el('button', { title:'Back', onclick:() => view.remove() }, icon('back')), el('b', {}, nameOf(game) + ' Workshop')),
        el('div', { class:'wsview' }, el('div', { class:'wsleft' }, picture(i), el('div', { class:'facts' }, ...[fact('Size', i.size ? mb(i.size) : ''), fact('Updated', day(i))].filter(Boolean)), el('div', { class:'row' }, el('button', { class:'playbig', onclick:() => api.workshopOpen(appid, i.id, 'page') }, icon('external'), 'Workshop page'), el('button', { onclick:() => api.workshopOpen(appid, i.id, 'folder') }, icon('folder'), 'Files'))),
          el('div', { class:'wsright' }, el('h2', {}, i.title), i.tags?.length ? el('div', { class:'tags' }, ...i.tags.map(t => el('span', {}, t))) : null, el('p', {}, i.description || 'The author left no description.'))));
      $('#card').append(view);
    }
    const show = () => {
      const q = find.value.trim().toLowerCase(), found = items.filter(i => i.title.toLowerCase().includes(q)).sort((a, b) => by.value === 'title' ? a.title.localeCompare(b.title) : b[by.value] - a[by.value]);
      list.replaceChildren(...found.map(i => el('div', { class:'ws', tabIndex:0, onclick:() => detail(i), onkeydown:e => { if (e.key === 'Enter') detail(i); } }, picture(i),
        el('b', { title:i.title }, i.title), el('small', {}, i.description || 'No description.'), el('div', { class:'wsfoot' }, i.size ? mb(i.size) : '', el('span', {}, day(i))))));
      if (!found.length) list.append(el('div', { class:'blank' }, icon(items.length ? 'search' : 'box'), items.length ? 'No matches.' : 'No Workshop items are downloaded for this game yet.'));
    };
    find.oninput = by.onchange = show; show();
  }
  // ---- banner on top of each tab ----
  const told = async (k, p) => { const r = await p; if (r === 'missing') { status.textContent = `${STORES[k].name} isn't installed on this PC. Its store page still works here.`; setTimeout(() => status.textContent = '', 6000); } };
  const ABOUT = { gog:'GOG games on this PC', ubi:'Ubisoft games on this PC', ea:'EA games show under Programs', bnet:'Battle.net games show under Programs', steam:'Everything in your Steam library', epic:'Everything in your Epic library', app:'Programs installed on this PC', emu:'Your retro games, sorted by console', workshop:'Mods and creations you have downloaded', get:'Games you own that are not on this PC yet' };
  function banner(key, title, count) {
    const [, h] = SIDE[key], face = sideIcon(key), n = el('div', { class:'banner' }, face, el('div', { class:'bantext' }, el('b', {}, title), el('small', {}, loading ? 'Scanning…' : `${ABOUT[key]}  ·  ${count}`)), el('div', { class:'row' }, ...{
      ...(STORES[key] ? { [key]:[el('button', { class:'playbig', title:'Shows the real app inside this tab, signed in as you', onclick:() => { (d.pages ||= {})[key] = 'app:' + INAPP[key][0][0]; if (d.useWeb) delete d.useWeb[key]; save(); draw(); } }, icon('window'), `Open ${STORES[key].name}`), ...STORES[key].acts.map(([a, n, g]) => el('button', { title:n, onclick:() => told(key, api.storeAct(key, a)) }, icon(g), n))] } : {}),
      emu:[el('button', { onclick:() => addEmu('folder') }, icon('plus'), 'Game folder'), el('button', { onclick:() => addEmu('emulator') }, icon('plus'), 'Emulator')] }[key] || [])); n.style.setProperty('--h', h); face.classList.remove('small'); return n;
  }
  // ---- names view: a list on the left, everything about the selected one on the right ----
  let chosen = null;
  function names(items, groupOf) {
    const side = el('div', { class:'nlist', tabIndex:0 }), info = el('div', { class:'ninfo' }); let group = null, rows = [];
    const choose = (it, row) => { chosen = it.id; rows.forEach(r => r.classList.toggle('on', r === row)); info.replaceChildren(...about(it)); info.scrollTop = 0; };
    for (const it of items) {
      const g = groupOf(it); if (g !== group) { group = g; if (g) side.append(el('h5', {}, g)); }
      const pic = el('div', { class:'art nicon' }, monogram(nameOf(it))); pic.item = it; pic.small = true; watcher.observe(pic);
      const row = el('button', { class:'nrow' + (it.installed === false ? ' away' : ''), title:nameOf(it), onclick:() => choose(it, row), ondblclick:() => start(it), oncontextmenu:e => { e.preventDefault(); itemMenu(it); } }, pic, el('span', {}, nameOf(it)), it.installed === false ? icon('download') : null); row.it = it; rows.push(row); side.append(row);
    }
    side.onkeydown = e => { const i = rows.findIndex(r => r.classList.contains('on')), j = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : -1; if (rows[j]) { e.preventDefault(); choose(rows[j].it, rows[j]); rows[j].scrollIntoView({ block:'nearest' }); } if (e.key === 'Enter' && rows[i]) { e.preventDefault(); start(rows[i].it); } };
    const first = rows.find(r => r.it.id === chosen) || rows[0]; if (first) choose(first.it, first); return el('div', { class:'split' }, side, info);
  }
  function about(it) {
    const flat = it.source === 'app' || it.source === 'file', at = d.played?.[it.id], back = el('div', { class:'heroart' }), box = el('div', { class:'herobox' + (flat ? ' flat' : '') }, back), away = it.installed === false; box.style.setProperty('--h', hueOf(nameOf(it)));
    if (flat) { const a = el('div', { class:'art' }, monogram(nameOf(it))); paintArt(a, it); box.append(a); }
    else api.cover(it.id, true).then(w => firstThatLoads(w.urls, img => { if (img) back.style.backgroundImage = `url("${img.src}")`; else api.cover(it.id).then(c => firstThatLoads(c.urls, k => { if (k) { back.style.backgroundImage = `url("${k.src}")`; back.classList.add('soft'); } })); }));
    const fact = (k, v) => el('div', {}, el('small', {}, k), el('b', {}, v)), own = d.folders.filter(f => f.items.some(x => x.id === it.id)).map(f => f.name);
    return [box, el('h2', {}, nameOf(it)), el('div', { class:'row' }, el('button', { class:'playbig', onclick:() => start(it) }, icon(away ? 'download' : 'play'), away ? 'Install' : flat ? 'Open' : 'Play'), ['steam','epic','gog','ubi'].includes(it.source) && !away ? el('button', { onclick:() => { d.modGame = it.id; d.tab = 'mods'; save(); draw(); } }, icon('wrench'), 'Mods') : null, it.workshop ? el('button', { onclick:() => workshop(it) }, icon('box'), `Workshop (${it.workshop === true ? '' : it.workshop})`.replace(' ()', '')) : null, el('button', { onclick:() => itemMenu(it) }, '⋯  More')),
      el('div', { class:'facts' }, fact('From', it.system || SOURCES[it.source]), fact('Status', it.missing ? 'Missing' : away ? 'Not installed' : 'Installed'), fact('Last opened', at ? new Date(at).toLocaleDateString([], { month:'short', day:'numeric' }) : 'Not yet'), own.length ? fact('In folders', own.join(', ')) : el('span'))];
  }
  function visible() {
    const f = folder(), byId = new Map(library.map(x => [x.id, x]));
    const mine = ['steam','epic'].includes(d.tab) && d.show && d.show !== 'in' ? library.filter(x => x.source === d.tab && (d.show === 'all' || x.installed === false)) : null;
    let items = mine ? mine : f ? f.items.map(x => x.path ? { ...x, custom:true, source:'file' } : byId.get(x.id) || { ...x, source:'app', missing:true })
      : library.filter(x => belongs(x, d.tab));
    return items.filter(x => (d.tab !== 'emu' || !system || x.system === system) && `${nameOf(x)} ${x.system || ''}`.toLowerCase().includes(query));
  }
  // ---- a store's own web pages, inside the launcher ----
  const storeBar = el('div', { class:'storebar', hidden:true }), web = el('div', { class:'storeweb', hidden:true }); let webFor = '', haveStores = [];
  function drawStore() {
    const s = STORES[d.tab], pages = d.pages ||= {}, inApp = !!s && haveStores.includes(d.tab) && !d.useWeb?.[d.tab]; let page = s ? pages[d.tab] || 'games' : 'games'; if (s && page.startsWith('app:') && !inApp) page = 'games'; if (s && inApp && s.web[page]) page = INAPP[d.tab].some(x => x[0] === page) ? 'app:' + page : 'games'; storeBar.hidden = !s; if (s) storeBar.replaceChildren(el('div', { class:'seg' }, ...[['games','My games'], ...(inApp ? INAPP[d.tab].map(([k, n]) => ['app:' + k, n]) : Object.entries(s.web).map(([k, v]) => [k, v[0]]))].map(([k, n]) => el('button', { class:k === page ? 'on' : '', onclick:() => { pages[d.tab] = k; save(); draw(); } }, n))));
    if (s && page.startsWith('app:')) { showApp(d.tab, page.slice(4)); webFor = ''; web.hidden = true; return true; } hideApp();
    const on = !!s && page !== 'games'; web.hidden = !on; const want = on ? d.tab + '/' + page : ''; if (want !== webFor) { webFor = want; web.replaceChildren(); if (on) {
      const view = el('webview', { class:'page', partition:'persist:web', allowpopups:'', src:s.web[page][1] }), where = el('span', { class:'dim' }), note = el('div', { class:'webwait' }, 'Loading…'); let bad = false; const nav = (g, t, fn) => el('button', { title:t, onclick:fn }, icon(g));
      view.addEventListener('did-navigate', () => { try { where.textContent = new URL(view.getURL()).hostname; } catch {} }); view.addEventListener('did-start-loading', () => { bad = false; }); view.addEventListener('did-stop-loading', () => { note.hidden = !bad; }); view.addEventListener('did-fail-load', e => { if (e.isMainFrame && e.errorCode !== -3) { bad = true; note.hidden = false; note.textContent = `${s.name} didn't load. Check your internet, or open it in your browser.`; } });
      web.append(el('div', { class:'webtop' }, nav('back', 'Back', () => view.canGoBack() && view.goBack()), nav('refresh', 'Reload', () => view.reload()), where, nav('external', 'Open in my browser', () => api.open(view.getURL() || s.web[page][1]))), view, note); } }
    return on;
  }
  // the store's real program, held over this space
  const zone = el('div', { class:'dockzone', hidden:true }); let zoneFor = '';
  const room = () => { const r = zone.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height }; };
  new ResizeObserver(() => { if (zoneFor && !zone.hidden) api.dockMove(room()); }).observe(zone);
  const zoneSay = (title, text, ...buttons) => zone.replaceChildren(el('div', {}, el('b', {}, title), text, el('div', { class:'row' }, ...buttons.filter(Boolean))));
  const toGames = k => { d.pages[k] = 'games'; save(); draw(); };
  async function showApp(k, page) {
    zone.hidden = false; const name = STORES[k].name, want = k + '/' + page; if (zoneFor === want) return; const first = zoneFor.split('/')[0] !== k; zoneFor = want; const webBtn = Object.keys(STORES[k].web).length ? el('button', { onclick:() => { (d.useWeb ||= {})[k] = true; d.pages[k] = Object.keys(STORES[k].web)[0]; save(); draw(); } }, 'Use the website instead') : null;
    if (first) zoneSay(`Opening ${name}…`, 'It shows up right here, signed in as you.', webBtn); await new Promise(r => requestAnimationFrame(r)); if (zoneFor !== want) return; const r = await api.dockShow(k, page, room()); if (zoneFor !== want) return;
    if (r === 'missing') zoneSay(`${name} isn't installed`, 'You can still use its website here.', webBtn); else if (r === 'outside') zoneSay(`${name} is open`, "It opened in its own window, because Windows wouldn't let it sit in here.", webBtn);
  }
  function hideApp() { zone.hidden = true; if (!zoneFor) return; zoneFor = ''; api.dockLeave(); }
  api.onDockin(m => { if (!zoneFor.startsWith(m.key + '/')) return; const k = m.key, name = STORES[k].name, again = el('button', { class:'playbig', onclick:() => { const p = zoneFor.split('/')[1]; zoneFor = ''; showApp(k, p); } }, icon('refresh'), 'Show it again'); if (m.state === 'slow') zoneSay(`${name} is still starting`, 'It may be updating or waiting for you to sign in. It moves in here when it is ready.', el('button', { onclick:() => toGames(k) }, 'My games')); if (m.state === 'closed') zoneSay(`${name} was closed or minimized`, 'Your games are still here in the launcher.', again, el('button', { onclick:() => toGames(k) }, 'My games')); if (m.state === 'none') zoneSay(`${name} didn't show a window`, 'It may still be starting or updating.', again, el('button', { onclick:() => toGames(k) }, 'My games')); });
  const real = {};   // the stores' own icons, when they are installed
  api.stores().then(l => { haveStores = l; for (const k of l) if (!['steam','epic'].includes(k)) api.storeIcon(k).then(u => { if (u) { real[k] = u; draw(); } }); draw(); });
  for (const k of ['steam','epic']) api.storeIcon(k).then(u => { if (u) { real[k] = u; draw(); } });
  function sideIcon(key) { if (real[key]) return el('img', { class:'logo small', src:real[key], draggable:false }); const [g, h] = SIDE[key] || SIDE.folder, n = logo(g, true); n.style.setProperty('--tone', `hsl(${h} 85% 64%)`); return n; }
  const ORDER = { name:(a, b) => nameOf(a).localeCompare(nameOf(b)), recent:(a, b) => (d.played?.[b.id] || 0) - (d.played?.[a.id] || 0) || nameOf(a).localeCompare(nameOf(b)), store:(a, b) => a.source.localeCompare(b.source) || nameOf(a).localeCompare(nameOf(b)) };
  function draw() {
    const STORETABS = ['gog','ubi','ea','bnet'].filter(k => haveStores.includes(k) || library.some(x => x.source === k)); if (!folder() && !BUILTIN.some(b => b[0] === d.tab) && !STORES[d.tab]) d.tab = 'all';
    const tab = (id, name, glyph, f) => el('button', { class:d.tab === id ? 'on' : '', title:f ? 'Right-click to edit' : name,
      onclick:() => { d.tab = id; save(); draw(); }, oncontextmenu:e => { e.preventDefault(); if (f) folderMenu(f); } }, sideIcon(f ? f.icon : id), el('span', {}, name), counts(id, f));
    const counts = (id, f) => { const n = f ? f.items.length : id === 'files' ? 0 : library.filter(x => belongs(x, id)).length; return n ? el('small', {}, n) : null; };
    const at = tabs.scrollTop;
    tabs.replaceChildren(el('h4', {}, 'Library'), ...BUILTIN.slice(0, 3).map(b => tab(...b)), ...STORETABS.map(k => tab(k, STORES[k].name, 'shop')), ...BUILTIN.slice(3, 5).map(b => tab(...b)), el('h4', {}, 'Tools'), ...BUILTIN.slice(5).map(b => tab(...b)),
      el('h4', {}, 'My folders'), ...d.folders.map(f => tab(f.id, f.name, f.icon, f)), el('button', { class:'new', title:'New folder', onclick:() => newFolder() }, icon('plus'), el('span', {}, 'New folder')));
    tabs.scrollTop = at;
    watcher.disconnect();
    const inFiles = ['files','mods','watch','emu'].includes(d.tab), inWeb = drawStore();
    for (const n of [bar, grid, others, status, emuBar, heading, views]) n.style.display = inFiles || (inWeb && n !== status) ? 'none' : '';
    files.hidden = d.tab !== 'files'; modBox.hidden = d.tab !== 'mods'; watchBox.hidden = d.tab !== 'watch'; retroBox.hidden = d.tab !== 'emu';
    document.ondragover = dragOver; document.ondrop = dropIn;
    if (inWeb) return; if (d.tab === 'emu') return emuView(retroBox, { d, save, menu, ask, status, start, itemMenu, newFolder, load, addEmu, info:() => emu, loading:() => loading, library:() => library, nameOf, firstThatLoads, mods:id => { d.modGame = id; d.tab = 'mods'; save(); draw(); } }); if (d.tab === 'watch') return watchView(watchBox, { d, save, menu, status }); if (d.tab === 'mods') return modsView(modBox, { d, save, menu, ask, firstThatLoads, play:id => { const it = library.find(x => x.id === id); if (it) start(it); }, status }); if (inFiles) return filesView(files, { d, save, menu, ask, library:() => library });
    const items = visible(); if (!folder() || d.sort) items.sort(ORDER[d.sort] || ORDER.name);
    const here = folder()?.name || BUILTIN.find(b => b[0] === d.tab)?.[1] || STORES[d.tab].name;
    const count = `${items.length} ${items.length === 1 ? 'item' : 'items'}`, bannered = !!ABOUT[d.tab];
    heading.replaceChildren(...(bannered ? [] : [el('b', {}, d.tab === 'all' ? 'Your library' : here), el('small', {}, loading ? 'Scanning…' : count)]));
    if (['steam','epic'].includes(d.tab)) heading.append(el('div', { class:'seg' }, ...[['in','Installed'], ['out','Not installed'], ['all','All']].map(([k, n]) => el('button', { class:(d.show || 'in') === k ? 'on' : '', onclick:() => { d.show = k; save(); draw(); } }, n))));
    const asNames = d.view === 'names' && d.tab !== 'workshop'; toggle.replaceChildren(...[['covers','grid','Thumbnails'], ['names','rows','Names']].map(([k, g, n]) => el('button', { class:(k === 'names') === asNames ? 'on' : '', title:n, onclick:() => { d.view = k; save(); draw(); } }, icon(g), n))); toggle.style.display = d.tab === 'workshop' ? 'none' : ''; sizer.style.display = asNames ? 'none' : '';
    const section = (name, list, cls = '') => list.length ? [name ? el('h3', {}, name, el('small', {}, list.length)) : null, el('div', { class:'shelf ' + cls }, ...list.map(tile))].filter(Boolean) : [];
    const flat = x => x.source === 'app' || x.source === 'file', byId = new Map(library.map(x => [x.id, x])), letter = x => { const c = nameOf(x)[0]?.toUpperCase() || '#'; return /\p{L}/u.test(c) ? c : '#'; };
    const groupOf = d.sort === 'store' ? x => SOURCES[x.source] : d.tab === 'get' ? x => SOURCES[x.source] : d.tab === 'emu' ? x => x.system : (d.sort || 'name') === 'name' && !folder() && items.length > 14 ? letter : () => '';
    if ((d.tab === 'emu' || d.tab === 'get') && d.sort !== 'recent') items.sort((a, b) => groupOf(a).localeCompare(groupOf(b)) || nameOf(a).localeCompare(nameOf(b)));
    const banners = bannered ? [banner(d.tab, d.tab === 'get' ? 'Ready to install' : here, count), ...(d.tab === 'get' ? [others] : d.tab === 'emu' ? [emuBar] : [])] : [];
    grid.classList.toggle('named', asNames && !!items.length);
    if (asNames && items.length) grid.replaceChildren(...banners, names(items, groupOf));
    else {
      const recent = d.tab === 'all' && !query ? (d.recent || []).map(k => byId.get(k)).filter(x => x && x.installed !== false) : [];
      const top = d.tab === 'all' && !query && !loading ? hero(library) : null, more = recent.filter(x => x !== top?.item).slice(0, 6), mixed = items.some(flat) && items.some(x => !flat(x));
      const grouped = (list, cls) => { const m = new Map(); for (const x of list) { const g = groupOf(x); m.has(g) ? m.get(g).push(x) : m.set(g, [x]); } return [...m].flatMap(([g, l]) => section(g, l, cls)); };
      const played = ['steam','epic'].includes(d.tab) && !query && (d.show || 'in') === 'in' ? items.filter(x => d.played?.[x.id]).sort(ORDER.recent).slice(0, 5) : [];
      grid.replaceChildren(...banners, ...(top ? [top] : []), ...section('Jump back in', more, 'recent'), ...section('Played lately', played, 'recent'),
        ...(['emu','get'].includes(d.tab) ? grouped(items, '') : d.tab === 'app' && items.length > 24 && (d.sort || 'name') === 'name' ? grouped(items, 'icons') : [...section(mixed || top ? 'Games' : played.length ? 'All games' : '', items.filter(x => !flat(x))), ...section(mixed || top ? 'Programs' : '', items.filter(flat), 'icons')]));
    }
    grid.scrollTop = 0;
    if (loading && !items.length) return void grid.append(el('div', { class:'shelf' }, ...Array.from({ length:12 }, () => el('div', { class:'skel' }))));
    if (!items.length) grid.append(el('div', { class:'blank' }, icon(query ? 'search' : d.tab === 'emu' ? 'emu' : d.tab === 'workshop' ? 'box' : 'folder'), el('b', {}, query ? 'No matches' : folder() ? 'This folder is empty' : 'Nothing here yet'),
      query ? 'Try a shorter word.' : d.tab === 'emu' ? 'Press "Game folder" above and pick where your game files are.' : d.tab === 'get' ? 'Open Steam and Epic once, then press refresh.' : d.tab === 'workshop' ? 'Subscribe to something on the Steam Workshop and it shows up here.' : folder() ? 'Use ⋯ on any game to add it, or drag files here.' : 'Drag a shortcut into a folder to add it yourself.'));
    others.hidden = d.tab !== 'get' || !others.childElementCount;
    emuBar.hidden = d.tab !== 'emu';
    if (d.tab === 'emu') drawEmu();
    const f = folder();
    edit.hidden = !f; edit.onclick = () => folderMenu(f);
  }
  async function load(force) {
    loading = true; draw();
    library = await api.library(force); emu = await api.emuInfo(); loading = false; draw();
  }
  let emu = { emulators:[], folders:[] }, system = '';
  const emuBar = el('div', { class:'emubar', hidden:true });
  const addEmu = async kind => {
    const result = await api.emuAdd(kind);
    if (result === 'added') await load(false); else status.textContent = result;
  };
  function drawEmu() {
    const systems = [...new Set(library.filter(x => x.source === 'emu').map(x => x.system))].sort();
    const pick = el('select', { class:'looks', title:'Show one console', onchange:() => { system = pick.value; draw(); } },
      el('option', { value:'' }, 'All consoles'), ...systems.map(s => el('option', { value:s }, s)));
    pick.value = system = systems.includes(system) ? system : '';
    emuBar.replaceChildren(pick, ...(emu.emulators.length ? emu.emulators.map(x => el('span', { class:'chip', title:'Emulator found' }, icon('todo'), x.name)) : [el('span', { class:'dim' }, 'No emulators found yet.')]),
      ...emu.folders.map(f => el('button', { title:'Stop scanning ' + f, onclick:async () => { await api.emuRemove(f); await load(false); } }, icon('close'), f.split(/[\\/]/).filter(Boolean).pop() || f)));
  }
  const edit = el('button', { title:'Edit folder' }, icon('gear'));
  const others = el('div', { class:'others', hidden:true });
  api.launchers().then(found => { if (found.length) { others.append(...found.map(n => { const b = el('button', { class:'storecard', onclick:() => api.openLauncher(n) }, logo('shop', true), el('span', {}, n), icon('external')); api.storeIcon(n).then(u => u && b.firstChild.replaceWith(el('img', { class:'logo small', src:u }))); return b; })); draw(); } });
  const full = el('button', { title:'Full screen (Esc to leave)' }, icon('full'));
  const setFull = async want => {
    const on = await api.fullscreen(id, want);
    document.body.classList.toggle('full', on);
    full.replaceChildren(icon(on ? 'shrink' : 'full'));
  };
  full.onclick = () => setFull(!document.body.classList.contains('full'));
  document.onkeydown = e => { if (e.key === 'Escape' && layer.hidden && document.body.classList.contains('full')) setFull(false); };
  search.oninput = () => { query = search.value.trim().toLowerCase(); draw(); };
  search.onkeydown = e => { if (e.key === 'Enter') grid.querySelector('.tile')?.click(); };
  const dragOver = e => { e.preventDefault(); document.body.classList.add('over'); };
  document.ondragleave = e => { if (!e.relatedTarget) document.body.classList.remove('over'); };
  const dropIn = e => {
    e.preventDefault(); document.body.classList.remove('over');
    let f = folder() || d.folders[0];
    if (!f) d.folders.push(f = { id:'fav', name:'Favorites', icon:'star', items:[] });
    for (const file of e.dataTransfer.files) {
      const p = api.pathFor(file); if (!p) continue;
      f.items.push({ id:'file:' + p, path:p, name:p.split(/[\\/]/).pop().replace(/\.(lnk|exe|url)$/i, '') });
    }
    d.tab = f.id; save(); draw();
  };
  const heading = el('div', { class:'heading' });
  const sort = el('select', { class:'looks', title:'Sort by', onchange:() => { d.sort = sort.value; save(); draw(); } }, el('option', { value:'name' }, 'A to Z'), el('option', { value:'recent' }, 'Recently played'), el('option', { value:'store' }, 'By store')); sort.value = d.sort || 'name';
  const size = el('input', { type:'range', min:84, max:190, value:d.size || 112, title:'Picture size', oninput:() => { d.size = +size.value; grid.style.setProperty('--tile', d.size + 'px'); save(); } }); grid.style.setProperty('--tile', (d.size || 112) + 'px');
  const toggle = el('div', { class:'seg viewseg' }), sizer = el('span', { class:'sizer' }, icon('photo'), size);
  const views = el('div', { class:'views' }, sizer, sort, toggle);
  const bar = el('div', { class:'bar' }, el('label', { class:'searchbox' }, icon('search'), search), edit, el('button', { title:'Themes', onclick:() => themePicker(layer) }, icon('palette')), el('button', { title:'Scan again', onclick:() => load(true) }, icon('refresh')), full);
  const files = el('div', { class:'files', hidden:true }), modBox = el('div', { class:'modbox', hidden:true }), watchBox = el('div', { class:'modbox', hidden:true });
  body.append(el('div', { class:'launchpad' }, tabs, el('div', { class:'pane' }, storeBar, web, zone, bar, el('div', { class:'headrow' }, heading, views), grid, files, modBox, watchBox, retroBox, status)), layer);
  addEventListener('looks', () => { if (d.tab === 'files' && !document.querySelector('.sheet')) draw(); });
  load(false);
}
