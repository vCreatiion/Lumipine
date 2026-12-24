// RuneLite widget: launcher plus a music bar with original tunes (synthesised here) or the user's own audio files.
const TUNES = [   // note numbers (MIDI), 0 = rest
  ['Tavern Hearth', 132, [62,65,69,65,67,64,60,64, 62,65,69,72,70,69,67,0, 65,69,72,69,70,67,64,67, 65,64,62,60,62,0,62,0], [50,48,50,45]],
  ['Road to the Keep', 104, [67,0,71,74,72,71,69,71, 67,0,64,67,66,64,62,0, 67,71,74,79,78,74,76,74, 72,71,69,66,67,0,0,0], [43,40,43,38]],
  ['Moonlit Marsh', 76, [69,0,72,0,76,75,72,0, 71,0,68,0,69,0,0,0, 65,0,69,0,72,71,69,0, 68,0,71,0,69,0,0,0], [45,40,41,45]]];

function runePlayer(onChange) {
  let ctx, gain, timer, audio, step = 0, next = 0, track = 0, playing = false, muted = false, volume = 0.6;
  const own = () => data().tracks || [];
  const total = () => TUNES.length + own().length;
  const name = () => track < TUNES.length ? TUNES[track][0] : own()[track - TUNES.length].split(/[\\/]/).pop().replace(/\.\w+$/, '');
  const level = () => muted ? 0 : volume;
  function note(midi, at, len, type, loud) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(loud, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(gain); o.start(at); o.stop(at + len + 0.05);
  }
  function schedule() {
    const [, bpm, melody, bass] = TUNES[track], beat = 30 / bpm;
    while (next < ctx.currentTime + 0.3) {
      const i = step % melody.length;
      if (melody[i]) note(melody[i], next, beat * 1.8, 'triangle', 0.3);
      if (i % 8 === 0) { const root = bass[(i / 8) % bass.length]; note(root, next, beat * 7, 'sine', 0.28); note(root + 7, next, beat * 7, 'sine', 0.12); }
      next += beat; step++;
    }
  }
  function halt() {
    clearInterval(timer); audio?.pause(); audio = null;
    if (ctx) { ctx.close(); ctx = null; }
  }
  async function play() {
    halt(); playing = true;
    if (track >= total()) track = 0;
    if (track < TUNES.length) {
      ctx = new AudioContext(); gain = ctx.createGain(); gain.gain.value = level(); gain.connect(ctx.destination);
      step = 0; next = ctx.currentTime + 0.05; schedule(); timer = setInterval(schedule, 100);
    } else {
      const a = new Audio(); audio = a; a.volume = level(); a.onended = () => skip(1);
      const url = await api.fileUrl(own()[track - TUNES.length]); if (audio !== a) return;
      a.src = url; a.play().catch(() => { playing = false; onChange(); });
    }
    onChange();
  }
  const stop = () => { playing = false; halt(); onChange(); };
  const skip = by => { track = (track + by + total()) % total(); playing ? play() : onChange(); };
  const apply = () => { if (gain && ctx) gain.gain.value = level(); if (audio) audio.volume = level(); onChange(); };
  return { play, stop, skip, mute:() => { muted = !muted; apply(); }, setVolume:v => { volume = v; muted = false; apply(); },
    get state() { return { playing, muted, volume, name:name() }; } };
}

function runeView() {
  document.body.classList.add('rune'); const d = data(); d.page ||= 'play';
  const say = (t, ms = 9000) => { chat.textContent = t; chat.hidden = !t; clearTimeout(say.t); if (ms) say.t = setTimeout(() => { chat.hidden = true; }, ms); };
  const btn = (name, label, fn, cls = '') => el('button', { title:label, class:cls, onclick:fn }, icon(name)), page = el('div', { class:'rpage' }), chat = el('div', { class:'rchat', hidden:true }), stones = el('nav', { class:'stones' });
  const ask = async (a, p) => { const r = await api.runePlug(a, p); if (r?.error) { say(r.error); return null; } return r; };
  // ---- starting the game ----
  const locate = async (key, name, word) => { const [p] = await api.pick('file'); if (!p) return; if (!word.test(p)) return say(`That isn't ${name}. Pick its .exe file.`); d[key] = p; commit(); say(`${name} is set. Press its button to play.`); };
  const go = async (name, run, missing) => { say(`Opening ${name}…`); const r = await run(); if (r === 'missing') missing(); else say(r || `${name} is starting. Good luck out there!`); };
  function lost(name, site, key, word) { page.querySelector('.rlost')?.remove(); say(`${name} wasn't found on this PC.`); page.querySelector('.rbtns')?.after(el('div', { class:'rlost' }, el('button', { onclick:() => api.open(site) }, icon('download'), `Get ${name}`), el('button', { onclick:() => locate(key, name, word) }, icon('folder'), 'Find it myself'))); }
  const jagex = () => go('the Jagex Launcher', () => api.jagex(d.jagex), () => lost('the Jagex Launcher', 'https://www.jagex.com/en-GB/launcher', 'jagex', /jagex/i));
  const lite = () => go('RuneLite', () => api.runelite(d.exe), () => lost('RuneLite', 'https://runelite.net/', 'exe', /runelite/i));
  function playPage() {
    const scene = el('div', { class:'scene' }, el('i', { class:'rmoon' }), ...Array.from({ length:14 }, (_, i) => { const e = el('i', { class:'ember' }); e.style.cssText = `left:${(i * 37) % 100}%;animation-delay:${-(i * 1.7) % 9}s;animation-duration:${6 + i % 5}s`; return e; }), el('div', { class:'plate' }, el('b', {}, 'Old School'), el('small', {}, 'Your adventure awaits')));
    const slot = (glyph, label, url) => el('button', { class:'slot', title:label, onclick:() => api.open(url) }, icon(glyph), el('span', {}, label));
    page.replaceChildren(scene, el('div', { class:'rbtns' }, el('button', { class:'enter', onclick:jagex }, icon('sword'), el('span', {}, 'Jagex Launcher', el('small', {}, 'Sign in and pick your character')), icon('sword')), el('button', { class:'enter lite', onclick:lite }, icon('rune'), el('span', {}, 'RuneLite', el('small', {}, 'Go straight to the client')), icon('rune'))),
      el('div', { class:'slots' }, slot('book', 'Wiki', 'https://oldschool.runescape.wiki'), slot('coins', 'Prices', 'https://prices.runescape.wiki/osrs/'), slot('trophy', 'Hiscores', 'https://secure.runescape.com/m=hiscore_oldschool/overall'), slot('web', 'Worlds', 'https://oldschool.runescape.com/slu'), slot('chart', 'Skill calc', 'https://oldschool.runescape.wiki/w/Calculators'), slot('notes', 'News', 'https://secure.runescape.com/m=news/archive?oldschool=1'), slot('todo', 'Quests', 'https://oldschool.runescape.wiki/w/Quests/List'), slot('plane', 'World map', 'https://maps.runescape.wiki/osrs/')));
  }
  // ---- the plugin book ----
  let info = null, turn = 0;
  const box = (on, title, fn) => { const b = el('button', { class:'rbox' + (on ? ' on' : ''), role:'checkbox', title, onclick:fn }, on ? icon('todo') : null); b.setAttribute('aria-checked', on); if (on) b.replaceChildren(el('i')); return b; };
  const people = n => n > 999 ? (n / 1000).toFixed(n < 9950 ? 1 : 0).replace('.0', '') + 'K' : n;
  async function plugPage() {
    const me = ++turn; d.book ||= 'on'; const find = el('input', { class:'rfind', placeholder:'Search plugins', value:'' }), list = el('div', { class:'rlist' }, el('p', { class:'rempty' }, 'Opening the plugin book…')), count = el('small'), by = el('select', { title:'Sort by' }, ...[['popular','Most used'], ['updated','Just updated'], ['new','Newest'], ['name','A to Z']].map(([v, n]) => el('option', { value:v }, n))); by.value = d.hubSort || 'popular';
    const tab = (k, n) => el('button', { class:d.book === k ? 'on' : '', onclick:() => { d.book = k; commit(); plugPage(); } }, n);
    page.replaceChildren(el('div', { class:'rtabs' }, tab('on', 'Turned on'), tab('all', 'Built in'), tab('mine', 'My Hub'), tab('hub', 'Plugin Hub')), el('div', { class:'rbar' }, find, d.book === 'hub' ? by : count), list);
    info = await ask('list'); if (me !== turn) return; if (!info) return list.replaceChildren(el('p', { class:'rempty' }, 'Couldn\'t read your plugins.')); if (info.note) list.before(el('p', { class:'rtip' }, info.note)); else if (info.running) list.before(el('p', { class:'rtip' }, 'RuneLite is open. Close it to change plugins here.'));
    const flip = async (act, args, done, text) => { if (await ask(act, args)) { done(); say(text); } }, line = (pic, name, sub, text, tick) => el('div', { class:'rrow' }, pic, el('div', {}, el('b', {}, name), sub ? el('small', {}, sub) : null, el('span', {}, text)), tick);
    const gem = n => { const i = el('i', { class:'gem' }, n[0].toUpperCase()); i.style.setProperty('--h', hueOf(n)); return i; };
    function core() { const q = find.value.trim().toLowerCase(), l = info.plugins.filter(p => (d.book === 'all' || p.on) && `${p.name} ${p.text} ${p.tags}`.toLowerCase().includes(q)); count.textContent = `${info.plugins.filter(p => p.on).length} of ${info.plugins.length} on`; list.replaceChildren(...l.map(p => line(gem(p.name), p.name, '', p.text, box(p.on, p.on ? 'Turn off' : 'Turn on', () => flip('toggle', { key:p.key, on:!p.on }, () => { p.on = !p.on; const at = list.scrollTop; core(); list.scrollTop = at; }, `${p.name} is ${p.on ? 'off' : 'on'} the next time you play.`))))); if (!l.length) list.append(el('p', { class:'rempty' }, q ? 'No plugins match.' : 'Nothing is turned on.')); }
    let at = 1; async function hub(add) { const t = ++turn, own = d.book === 'mine'; if (!add) at = 1; const r = own && !info.hub.length ? { items:[], total:0 } : await api.runePlug('hubSearch', { q:find.value.trim(), sort:own ? 'name' : by.value, page:at, only:own ? info.hub : undefined }); if (t !== turn) return; if (!r || r.error) return list.replaceChildren(el('p', { class:'rempty' }, r?.error || 'Try again in a moment.'), el('button', { class:'rmore', onclick:() => hub() }, 'Try again')); if (!add) { list.replaceChildren(); list.scrollTop = 0; } list.querySelector('.rmore')?.remove(); if (own) count.textContent = `${info.hub.length} installed`;
      list.append(...r.items.map(p => { const have = () => info.hub.includes(p.id), pic = p.icon ? el('img', { src:p.icon, loading:'lazy', onerror:() => pic.replaceWith(gem(p.name)) }) : gem(p.name), b = el('button', { class:'rget' }), row = line(pic, p.name, [p.author && 'by ' + p.author, p.users && people(p.users) + ' players'].filter(Boolean).join('  ·  '), p.text, b), show = () => { b.textContent = have() ? 'Remove' : 'Install'; b.classList.toggle('have', have()); }; b.onclick = () => { const on = !have(), set = () => flip('hubSet', { id:p.id, on }, () => { info.hub = on ? [...info.hub, p.id] : info.hub.filter(x => x !== p.id); show(); if (own) row.remove(); }, on ? `${p.name} added. RuneLite downloads it the next time you play.` : `${p.name} removed.`); if (on && p.warning && b.dataset.ok !== '1') { b.dataset.ok = '1'; b.textContent = 'Install anyway'; return say('Warning from RuneLite: ' + p.warning, 0); } set(); }; show(); return row; }));
      if (!list.childElementCount) list.append(el('p', { class:'rempty' }, own ? 'Nothing from the Plugin Hub yet. Open the Plugin Hub tab to add some.' : 'No plugins match.')); if (r.more) list.append(el('button', { class:'rmore', onclick:() => { at++; hub(true); } }, 'Show more')); }
    const show = ['hub','mine'].includes(d.book) ? () => hub() : core; let wait; find.oninput = () => { clearTimeout(wait); wait = setTimeout(show, 220); }; by.onchange = () => { d.hubSort = by.value; commit(); hub(); }; show();
  }
  // ---- music ----
  const title = el('div', { class:'track' }), bars = el('div', { class:'eq' }, ...Array.from({ length:24 }, (_, i) => { const b = el('i'); b.style.animationDelay = -(i * 137 % 900) / 1000 + 's'; return b; })), player = runePlayer(show), mute = btn('volume', 'Mute', () => player.mute()), play = btn('play', 'Play', () => player.state.playing ? player.stop() : player.play(), 'medal'), vol = el('input', { type:'range', min:0, max:1, step:0.02, value:0.6, title:'Music volume', oninput:() => player.setVolume(+vol.value) });
  function show() { const s = player.state; title.textContent = s.name; bars.classList.toggle('on', s.playing && !s.muted); play.replaceChildren(icon(s.playing ? 'pause' : 'play')); play.title = s.playing ? 'Stop' : 'Play'; mute.replaceChildren(icon(s.muted ? 'muted' : 'volume')); mute.title = s.muted ? 'Unmute' : 'Mute'; }
  const songs = el('div', { class:'soundbar' }, el('div', { class:'rsong' }, icon('music'), title, bars), el('div', { class:'transport' }, btn('prev', 'Previous track', () => player.skip(-1)), play, btn('stop', 'Stop', () => player.stop()), btn('next', 'Skip', () => player.skip(1)), mute, vol, btn('plus', 'Add your own music files', async () => { const picked = await api.pick('audio'); if (!picked.length) return; d.tracks = [...(d.tracks || []), ...picked]; commit(); say(`Added ${picked.length} track${picked.length === 1 ? '' : 's'}.`); }, 'mine')));
  const PAGES = { play:['sword', 'Play', playPage], plugins:['rune', 'Plugins', plugPage] };
  function open(k) { d.page = k; turn++; stones.replaceChildren(...Object.entries(PAGES).map(([p, [g, n]]) => el('button', { class:p === k ? 'on' : '', onclick:() => { commit(); open(p); } }, icon(g), n))); page.dataset.page = k; PAGES[k][2](); }
  body.append(stones, page, chat, songs); open(PAGES[d.page] ? d.page : 'play'); show();
}
