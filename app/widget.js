const id = new URLSearchParams(location.search).get('id');
const $ = s => document.querySelector(s), body = $('#body');
let state, me, tick;
const data = () => me.data;
const commit = () => api.update(id, { data: me.data });
const every = (ms, fn) => { fn(); tick = setInterval(fn, ms); };

const LOOKS = { dream:{ name:'Dream', size:[392,246] }, classic:{ name:'Classic', size:[360,280] }, turntable:{ name:'Turntable', size:[360,470] }, poster:{ name:'Big cover', size:[340,500] },
  cassette:{ name:'Cassette', size:[360,390] }, compact:{ name:'Mini bar', size:[520,190] }, wave:{ name:'Visualizer', size:[360,370] } };
function musicView(kind) {
    const appName = { applemusic:'Apple Music', ytmusic:'YouTube Music' }[kind] || 'Spotify';
    const cover = el('div', { class:'cover' }, icon(kind));
    const song = el('div', { class:'song' }, 'Connecting…'), artist = el('div', { class:'dim' });
    const at = el('span', {}, '0:00'), len = el('span', {}, '0:00'), bar = el('i');
    const button = (name, title, cmd) => el('button', { title, onclick:() => run(cmd) }, icon(name));
    const play = button('play', 'Play / pause', 'toggle'); play.className = 'main';
    let pos = 0, dur = 0;
    const seek = to => dur && run('seek', Math.min(dur - 1, Math.max(0, to)));
    const jump = (name, title, by) => { const b = el('button', { title, onclick:() => seek(pos + by) }, icon(name)); b.className = 'small'; return b; };
    const track = el('div', { class:'line seek', title:'Click to jump' }, bar);
    track.onclick = e => { const r = track.getBoundingClientRect(); seek(dur * (e.clientX - r.left) / r.width); };
    cover.title = 'Click to switch between record and square cover';
    cover.classList.toggle('record', data().record !== false);
    cover.onclick = () => { data().record = data().record === false; commit(); cover.classList.toggle('record', data().record); };
    const vol = el('input', { type:'range', min:0, max:1, step:0.01, disabled:true, title:appName + ' volume' });
    const open = el('button', { onclick:kind === 'ytmusic' ? () => ytHere(true) : kind === 'applemusic' ? api.openApple : api.openSpotify, hidden:true }, 'Open ' + appName);
    let busy = false, dragging = false, wanted = null, shown = null;
    const clock = x => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
    // mute = turn the app's own volume to 0, remembering where it was
    const mute = el('button', { class:'mute', title:'Mute', onclick:() => {
      if (vol.disabled) return;
      if (+vol.value > 0) { data().unmuted = +vol.value; commit(); vol.value = 0; } else vol.value = data().unmuted || 0.5;
      wanted = +vol.value; showMute(); pushVolume();
    } }, icon('volume'));
    function showMute() {
      const off = !vol.disabled && +vol.value === 0;
      mute.replaceChildren(icon(off ? 'muted' : 'volume')); mute.title = off ? 'Unmute' : 'Mute';
    }
    async function run(cmd = 'state', value) {
      const before = pos;
      const s = await api.music(kind, cmd, value);
      if (!cover.isConnected) return;
      open.hidden = s.running || !!s.error;
      song.textContent = s.running ? s.title || 'Unknown song' : s.error ? appName + ' unavailable' : appName + ' is closed';
      artist.textContent = s.running ? s.artist : s.error || 'Open it and play something';
      song.title = song.textContent;
      play.replaceChildren(icon(s.playing ? 'pause' : 'play'));
      cover.classList.toggle('spin', !!s.playing);
      document.body.classList.toggle('playing', !!s.playing);
      pos = s.position || 0; dur = s.duration || 0;
      cover.dataset.error = s.artError || '';
      note.textContent = cmd === 'seek' && Math.abs(pos - value) > 4 && Math.abs(pos - before) < 4 ? appName + ' may not allow jumping from here.' : '';
      at.textContent = clock(s.position || 0); len.textContent = clock(s.duration || 0);
      bar.style.width = s.duration ? Math.min(100, 100 * s.position / s.duration) + '%' : '0';
      vol.disabled = !(s.volume >= 0);
      if (!dragging && wanted === null && s.volume >= 0) vol.value = s.volume;
      mute.disabled = vol.disabled; showMute();
      const art = s.running && s.art || '';
      if (art !== shown) {
        shown = art;
        const css = art ? `url("${art}")` : '';
        cover.style.backgroundImage = $('#backdrop').style.backgroundImage = css;
        cover.replaceChildren(...(art ? [] : [icon(kind)]));
        document.body.toggleAttribute('data-art', !!art);
      }
    }
    // only one volume request in flight, always ending on the latest slider value
    async function pushVolume() {
      if (busy) return; busy = true;
      while (wanted !== null) { const v = wanted; wanted = null; await run('volume', v); }
      busy = false;
    }
    vol.onpointerdown = () => dragging = true;
    vol.onpointerup = vol.onchange = () => dragging = false;
    vol.oninput = () => { wanted = +vol.value; showMute(); pushVolume(); };
    const note = el('div', { class:'dim seeknote' });
    const deco = el('div', { class:'deco' }, ...Array.from({ length:28 }, (_, i) => { const b = el('i'); b.style.animationDelay = -(i * 173 % 1100) / 1000 + 's'; return b; }));
    const design = el('select', { class:'looks', title:'Design', onchange:() => {
      data().look = design.value; commit(); setLook(); api.resize(id, ...LOOKS[design.value].size);
    } }, ...Object.entries(LOOKS).map(([k, l]) => el('option', { value:k }, l.name)));
    function setLook() { document.body.dataset.look = design.value; }
    design.value = LOOKS[data().look] ? data().look : 'classic'; setLook();
    const fit = () => body.style.zoom = document.body.dataset.look === 'dream' ? Math.max(0.3, Math.min(innerWidth / 392, innerHeight / 246)) : '';
    addEventListener('resize', fit); design.addEventListener('change', fit); setTimeout(fit);
    body.append(deco, el('div', { class:'now' }, cover, el('div', { class:'meta' }, song, artist, open)),
      el('div', { class:'progress' }, at, track, len),
      el('div', { class:'controls' }, button('prev', 'Previous song', 'prev'), jump('rewind', 'Back 10 seconds', -10), play, jump('forward', 'Forward 10 seconds', 10), button('next', 'Skip song', 'next')),
      el('div', { class:'vol' }, mute, vol, design), note);
    if (kind === 'ytmusic') { open.replaceChildren(icon('play'), 'Play it here'); body.querySelector('.vol').append(el('button', { class:'ythere', title:'Browse YouTube Music in this widget', onclick:() => ytHere(true) }, icon('search'))); const mineBtn = el('button', { class:'ytmine', title:'Uses the browser you are signed in to', onclick:ytMine }, icon('external'), 'My browser'), pair = el('div', { class:'ytpair' }); open.replaceWith(pair); pair.append(open, mineBtn); new MutationObserver(() => pair.hidden = open.hidden).observe(open, { attributes:true, attributeFilter:['hidden'] }); pair.hidden = open.hidden; }
    let polling = false;
    every(1000, async () => { if (polling || busy) return; polling = true; await run(); polling = false; });
  }

// YouTube Music inside the widget. The page stays loaded behind the controls, so the music keeps playing when you go back to them.
let ytPage = null; const ytMine = async () => { const h = await api.dockApp('has'); h?.can ? mineHere('https://music.youtube.com', 'YouTube Music', 'Controls') : api.open('https://music.youtube.com'); };
function ytHere(on) {
  if (on && !ytPage) {
    const view = el('webview', { class:'page', partition:'persist:web', allowpopups:'', src:'https://music.youtube.com' }), wait = el('div', { class:'webwait' }, 'Loading YouTube Music…'), nav = (g, t, fn) => el('button', { title:t, onclick:fn }, icon(g));
    view.addEventListener('did-stop-loading', () => { wait.hidden = true; }); view.addEventListener('did-fail-load', e => { if (e.isMainFrame && e.errorCode !== -3) { wait.hidden = false; wait.textContent = "YouTube Music didn't load. Check your internet and press reload."; } });
    ytPage = el('div', { class:'ytpage' }, el('div', { class:'webtop' }, nav('back', 'Back', () => view.canGoBack() && view.goBack()), nav('refresh', 'Reload', () => view.reload()), el('span', { class:'dim' }, 'YouTube Music'), el('button', { class:'ytctl', onclick:() => ytHere(false) }, icon('music'), 'Controls'), nav('external', 'Open in my browser, where I am signed in', () => api.open('https://music.youtube.com'))), view, wait); $('#card').append(ytPage);
  }
  if (!ytPage) return; ytPage.classList.toggle('away', !on); if (on) { const d = data(); if (innerWidth < 560 || innerHeight < 480) { d.small = [innerWidth, innerHeight]; commit(); api.resize(id, Math.max(innerWidth, 680), Math.max(innerHeight, 560)); } } else if (data().small) { api.resize(id, ...data().small); delete data().small; commit(); }
}
const views = {
  custom: () => customView(),
  discord: () => discordView(), clips: () => clipsView(), globe: () => globeView(), xtree: () => xtreeView(), mymusic: () => mymusicView(),
  lofi: () => lofiView(),
  rune: () => runeView(), wiki: () => wikiView(),
  claude() {
    const note = el('div', { class:'dim' });
    const open = el('button', { class:'launch', onclick:async () => {
      note.textContent = await api.claudeOpen() ? 'Opening Claude…' : "Couldn't find the Claude app.";
    } }, icon('claude'), 'Open Claude');
    const other = el('button', { onclick:() => api.open('https://claude.ai/download'), hidden:true }, 'Get the app');
    body.append(el('div', { class:'center claude' }, open, note, other, el('button', { onclick:() => api.open('https://claude.ai') }, 'Use it on the web')));
    api.claudeInstalled().then(yes => { if (!yes) { note.textContent = 'The Claude app was not found on this PC.'; open.hidden = true; other.hidden = false; } });
  },
  web: () => webView(),
  launcher: () => launcherView(),
  weather: () => weatherView(), calendar: () => calendarView(), search: () => searchView(), quick: () => quickView(),
  battery: () => batteryView(), favorites: () => favoritesView(), gallery: () => galleryView(),
  clock() {
    const d = data(), face = d.face || (preset() ? 'glass' : ''), cl = document.body.classList; cl.toggle('faced', !!face && face !== 'glass'); if (face !== 'glass') cl.remove('mock'); cl.toggle('clockface', face === 'glass'); if (face === 'glass') { cl.add('mock'); cl.remove('bare'); return themedClock(); }
    if (face) return faceView(d); cl.remove('bare');
    const t = el('div', { class:'big' }), ap = el('small'), day = el('div', { class:'dim' }), i = el('i'), zone = d.zone, h24 = d.h24 ?? SYS24, place = d.label || (zone ? zoneCity(zone) : '');
    body.append(el('div', { class:'center' }, place ? el('div', { class:'fzone' }, place) : '', t, day, el('div', { class:'line', title:'How far through the day' }, i)));
    every(1000, () => {
      const n = timeIn(zone); ap.textContent = h24 ? '' : n.h < 12 ? 'AM' : 'PM'; t.replaceChildren(`${h24 ? two(n.h) : n.h % 12 || 12}:${two(n.m)}${d.seconds ? ':' + two(n.s) : ''}`, ap);
      day.textContent = n.long; i.style.width = (n.h * 60 + n.m) / 14.4 + '%';
    });
  },
  dock: () => dockView(),
  spotify: () => musicView('spotify'),
  applemusic: () => musicView('applemusic'),
  ytmusic: () => musicView('ytmusic'),
  notes() {
    const a = el('textarea', { class:'field', placeholder:'Type anything…', value: data().text || '' });
    a.oninput = () => { data().text = a.value; commit(); };
    body.append(a);
  },
  todo() {
    const list = el('div', { class:'scroll' }), add = el('input', { class:'field', placeholder:'Add a task and press Enter' });
    const count = el('span', {}), done = el('i'), top = el('div', { class:'todotop' }, count, el('div', { class:'line' }, done));
    const tasks = data().tasks || [];
    const change = () => { data().tasks = tasks; commit(); draw(); };
    function draw() {
      list.replaceChildren(...tasks.map((t, i) => el('div', { class:'task' + (t.done ? ' done' : '') },
        el('input', { type:'checkbox', checked:t.done, onchange:() => { t.done = !t.done; change(); } }),
        el('span', {}, t.text), el('button', { onclick:() => { tasks.splice(i, 1); change(); } }, icon('close')))));
      const n = tasks.filter(t => t.done).length; top.hidden = !tasks.length; count.textContent = n === tasks.length ? 'All done' : `${n} of ${tasks.length} done`; done.style.width = 100 * n / (tasks.length || 1) + '%';
      if (!tasks.length) list.append(el('div', { class:'blank' }, icon('todo'), 'Nothing to do yet'));
    }
    add.onkeydown = e => { if (e.key === 'Enter' && add.value.trim()) { tasks.push({ text:add.value.trim() }); add.value = ''; change(); } };
    draw(); body.append(top, list, add);
  },
  folder() {
    document.body.classList.toggle('shut', !!data().shut);
    const flip = () => { const d = data(); d[d.shut ? 'shutSize' : 'openSize'] = [innerWidth, innerHeight]; d.shut = !d.shut; commit(); const [w, h] = d.shut ? d.shutSize || [200, 224] : d.openSize || [340, 260]; api.resize(id, w, h); render(); };
    if (data().shut) { const n = (data().items || []).length; body.append(el('div', { class:'bigfold', title:'Open folder', tabIndex:0, onclick:flip }, folderArt(state.folder, '', (data().items || []).map(it => () => api.icon(it.path))), folderLabel(el('span', {}, data().title || 'Folder'), state.folder), el('small', {}, n === 1 ? '1 item' : n + ' items'))); return; }
    const items = data().items || [], grid = el('div', { class:'grid' });
    const nameOf = p => /^https?:/i.test(p) ? new URL(p).hostname.replace(/^www\./, '') : p.split(/[\\/]/).filter(Boolean).pop().replace(/\.(lnk|exe|url)$/i, '');
    const change = () => { data().items = items; commit(); draw(); };
    const addPaths = list => { list.filter(Boolean).forEach(p => items.push({ path:p, name:nameOf(p) })); change(); };
    const msg = el('div', { class:'dim' });
    function draw() {
      grid.replaceChildren(...items.map((it, i) => {
        const glyph = el('div', { class:'glyph' }, icon(/^https?:/i.test(it.path) ? 'web' : 'file'));
        const node = el('div', { class:'item', title:it.path }, glyph, el('span', {}, it.name),
          el('button', { title:'Remove shortcut', onclick:e => { e.stopPropagation(); items.splice(i, 1); change(); } }, icon('close')));
        node.onclick = async () => { msg.textContent = await api.open(it.path) ? "Couldn't open " + it.name : ''; };
        api.icon(it.path).then(u => u && glyph.replaceWith(el('img', { src:u, draggable:false })));
        return node;
      }));
      if (!items.length) grid.append(el('div', { class:'blank', style:'grid-column:1/-1' }, icon('folder'), 'Drag apps, files or folders here'));
    }
    const link = el('input', { class:'field', placeholder:'Paste a web link, press Enter', hidden:true });
    link.onkeydown = e => {
      if (e.key !== 'Enter') return;
      let v = link.value.trim(); if (!v) return;
      if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
      try { new URL(v); } catch { msg.textContent = "That link doesn't look right."; return; }
      link.value = ''; link.hidden = true; msg.textContent = ''; addPaths([v]);
    };
    document.ondragover = e => { e.preventDefault(); document.body.classList.add('over'); };
    document.ondragleave = e => { if (!e.relatedTarget) document.body.classList.remove('over'); };
    document.ondrop = e => { e.preventDefault(); document.body.classList.remove('over'); addPaths([...e.dataTransfer.files].map(api.pathFor)); };
    draw();
    body.append(el('div', { class:'scroll' }, grid), msg, link, el('div', { class:'row' },
      el('button', { onclick:async () => addPaths(await api.pick('file')) }, icon('plus'), 'App'),
      el('button', { onclick:async () => addPaths(await api.pick('folder')) }, icon('plus'), 'Folder'),
      el('button', { onclick:() => { link.hidden = !link.hidden; link.focus(); } }, icon('plus'), 'Link'), el('button', { title:'Shrink to a folder icon', onclick:flip }, icon('folder'), 'Close')));
  },
  system() {
    if (preset()) return themedSystem();
    const ring = cls => svg('circle', { cx:50, cy:50, r:43, pathLength:100, class:cls });
    const gauge = name => { const v = el('b'); return [v, el('div', { class:'gauge' }, svg('svg', { viewBox:'0 0 100 100' }, ring('base'), ring('arc')), v, el('span', {}, name))]; };
    const [cv, c] = gauge('CPU'), [mv, m] = gauge('Memory'), foot = el('div', { class:'dim', style:'text-align:center' });
    body.append(el('div', { class:'gauges' }, c, m), foot);
    every(2000, async () => {
      const s = await api.stats(), mem = Math.round(100 * s.used / s.total);
      cv.textContent = s.cpu + '%'; c.style.setProperty('--v', s.cpu); c.classList.toggle('hot', s.cpu > 85);
      mv.textContent = mem + '%'; m.style.setProperty('--v', mem); m.classList.toggle('hot', mem > 85);
      foot.textContent = `${(s.used / 2**30).toFixed(1)} of ${(s.total / 2**30).toFixed(0)} GB · on ${Math.floor(s.up / 3600)}h ${Math.floor(s.up % 3600 / 60)}m`;
    });
  },
  countdown() {
    const n = el('div', { class:'big' }), l = el('div', { class:'dim' });
    const d = el('input', { type:'date', class:'field', value:data().date || '' });
    d.classList.add('when');
    d.onchange = () => { data().date = d.value; commit(); show(); };
    function show() {
      d.classList.toggle('set', !!data().date);
      if (!data().date) { n.textContent = '—'; l.textContent = 'Pick a date below'; return; }
      const [y, m, day] = data().date.split('-').map(Number), now = new Date();
      const days = Math.round((Date.UTC(y, m - 1, day) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
      n.textContent = Math.abs(days); l.textContent = days === 0 ? "It's today!" : `day${Math.abs(days) === 1 ? '' : 's'} ${days > 0 ? 'to go' : 'ago'}`;
    }
    body.append(el('div', { class:'center' }, n, l), d); every(60000, show);
  },
  photo() {
    const choose = async () => { const [p] = await api.pick('image'); if (p) { data().src = p; commit(); render(); } };
    if (!data().src) return body.append(el('div', { class:'center' }, el('button', { onclick:choose }, 'Choose a picture')));
    const img = el('img', { class:'photo', title:'Double-click to change', ondblclick:choose });
    api.fileUrl(data().src).then(u => img.src = u); body.append(img);
  }
};

let wall = null, seen = null, designSeen = null, folderSeen = null, tintSeen = null, badgeSeen = null;
const liveFx = fxCanvas($('#live'));
document.addEventListener('pointermove', e => { if (document.body.dataset.motion !== 'tilt') return; const s = $('#card').style; s.setProperty('--ty', (e.clientX / innerWidth - .5) * 9 + 'deg'); s.setProperty('--tx', (.5 - e.clientY / innerHeight) * 7 + 'deg'); });
document.addEventListener('mouseleave', () => { const s = $('#card').style; s.setProperty('--tx', '0deg'); s.setProperty('--ty', '0deg'); });
addEventListener('resize', () => me && decorate());
async function background() {
  const p = me.bg || state.theme.bg || '';
  if (p === wall) return; wall = p;
  const url = p ? await api.fileUrl(p) : '';
  if (wall !== p) return;
  $('#wall').style.backgroundImage = url ? `url("${url}")` : '';
  document.body.toggleAttribute('data-wall', !!p);
}
function chrome() {
  applyTheme(state.theme, me.color, me.style, me.shape, me.type);
  const p = preset(), glassClock = me.type === 'clock' && (me.data.face || (p ? 'glass' : '')) === 'glass', mock = EXTRA.includes(me.type) || (!!p && me.type === 'system') || glassClock;
  document.body.toggleAttribute('data-preset', !!p); if (p) document.body.dataset.preset = p;
  document.body.classList.toggle('mock', mock); document.body.classList.toggle('searchbar', me.type === 'search'); document.body.classList.toggle('clockface', glassClock);
  if (seen !== null && seen !== p && (EXTRA.includes(me.type) || ['clock','system'].includes(me.type))) setTimeout(render);
  if (seen !== p) setTimeout(decorate);
  seen = p;
  const h = hueOf(id); $('#fx').style.setProperty('--at', `${12 + h % 77}% ${35 + h % 31}%`);   // every widget looks at a different part of the scene
  background();
  // live effects
  const fx = state.theme.fx || {}, calm = state.theme.anim === false || state.eco === 'saver', ds = document.body.dataset;
  liveFx.set(['rune','wiki'].includes(me.type) ? {} : fx, me.color || state.theme.accent, calm);
  if (state.eco === 'saver') delete ds.border; else fx.border && fx.border !== 'none' ? ds.border = fx.border : delete ds.border; fx.motion && fx.motion !== 'none' && !calm ? ds.motion = fx.motion : delete ds.motion;
  const tint = JSON.stringify([state.folderSync, state.theme.accent]); if (tintSeen !== null && tintSeen !== tint) setTimeout(() => { if (me.type === 'folder' && me.data.shut) render(); dispatchEvent(new Event('looks')); }); tintSeen = tint;
  // things made in the studios redraw when they are edited there
  if (me.type === 'custom') { const now = JSON.stringify(state.designs?.find(x => x.id === me.data.design) || null); if (designSeen !== null && designSeen !== now) setTimeout(render); designSeen = now; }
  if (me.type === 'folder' && me.data.shut) { const now = JSON.stringify(state.folder); if (folderSeen !== null && folderSeen !== now) setTimeout(render); folderSeen = now; }
  if (badgeSeen !== (me.icon || '')) { badgeSeen = me.icon || ''; $('#badge').replaceChildren(logo(me.type, true)); if (me.icon) api.fileUrl(me.icon).then(u => $('#badge').replaceChildren(el('img', { src:u, class:'logo' }))); }
  document.body.classList.toggle('locked', state.locked);
  $('#color').style.background = me.color || state.theme.accent;
  if (document.activeElement !== $('#title')) $('#title').value = data().title || NAMES[me.type];
}
function render() { clearInterval(tick); body.replaceChildren(); views[me.type](); }

$('#title').onchange = e => { data().title = e.target.value.trim(); commit(); };
$('#color').onclick = () => api.pickColor(id);
$('#gear').append(icon('gear')); $('#close').append(icon('close'));
$('#gear').onclick = () => !me ? 0 : me.type === 'clock' ? api.panelAt('clocks', id) : me.type === 'custom' ? api.panelAt('wstudio') : me.type === 'launcher' ? api.panelAt('fstudio') : me.type === 'dock' ? api.panelAt('dock') : api.panel();
$('#close').onclick = () => api.remove(id); $('#close').title = 'Remove this widget';
// drag from the title bar, or from any empty part of a simple widget. The mouse stays visible to the page, so buttons always show up.
const BUSY = ['launcher','clips','globe','xtree','mymusic','web','discord','wiki','files','notes','todo','folder','favorites','search','quick','dock'], HANDS = 'button,input,textarea,select,a,video,webview,label,[contenteditable],.line.seek,.menu,.sheet,.scroll,#grip,.tools';
let hold = null;
function mayGrab(t) { if (state.locked || document.body.classList.contains('full') || me.type === 'dock') return false; const inHead = t.closest('header'); if (t.id === 'title') return document.activeElement !== t; if (t.closest(HANDS)) return false; if (inHead) return true; if (BUSY.includes(me.type)) return false; for (let n = t; n && n !== document.body; n = n.parentElement) if (n.onclick || n.tabIndex >= 0 || getComputedStyle(n).cursor === 'pointer') return false; return true; }
document.addEventListener('pointerdown', e => { if (e.button || !me || !mayGrab(e.target)) return; hold = { x:e.screenX, y:e.screenY, id:e.pointerId, on:false, t:e.target }; });
document.addEventListener('pointermove', e => { if (!hold || hold.on || e.pointerId !== hold.id) return; if (!(e.buttons & 1)) { hold = null; return; } if (Math.hypot(e.screenX - hold.x, e.screenY - hold.y) < 4) return; hold.on = true; try { document.documentElement.setPointerCapture(hold.id); } catch {} document.body.classList.add('moving'); getSelection()?.removeAllRanges(); api.grab(id); });
const release = () => { if (hold?.on) { api.letGo(); document.body.classList.remove('moving'); addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); }, { capture:true, once:true }); setTimeout(() => dispatchEvent(new Event('dropped')), 0); } hold = null; };
for (const n of ['pointerup','pointercancel','lostpointercapture']) document.addEventListener(n, release, true);
document.addEventListener('contextmenu', e => { if (!me || e.defaultPrevented || e.target.closest('input,textarea,.sheet,.layer')) return; if (me.type === 'launcher' && !e.target.closest('header')) return; e.preventDefault(); api.widgetMenu(id); });
api.onFlash?.(() => { const c = $('#card'); c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 1700); });
$('#grip').onpointerdown = e => {
  const g = e.target, x = e.screenX, y = e.screenY, w = innerWidth, h = innerHeight;
  g.setPointerCapture(e.pointerId);
  g.onpointermove = m => api.resize(id, w + m.screenX - x, h + m.screenY - y);
  g.onpointerup = () => g.onpointermove = null;
};
api.get().then(s => { state = s; me = s.widgets.find(w => w.id === id); if (!me) return; chrome(); render(); });
// folder looks changed from the control panel or a theme: take over the looks, keep everything else
api.onLooks(space => { if (!me?.data.space || !space) return; const from = new Map(), walk = (n, fn) => (n.items || []).forEach(x => { fn(x); walk(x, fn); }); walk(space, x => from.set(x.id, x)); walk(me.data.space, x => { const y = from.get(x.id); if (x.type === 'folder' && y) { x.look = y.look; x.design = y.design; x.color = y.color; x.name = y.name; } }); dispatchEvent(new Event('looks')); });
// only restyle on updates, so typing is never interrupted
api.onPatch(p => { if (!me) return; for (const [k, v] of Object.entries(p)) v == null ? delete me.data[k] : me.data[k] = v; chrome(); render(); });
api.onState(s => { const w = s.widgets.find(w => w.id === id); if (!w || !me) return; state = s; w.data = me.data; me = w; chrome(); });

// moving backgrounds and effects rest a few seconds after the mouse leaves and carry on from the same spot when it returns
let napTimer = 0, tidyTimer = 0, moved = 0; const napOff = () => state?.eco === 'looks';
function napSoon(ms = 6000) { clearTimeout(napTimer); napTimer = setTimeout(() => { if (napOff() || (document.body.matches(':hover') && Date.now() - moved < 30000)) return napSoon(); document.body.classList.add('nap'); clearTimeout(tidyTimer); tidyTimer = setTimeout(() => api.tidy?.(), 20000); }, ms); }
function napEnd() { clearTimeout(tidyTimer); if (document.body.classList.contains('nap')) { document.body.classList.remove('nap'); dispatchEvent(new Event('fxwake')); } }
document.addEventListener('pointerenter', () => { napEnd(); clearTimeout(napTimer); }, true); document.addEventListener('pointermove', () => { moved = Date.now(); if (document.body.classList.contains('nap')) napEnd(); napSoon(); }, { passive:true }); document.documentElement.addEventListener('pointerleave', () => napSoon()); addEventListener('keydown', () => { napEnd(); napSoon(); }); api.onState(s => { if (s.eco === 'looks') napEnd(); else if (!document.body.classList.contains('nap')) napSoon(); }); napSoon(9000);
