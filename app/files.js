// The launcher's Files tab. "My space" is a virtual tree of shortcuts: nothing on disk is ever moved, renamed or deleted.
let filesAt = [], browseAt = null, filesMode = 'mine';

const uid = () => 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const baseName = p => p.split(/[\\/]/).filter(Boolean).pop() || p;

function filesView(host, { d, save, menu, ask, library }) {
  d.space ||= { items:[] };
  const trail = () => {   // folders from the top down to where we are
    const out = [d.space];
    for (const id of filesAt) { const next = out.at(-1).items.find(x => x.id === id && x.type === 'folder'); if (!next) break; out.push(next); }
    filesAt = out.slice(1).map(x => x.id); return out;
  };
  const here = () => trail().at(-1);
  const redraw = () => filesView(host, { d, save, menu, ask, library });
  const changed = () => { save(); redraw(); };
  const add = entry => { here().items.push({ id:uid(), ...entry }); };
  const holds = (node, id) => node.id === id || !!node.items?.some(x => holds(x, id));
  function move(id, target) {
    const from = (function find(n) { return n.items.some(x => x.id === id) ? n : n.items.filter(x => x.items).map(find).find(Boolean); })(d.space);
    const node = from?.items.find(x => x.id === id);
    if (!node || holds(node, target.id) && target !== d.space) return;
    from.items.splice(from.items.indexOf(node), 1); target.items.push(node); changed();
  }
  function reorder(id, before) {
    const list = here().items, i = list.findIndex(x => x.id === id);
    if (i < 0 || id === before.id) return;
    const [node] = list.splice(i, 1); list.splice(list.indexOf(before), 0, node); changed();
  }
  const dropTarget = (node, fn) => {
    node.ondragover = e => { if (e.dataTransfer.types.includes('text/x-item')) { e.preventDefault(); e.stopPropagation(); node.classList.add('hover'); } };
    node.ondragleave = () => node.classList.remove('hover');
    node.ondrop = e => { const id = e.dataTransfer.getData('text/x-item'); if (!id) return; e.preventDefault(); e.stopPropagation(); node.classList.remove('hover'); fn(id); };
  };

  function fileArt(path) {
    const art = el('div', { class:'fileart' }, icon(/^https?:/i.test(path) ? 'web' : 'file'));
    api.art({ path }).then(u => u && art.replaceChildren(el('img', { src:u, draggable:false })));
    return art;
  }
  // little pictures of what is inside a folder
  const inside = x => (x.items || []).slice(0, 9).map(k => () => k.type === 'app' ? api.art({ id:k.app }) : k.type === 'folder' ? (k.look?.skin && SKINS[k.look.skin] ? `folders/${k.look.skin}.webp` : 'folders/emerald.webp') : api.icon(k.path));
  function look(folder) {
    const now = folder.look || { finish:folder.design || 'classic', shape:'classic', color:folder.color || HUES[0] };
    const sheet = el('div', { class:'sheet' }, el('div', { class:'bar' }, el('button', { title:'Back', onclick:() => { sheet.remove(); redraw(); } }, icon('back')), el('b', {}, folder.name)),
      folderEditor(now, spec => { folder.look = spec; delete folder.design; delete folder.color; save(); }, state.folders, inside(folder), { name:folder.name, rename:v => { if (v) { folder.name = v; save(); } } }));
    document.querySelector('#card').append(sheet);
  }
  function options(x) {
    const up = trail().at(-2);
    menu(x.name, [
      ...(x.type === 'folder' ? [['Customize folder…', 'palette', () => look(x)]] : []),
      ['Rename (here only)', 'notes', () => ask('Rename', x.name, v => { x.name = v; changed(); })],
      ...(up ? [['Move up a level', 'back', () => move(x.id, up)]] : []),
      ...here().items.filter(f => f.type === 'folder' && f !== x).slice(0, 6).map(f => [`Move into ${f.name}`, 'folder', () => move(x.id, f)]),
      ['Remove (keeps the real file)', 'close', () => { here().items = here().items.filter(y => y !== x); changed(); }]]);
  }
  function tile(x) {
    const art = x.type === 'folder' ? folderArt(x.look || x.design, x.color, inside(x), x.name) : x.type === 'app' ? el('div', { class:'fileart' }, icon('window')) : x.dir ? folderArt(x.look || state.folder, '', [], x.name) : fileArt(x.path);
    if (x.type === 'app') api.art({ id:x.app }).then(u => u && art.replaceChildren(el('img', { src:u, draggable:false })));
    const node = el('div', { class:'ftile', draggable:true, tabIndex:0, title:x.path || x.name }, art, folderLabel(el('span', {}, x.name), x.look),
      el('button', { class:'more', onclick:e => { e.stopPropagation(); options(x); } }, '⋯'));
    node.onclick = async () => {
      if (x.type === 'folder') { filesAt.push(x.id); return redraw(); }
      const error = await (x.type === 'app' ? api.launch(x.app) : api.open(x.path));
      if (error) menu(`Couldn't open ${x.name}`, []);
    };
    node.oncontextmenu = e => { e.preventDefault(); options(x); };
    node.ondragstart = e => e.dataTransfer.setData('text/x-item', x.id);
    dropTarget(node, id => x.type === 'folder' && id !== x.id ? move(id, x) : reorder(id, x));
    return node;
  }

  function programPicker() {
    const list = el('div', { class:'ws-list one' });
    const find = el('input', { class:'field', placeholder:'Search programs and games' });
    const sheet = el('div', { class:'sheet' }, el('div', { class:'bar' }, el('button', { onclick:() => { sheet.remove(); redraw(); } }, icon('back')), el('b', {}, 'Add a program')), find, list);
    const show = () => list.replaceChildren(...library().filter(a => a.installed !== false && a.name.toLowerCase().includes(find.value.toLowerCase())).slice(0, 150)
      .map(a => el('button', { class:'pickrow', onclick:e => { add({ type:'app', app:a.id, name:a.name }); save(); e.currentTarget.disabled = true; } }, icon('plus'), a.name)));
    find.oninput = show; show(); document.querySelector('#card').append(sheet); find.focus();
  }

  const modes = el('div', { class:'seg modes' }, ...[['mine','My space'], ['pc','This PC']].map(([k, n]) =>
    el('button', { class:filesMode === k ? 'on' : '', onclick:() => { filesMode = k; redraw(); } }, n)));
  const grid = el('div', { class:'fgrid' });

  if (filesMode === 'mine') {
    const path = trail();
    const crumbs = el('div', { class:'crumbs' }, ...path.map((f, i) => {
      const b = el('button', { onclick:() => { filesAt = filesAt.slice(0, i); redraw(); } }, i ? f.name : 'My space');
      dropTarget(b, id => move(id, f)); return b;
    }));
    const tools = el('div', { class:'row ftools' },
      el('button', { onclick:() => ask('New folder', '', n => { add({ type:'folder', name:n, look:structuredClone(state.folder), items:[] }); changed(); }) }, icon('plus'), 'Folder'),
      el('button', { onclick:async () => { (await api.pick('file')).forEach(p => add({ type:'link', name:baseName(p), path:p })); changed(); } }, icon('plus'), 'File'),
      el('button', { onclick:programPicker }, icon('plus'), 'Program'),
      el('button', { class:'smart', title:'Suggest folders for your programs, games and files', onclick:() => document.querySelector('#card').append(organizeSheet({ library:library(), space:d.space, here:here(), apply:changed })) }, icon('bot'), 'Organize for me'),
      ...(here().items.some(x => x.type === 'folder') ? [el('button', { title:'Give every folder here a symbol and color that suits its name', onclick:() => { here().items.forEach(x => { if (x.type === 'folder') x.look = autoLook(x.name, x.look); }); changed(); } }, icon('star'), 'Auto style'),
        el('button', { title:'New random colors', onclick:() => { here().items.forEach(x => { if (x.type === 'folder') x.look = { ...(x.look?.skin || !x.look ? autoLook(x.name, x.look) : x.look), color:shuffleColor() }; }); changed(); } }, icon('refresh'), 'Shuffle colors')] : []));
    grid.append(...here().items.map(tile));
    if (!here().items.length) grid.append(el('div', { class:'blank' }, folderArt(state.folder), el('b', {}, 'Your space is empty'), 'Make a folder or drag files in. Your real files stay where they are.'));
    host.replaceChildren(modes, crumbs, grid, tools);
  } else {
    const bar = el('div', { class:'crumbs' }), note = el('div', { class:'dim' });
    host.replaceChildren(modes, bar, grid, note);
    api.ls(browseAt).then(res => {
      if (!grid.isConnected) return;
      bar.replaceChildren(el('button', { onclick:() => { browseAt = null; redraw(); } }, 'This PC'),
        ...(browseAt ? [el('button', { onclick:() => { browseAt = res.parent; redraw(); } }, icon('back'), 'Up'), el('span', { class:'dim' }, browseAt)] : []));
      grid.append(...res.entries.map(x => {
        const art = x.dir ? folderArt(state.folder) : fileArt(x.path);
        const pin = () => { d.space.items.push({ id:uid(), type:'link', name:x.name, path:x.path, dir:x.dir }); save(); note.textContent = `Added "${x.name}" to My space`; };
        const node = el('div', { class:'ftile', tabIndex:0, title:x.path }, art, el('span', {}, x.name),
          el('button', { class:'more', title:'Add to My space', onclick:e => { e.stopPropagation(); pin(); } }, '+'));
        node.onclick = () => { if (x.dir) { browseAt = x.path; redraw(); } else api.open(x.path); };
        node.oncontextmenu = e => { e.preventDefault(); pin(); };
        return node;
      }));
      if (res.error) note.textContent = res.error; else if (!res.entries.length) grid.append(el('div', { class:'dim empty' }, 'This folder is empty.'));
    });
  }
  // files dragged in from Windows become shortcuts in the current virtual folder
  document.ondragover = e => e.preventDefault();
  document.ondrop = e => {
    e.preventDefault(); document.body.classList.remove('over');
    if (!e.dataTransfer.files.length) return;
    for (const f of e.dataTransfer.files) { const p = api.pathFor(f); if (p) add({ type:'link', name:baseName(p), path:p, dir:!/\.[a-z0-9]{1,8}$/i.test(p) }); }
    filesMode = 'mine'; changed();
  };
}
