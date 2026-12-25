// The mod manager. Finds mods on Thunderstore, GameBanana and Modrinth, downloads them and puts their files in the game's own folders.
// It never runs anything it downloads, and it remembers every file it adds, so a mod can be switched off or taken out cleanly.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFile } = require('child_process'), { Readable, Transform } = require('stream'), { pipeline } = require('stream/promises');
const KNOWN = require('./modgames.json');   // game list from Thunderstore's open ecosystem data
const TS = 'https://thunderstore.io/api', GB = 'https://gamebanana.com/apiv11', MR = 'https://api.modrinth.com/v2', UA = { 'User-Agent':'Lumipine/1.6 (desktop widgets)' };
let env;   // { lib, state, save, data, pickFolder, pickFile, fetch, unpack }
const init = e => { env = e; };
const plain = s => String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[™®©]|\b(the|edition|game of the year|goty|definitive|remastered)\b/g, '').replace(/[^\p{L}\p{N}]/gu, '');
const text = (s, n = 6000) => String(s || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<li[^>]*>/gi, '\n• ').replace(/<br\s*\/?>|<\/(p|div|h\d|ul|ol|tr)>/gi, '\n').replace(/<[^>]*>/g, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^\s{0,3}#{1,6}\s*/gm, '').replace(/(\*\*|__|`{1,3})/g, '').replace(/^\s*[-*]\s+/gm, '• ').replace(/^\s*\|?[\s:|-]{5,}\|?\s*$/gm, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);
const https = u => /^https:\/\//.test(u || '') ? u : null;
const say = m => Object.assign(new Error(m), { plain:true });
const exists = p => { try { fs.accessSync(p); return true; } catch { return false; } };
const isDir = p => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const list = d => { try { return fs.readdirSync(d, { withFileTypes:true }); } catch { return []; } };

async function json(url, soft) {
  let r; try { r = await (env.fetch || fetch)(url, { headers:UA, signal:AbortSignal.timeout(15000) }); } catch { if (soft) return null; throw say(`Couldn't reach ${new URL(url).hostname}. Check your internet and try again.`); }
  if (!r.ok) { if (soft) return null; throw say(r.status === 429 ? 'That site asked us to slow down. Wait a minute and try again.' : `${new URL(url).hostname} answered with an error (${r.status}).`); }
  try { return await r.json(); } catch { if (soft) return null; throw say(`${new URL(url).hostname} sent something unexpected.`); }
}
// ---- games ----
const mc = () => path.join(env.home?.() || process.env.APPDATA || '', '.minecraft');
const known = g => { const [src, id] = g.id.split(/:(.*)/s); return KNOWN.find(k => src === 'steam' ? k.s.includes(id) : src === 'epic' && k.e.includes(id)) || KNOWN.find(k => plain(k.n) === plain(g.name)); };
// where mods go when a game has no Thunderstore loader; keep = leave the zip closed, loose = files go straight in
const PLACES = { 504230:['Mods', 'keep'], 413150:['Mods'], 294100:['Mods'], 440:['tf/custom'], 240:['cstrike/custom'], 4000:['garrysmod/addons'], 550:['left4dead2/addons', 'loose'], 377160:['Data', 'loose'], 489830:['Data', 'loose'], 72850:['Data', 'loose'], 22380:['Data', 'loose'], 1091500:['archive/pc/mod', 'loose'], 1174180:['lml'], 251570:['Mods'], 292030:['Mods'], 227300:['mod', 'loose'] };
function detect(g) {
  const p = g.id.startsWith('steam:') && PLACES[g.id.slice(6)]; if (p) return { rel:p[0], how:p[1] || 'folder' };
  if (!g.dir) return null; const top = list(g.dir).filter(e => e.isDirectory()).map(e => e.name);
  for (const d of ['', ...top]) { const paks = path.join(g.dir, d, 'Content', 'Paks'); if (isDir(paks)) return { rel:[d, 'Content/Paks/~mods'].filter(Boolean).join('/'), how:'folder' }; }
  const m = top.find(n => /^mods?$/i.test(n)); return m ? { rel:m, how:'folder' } : null;
}
const saved = g => (env.state().mods ||= {})[g.id] ||= {};
async function games() {
  const st = env.state(), own = st.modGames ||= [], out = [];
  if (isDir(mc())) out.push({ id:'minecraft', name:'Minecraft', source:'minecraft', dir:mc() });
  for (const x of await env.lib()) if (['steam','epic','gog','ubi'].includes(x.source)) out.push({ id:x.id, name:x.name, source:x.source, dir:x.installed === false ? null : x.dir, workshop:!!x.workshop });
  for (const o of own) out.push({ ...o, source:'own' }); return out;
}
const game = async id => { const g = (await games()).find(x => x.id === id); if (!g) throw say('That game is not in your library any more.'); return g; };
const loaderOf = g => known(g)?.l || (g.dir && isDir(path.join(g.dir, 'BepInEx')) ? 'bepinex' : g.dir && isDir(path.join(g.dir, 'MelonLoader')) ? 'melonloader' : '');
const auto = l => /^(bepinex|melonloader|recursive-melonloader)$/.test(l);
function place(g) { const s = saved(g); if (s.folder) return { abs:s.folder, how:s.how || detect(g)?.how || 'folder' }; const d = detect(g); return d && g.dir ? { abs:path.join(g.dir, d.rel), how:d.how } : null; }
async function info({ id }) {
  const g = await game(id), k = known(g), s = saved(g), l = loaderOf(g), sources = g.id === 'minecraft' ? ['mr'] : [...(k ? ['ts'] : []), 'nx', 'gb'], book = read(g);
  const mcv = g.id === 'minecraft' ? [...new Set(list(path.join(mc(), 'versions')).map(e => e.name))] : [];
  const loaders = mcv.flatMap(n => { const v = n.match(/\b1\.\d+(?:\.\d+)?\b|\b2\d\.\d+(?:\.\d+)?\b/g)?.pop(), t = n.match(/neoforge|fabric|forge|quilt/i)?.[0].toLowerCase(); return t ? [{ loader:t, version:t === 'neoforge' ? n.match(/neoforge-(\d+\.\d+)/i) ? '1.' + n.match(/neoforge-(\d+\.\d+)/i)[1].replace(/\.0$/, '') : v : v }] : []; });
  return { id, name:g.name, source:g.source, installed:!!g.dir, sources, workshop:g.source === 'steam' ? g.id.slice(6) : null, loader:auto(l) ? l : '', loaders, folder:g.id === 'minecraft' ? mc() : auto(l) && !s.folder ? g.dir : place(g)?.abs || null, gb:s.gb || null, mods:book.map(m => ({ ...m, files:undefined, count:m.files.length })) };
}
// ---- what is installed ----
const bookFile = g => path.join(env.data, 'mods', g.id.replace(/[^\w-]/g, '_') + '.json');
const read = g => { try { const b = JSON.parse(fs.readFileSync(bookFile(g), 'utf8')); return Array.isArray(b) ? b : []; } catch { return []; } };
const write = (g, b) => { fs.mkdirSync(path.dirname(bookFile(g)), { recursive:true }); fs.writeFileSync(bookFile(g) + '.tmp', JSON.stringify(b)); fs.renameSync(bookFile(g) + '.tmp', bookFile(g)); };
const store = (g, m, kind) => path.join(env.data, 'mods', kind, g.id.replace(/[^\w-]/g, '_'), m.key.replace(/[^\w.-]/g, '_'));
function inside(base, rel) { const full = path.resolve(base, rel), root = path.resolve(base); if (full !== root && !full.startsWith(root + path.sep)) throw say('This mod tries to write outside the game folder, so it was not installed.'); return full; }
function move(a, b) { fs.mkdirSync(path.dirname(b), { recursive:true }); try { fs.renameSync(a, b); } catch (e) { if (e.code !== 'EXDEV') throw e; fs.copyFileSync(a, b); fs.unlinkSync(a); } }
function tidy(base, rels) { const dirs = new Set(); for (const r of rels) { let d = path.dirname(r); while (d && d !== '.') { dirs.add(d); d = path.dirname(d); } } for (const d of [...dirs].sort((a, b) => b.length - a.length)) { try { fs.rmdirSync(inside(base, d)); } catch {} } }
const busy = e => e.plain ? e : say(/EBUSY|EPERM|EACCES/.test(e.code) ? 'Windows would not let the files change. Close the game and try again.' : e.code === 'ENOSPC' ? 'The drive is full.' : "Couldn't change the mod's files: " + e.message);
function lift(g, m) {   // takes a mod's files out of the game and puts back what they replaced
  const off = store(g, m, 'off'), keep = store(g, m, 'kept'), done = []; fs.rmSync(off, { recursive:true, force:true });
  try { for (const r of m.files) { const f = inside(m.base, r); if (!exists(f)) continue; move(f, inside(off, r)); done.push(r); } } catch (e) { for (const r of done) try { move(inside(off, r), inside(m.base, r)); } catch {} throw busy(e); }
  for (const r of m.kept || []) { const k = inside(keep, r); if (exists(k)) try { move(k, inside(m.base, r)); } catch {} } tidy(m.base, m.files);
}
function lay(g, m, from) {   // puts a mod's files into the game; anything already there is kept safe
  const keep = store(g, m, 'kept'), mine = new Set(read(g).filter(x => x.key !== m.key && x.on && x.base === m.base).flatMap(x => x.files.map(f => f.toLowerCase()))), done = []; m.kept = [];
  try { for (const r of m.files) { const src = inside(from, r), dst = inside(m.base, r); if (!exists(src)) continue; if (exists(dst)) { if (mine.has(r.toLowerCase())) fs.unlinkSync(dst); else { move(dst, inside(keep, r)); m.kept.push(r); } } move(src, dst); done.push(r); } }
  catch (e) { for (const r of done) try { move(inside(m.base, r), inside(from, r)); } catch {} for (const r of m.kept) try { move(inside(keep, r), inside(m.base, r)); } catch {} throw busy(e); }
}
async function toggle({ id, key, on }) { const g = await game(id), b = read(g), m = b.find(x => x.key === key); if (!m || m.on === !!on) return true; if (on) { lay(g, m, store(g, m, 'off')); fs.rmSync(store(g, m, 'off'), { recursive:true, force:true }); } else lift(g, m); m.on = !!on; write(g, b); return true; }
// everything at once; the mod loader itself stays unless it is chosen by name
async function all({ id, on, keys, gone }) { const g = await game(id); let n = 0; for (const m of read(g)) { if (keys ? !keys.includes(m.key) : m.loader) continue; if (gone) await remove({ id, key:m.key }); else if (m.on !== !!on) await toggle({ id, key:m.key, on }); else continue; n++; } return n; }
async function remove({ id, key }) { const g = await game(id), b = read(g), m = b.find(x => x.key === key); if (!m) return true; if (m.on) lift(g, m); for (const k of ['off','kept']) fs.rmSync(store(g, m, k), { recursive:true, force:true }); write(g, b.filter(x => x !== m)); return true; }
// ---- searching ----
async function gbGame(g) {
  const s = saved(g); if (s.gb) return s.gb; const want = plain(g.name), rows = r => (Array.isArray(r) ? r : r?._aRecords || []).map(x => ({ id:x._idRow, name:String(x._sName || '') })).filter(x => Number.isInteger(x.id) && x.name), q = encodeURIComponent(g.name.replace(/[™®©]/g, ''));
  for (const u of [`${GB}/Util/Game/NameMatch?_sName=${q}&_nPerpage=10&_nPage=1`, `${GB}/Util/Search/Results?_sModelName=Game&_sOrder=best_match&_sSearchString=${q}&_nPage=1`]) { const hit = rows(await json(u, true)).find(x => plain(x.name) === want); if (hit) { s.gb = hit.id; env.save(); return hit.id; } } return null;
}
const gbShow = r => r && r._idRow && r._sName && (r._sModelName || 'Mod') === 'Mod' && (r._sInitialVisibility || 'show') === 'show' && !r._bHasContentRatings && !r._bIsObsolete;
const gbPic = r => { const i = r._aPreviewMedia?._aImages?.[0]; return i ? https(`${i._sBaseUrl}/${i._sFile530 || i._sFile220 || i._sFile}`) : null; };
const gbCard = r => ({ src:'gb', id:String(r._idRow), name:r._sName, author:r._aSubmitter?._sName || '', text:r._aRootCategory?._sName || r._aCategory?._sName || '', icon:gbPic(r), wide:true, likes:r._nLikeCount || 0, views:r._nViewCount || 0, updated:(r._tsDateModified || r._tsDateUpdated || r._tsDateAdded || 0) * 1000, version:r._sVersion || '', page:https(r._sProfileUrl) });
async function gbSearch(g, { q, sort, page }) {
  const id = await gbGame(g); if (!id) return { items:[], total:0, need:'gb' }; const e = encodeURIComponent, words = q.toLowerCase().split(/\s+/).filter(Boolean), fits = r => gbShow(r) && (!r._aGame || r._aGame._idRow === id), named = r => words.every(w => r._sName.toLowerCase().includes(w));
  const order = { popular:'Generic_MostDownloaded', liked:'Generic_MostLiked', updated:'Generic_LatestModified', new:'Generic_Newest' }[sort] || 'Generic_MostDownloaded', idx = `${GB}/Mod/Index?_nPerpage=20&_nPage=${page}&_aFilters%5BGeneric_Game%5D=${id}`;
  let r = null, ok = null; const pick = (x, f) => { const l = (x?._aRecords || []).filter(f); return l.length || (x && !(x._aRecords || []).length) ? l : null; };
  if (q) { r = await json(`${GB}/Util/Search/Results?_sModelName=Mod&_sOrder=best_match&_idGameRow=${id}&_sSearchString=${e(q)}&_nPage=${page}`, true); ok = pick(r, fits); if (!ok) { r = await json(`${idx}&_aFilters%5BGeneric_Name%5D=contains%2C${e(q)}`, true); ok = pick(r, x => fits(x) && named(x)); } }
  else { r = await json(`${idx}&_sSort=${order}`, true); ok = pick(r, fits); if (!ok) { r = await json(idx, true); ok = pick(r, fits); } }
  if (!ok) { r = await json(`${GB}/Game/${id}/Subfeed?_nPage=${page}&_sSort=${sort === 'updated' ? 'updated' : sort === 'new' ? 'new' : 'default'}&_csvModelInclusions=Mod`); ok = (r._aRecords || []).filter(x => gbShow(x) && (!q || named(x))); }
  const total = r._aMetadata?._nRecordCount || 0, per = r._aMetadata?._nPerpage || 15; return { items:ok.map(gbCard), total:q && !ok.length ? 0 : total, more:r._aMetadata?._bIsComplete === false && page * per < total };
}
// Nexus Mods: its public search lists mods; the download itself happens on its site, as Nexus asks of apps without a paid account
async function nexus(query, variables, soft) {
  let r, j; try { r = await (env.fetch || fetch)('https://api.nexusmods.com/v2/graphql', { method:'POST', headers:{ ...UA, 'Content-Type':'application/json', 'Application-Name':'Lumipine', 'Application-Version':'1.6' }, body:JSON.stringify({ query, variables }), signal:AbortSignal.timeout(15000) }); j = await r.json(); } catch { if (soft) return null; throw say("Couldn't reach Nexus Mods. Try again in a moment, or open its site from ⋯ More."); }
  if (!j?.data || j.errors) { if (soft) return null; throw say('Nexus Mods did not answer the search. Its site still works from ⋯ More.'); } return j.data;
}
async function nxGame(g) { const s = saved(g); if (s.nx) return s.nx; const name = g.name.replace(/[™®©]/g, '').trim(); for (const op of ['EQUALS','WILDCARD']) { const r = await nexus('query($f:GamesSearchFilter){games(filter:$f,count:20){nodes{id name domainName}}}', { f:{ name:[{ op, value:op === 'EQUALS' ? name : `*${name.split(/[:\-–]/)[0].trim()}*` }] } }, op === 'EQUALS'), hit = r?.games?.nodes?.find(x => plain(x.name) === plain(g.name)); if (hit && /^[a-z0-9]+$/i.test(hit.domainName)) { s.nx = hit.domainName; s.nxid = Number(hit.id) || 0; env.save(); return s.nx; } } return null; }
const NXF = 'modId name summary author version downloads endorsements updatedAt pictureUrl thumbnailUrl thumbnailLargeUrl adultContent status';
const nxCard = (x, dom) => ({ src:'nx', id:`${dom}/${x.modId}`, name:x.name, author:x.author || '', text:text(x.summary, 300), icon:https(x.thumbnailLargeUrl) || https(x.thumbnailUrl) || https(x.pictureUrl), wide:true, downloads:x.downloads || 0, likes:x.endorsements || 0, updated:Date.parse(x.updatedAt) || 0, version:x.version || '', page:`https://www.nexusmods.com/${dom}/mods/${x.modId}` });
async function nxSearch(g, { q, sort, page }) {
  const dom = await nxGame(g); if (!dom) return { items:[], total:0, need:'nx' }; const f = { op:'AND', gameDomainName:[{ op:'EQUALS', value:dom }], adultContent:[{ op:'EQUALS', value:false }] }; if (q) f.name = [{ op:"WILDCARD", value:q.replace(/[*?]/g, "") }];
  const by = { popular:'downloads', liked:'endorsements', updated:'updatedAt', new:'createdAt' }[sort] || 'downloads', r = await nexus(`query($f:ModsFilter,$s:[ModsSort!],$o:Int){mods(filter:$f,sort:$s,offset:$o,count:20){totalCount nodes{${NXF}}}}`, { f, s:[{ [by]:{ direction:'DESC' } }], o:(page - 1) * 20 }), total = r.mods?.totalCount || 0;
  return { total, more:page * 20 < total, items:(r.mods?.nodes || []).filter(x => !x.adultContent && Number.isInteger(x.modId) && (!x.status || x.status === 'published')).map(x => nxCard(x, dom)) };
}
const nxOne = async (id, full) => { const m = /^([a-z0-9]+)\/(\d+)$/i.exec(id); if (!m) throw say('That mod has an unusual address.'); const r = await nexus(`query($f:ModsFilter){mods(filter:$f,count:40){nodes{${NXF}${full ? ' description' : ''}}}}`, { f:{ op:'AND', gameDomainName:[{ op:'EQUALS', value:m[1] }], ...(full ? { name:[{ op:'EQUALS', value:full }] } : {}) } }, true); return { dom:m[1], mod:m[2], x:r?.mods?.nodes?.find(n => String(n.modId) === m[2]) }; };
let watching = null; const unwatch = () => { clearInterval(watching?.timer); watching = null; return true; };
// waits for the file the person downloads from the mod's own page; Nexus puts the mod's number in the file name
function nxWait(g, meta, num, tell) {
  unwatch(); const dir = env.downloads(), from = Date.now() - 5000, sizes = new Map(), until = Date.now() + 20 * 60000, me = watching = { num }; let busyNow = false;
  me.timer = setInterval(async () => { if (watching !== me || busyNow) return; if (Date.now() > until) { unwatch(); tell({ id:g.id, wait:'gone' }); return; }
    for (const e of list(dir)) { if (!e.isFile() || !new RegExp(`(^|[^0-9])${num}([^0-9]|$)`).test(e.name) || !/\.(zip|7z|rar|dll|pak|jar|esp|esm|esl)$/i.test(e.name)) continue; const f = path.join(dir, e.name); let st; try { st = fs.statSync(f); } catch { continue; } if (Math.max(st.mtimeMs, st.ctimeMs) < from || !st.size) continue; if (sizes.get(f) !== st.size) { sizes.set(f, st.size); continue; }
      busyNow = true; tell({ id:g.id, name:meta.name, step:'Installing', part:1 }); let r; try { fs.mkdirSync(path.join(env.data, 'mods'), { recursive:true }); const job = working.then(() => put(g, { ...meta, file:e.name.replace(/ \(\d+\)(?=\.\w+$)/, '') }, f)); working = job.catch(() => {}); r = await job; } catch (x) { r = { error:(x.plain ? x : busy(x)).message }; } if (r?.need) { busyNow = false; sizes.clear(); me.paused = true; } unwatch(); tell({ id:g.id, done:true }); tell({ id:g.id, wait:'end', result:r }); return; } }, env.poll || 1500);
}
async function tsSearch(g, { q, sort, page }) {
  const k = known(g), o = { popular:'most-downloaded', liked:'top-rated', updated:'last-updated', new:'newest' }[sort] || 'most-downloaded', r = await json(`${TS}/cyberstorm/listing/${k.c}/?ordering=${o}&page=${page}${q ? '&q=' + encodeURIComponent(q) : ''}`);
  return { total:r.count || 0, more:!!r.next, items:(r.results || []).filter(x => !x.is_nsfw && !x.is_deprecated && x.name && x.namespace).map(x => ({ src:'ts', id:`${x.namespace}/${x.name}`, name:x.name.replace(/_/g, ' '), author:x.namespace, text:x.description || '', icon:https(x.icon_url), downloads:x.download_count || 0, likes:x.rating_count || 0, updated:Date.parse(x.last_updated) || 0, page:`https://thunderstore.io/c/${k.c}/p/${x.namespace}/${x.name}/`, tags:(x.categories || []).map(c => c.name).slice(0, 4) })) };
}
const KINDS = { mod:'mods', resourcepack:'resourcepacks', shader:'shaderpacks' };
async function mrSearch({ q, sort, page, kind, loader, version }) {
  const f = [[`project_type:${KINDS[kind] ? kind : 'mod'}`]]; if (/^[\w.]+$/.test(version || '')) f.push([`versions:${version}`]); if (/^[a-z]+$/.test(loader || '') && (kind || 'mod') === 'mod') f.push([`categories:${loader}`]);
  const o = { popular:'downloads', liked:'follows', updated:'updated', new:'newest' }[sort] || 'downloads', r = await json(`${MR}/search?limit=20&offset=${(page - 1) * 20}&index=${q && sort === 'popular' ? 'relevance' : o}&query=${encodeURIComponent(q)}&facets=${encodeURIComponent(JSON.stringify(f))}`);
  return { total:r.total_hits || 0, more:page * 20 < (r.total_hits || 0), items:(r.hits || []).map(x => ({ src:'mr', id:x.project_id, name:x.title, author:x.author, text:x.description || '', icon:https(x.icon_url), downloads:x.downloads || 0, likes:x.follows || 0, updated:Date.parse(x.date_modified) || 0, page:`https://modrinth.com/${x.project_type || 'mod'}/${x.slug}`, tags:(x.display_categories || x.categories || []).slice(0, 4), kind:x.project_type })) };
}
// GameBanana's list has no descriptions, so each card asks for its own as it comes into view
const briefs = new Map(); async function brief({ mod }) { const id = Number(mod); if (!Number.isInteger(id)) return ''; if (briefs.has(id)) return briefs.get(id); const p = await json(`${GB}/Mod/${id}/ProfilePage`, true); if (!p) return ''; const t = about(p); if (briefs.size > 1500) briefs.clear(); briefs.set(id, t); return t; }
const about = p => text(p._sDescription, 220) || text(p._sText, 220).replace(/\s*\n+\s*/g, ' ');
async function search(p) { const g = await game(p.id), o = { ...p, q:String(p.q || '').trim().slice(0, 80), page:Math.max(1, p.page | 0) }; return p.src === 'mr' ? mrSearch(o) : p.src === 'nx' ? nxSearch(g, o) : p.src === 'ts' && known(g) ? tsSearch(g, o) : gbSearch(g, o); }
async function detail({ id, src, mod, loader, version, name }) {
  const g = await game(id);
  if (src === 'gb') { const p = await json(`${GB}/Mod/${Number(mod)}/ProfilePage`), d = p._aFiles ? p : { ...p, ...(await json(`${GB}/Mod/${Number(mod)}/DownloadPage`, true) || {}) }; return { ...gbCard(p), text:about(p), body:text(p._sText), downloads:p._nDownloadCount || 0, pics:(p._aPreviewMedia?._aImages || []).slice(0, 8).map(i => https(`${i._sBaseUrl}/${i._sFile530 || i._sFile}`)).filter(Boolean), files:(d._aFiles || []).map(f => ({ id:String(f._idRow), name:f._sFile, size:f._nFilesize || 0, note:text(f._sDescription, 120), bad:!!f._sAvResult && f._sAvResult !== 'clean' })) }; }
  if (src === 'ts') { const [ns, n] = mod.split('/'), p = await tsPack(ns, n), r = await json(`${TS}/experimental/package/${ns}/${n}/${p.latest.version_number}/readme/`, true); return { src, id:mod, name:n.replace(/_/g, ' '), author:ns, text:p.latest.description || '', body:text(r?.markdown), icon:https(p.latest.icon), downloads:p.latest.downloads || 0, version:p.latest.version_number, updated:Date.parse(p.date_updated) || 0, needs:(p.latest.dependencies || []).map(d => dep(d)?.name.replace(/_/g, ' ')).filter(Boolean), page:`https://thunderstore.io/c/${known(g)?.c}/p/${ns}/${n}/` }; }
  if (src === 'nx') { const { dom, x } = await nxOne(mod, String(name || '')); if (!x) return { src, id:mod, body:'Open its page on Nexus Mods to read more.', page:`https://www.nexusmods.com/${dom || mod.split('/')[0]}/mods/${mod.split('/')[1]}` }; return { ...nxCard(x, dom), body:text(String(x.description || '').replace(/\[(img|youtube)[^\]]*\][\s\S]*?\[\/\1\]/gi, '').replace(/\[\*\]/g, '\n• ').replace(/\[\/?[a-z]+(=[^\]]*)?\]/gi, '')), pics:[https(x.pictureUrl)].filter(Boolean) }; }
  const p = await json(`${MR}/project/${encodeURIComponent(mod)}`), v = await mrPick(mod, p.project_type, loader, version); return { src, id:mod, kind:p.project_type, name:p.title, text:p.description, body:text(p.body), icon:https(p.icon_url), downloads:p.downloads, likes:p.followers, updated:Date.parse(p.updated) || 0, version:v?.version_number || '', fits:!!v, pics:(p.gallery || []).slice(0, 8).map(x => https(x.url)).filter(Boolean), versions:(p.game_versions || []).slice(-1), loaders:p.loaders, page:`https://modrinth.com/${p.project_type}/${p.slug}` };
}
// ---- downloading ----
const HOSTS = /(^|\.)(thunderstore\.io|gamebanana\.com|modrinth\.com)$/;
async function download(url, file, want = {}, tell = () => {}) {
  const u = new URL(url); if (u.protocol !== 'https:' || !HOSTS.test(u.hostname)) throw say('That download link is not from the mod site, so it was skipped.');
  let r; try { r = await (env.fetch || fetch)(url, { headers:UA, signal:AbortSignal.timeout(30 * 60000) }); } catch { throw say('The download stopped. Check your internet and try again.'); }
  if (!r.ok || !r.body || (r.url && !r.url.startsWith('https:'))) throw say(`The download failed (${r.status}).`);
  const total = Number(r.headers.get('content-length')) || want.size || 0, algo = want.sha512 ? 'sha512' : want.sha1 ? 'sha1' : want.md5 ? 'md5' : null, h = algo && crypto.createHash(algo); let got = 0, last = 0; if (total > 6e9) throw say('This mod is over 6 GB. Download it from its page instead.');
  try { await pipeline(Readable.fromWeb(r.body), new Transform({ transform(c, e, next) { got += c.length; h?.update(c); if (got > 6e9) return next(new Error('too big')); const now = Date.now(); if (now - last > 150) { last = now; tell(got, total); } next(null, c); } }), fs.createWriteStream(file)); } catch { fs.rmSync(file, { force:true }); throw say('The download stopped part way. Try again.'); }
  if (h && h.digest('hex') !== String(want[algo]).toLowerCase()) { fs.rmSync(file, { force:true }); throw say('The download arrived damaged. Try again.'); }
}
const unpack = (file, dir) => env.unpack ? env.unpack(file, dir) : new Promise((ok, no) => execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', file, '-C', dir], { windowsHide:true, maxBuffer:4e6, timeout:15 * 60000 }, e => e ? no(e) : ok()));
function walk(dir) { const out = []; const go = (d, rel) => { for (const e of fs.readdirSync(d, { withFileTypes:true })) { const r = rel ? rel + '/' + e.name : e.name; if (e.isSymbolicLink()) throw say('This mod contains links to other folders, so it was not installed.'); if (e.isDirectory()) go(path.join(d, e.name), r); else if (e.isFile()) out.push(r); if (out.length > 60000) throw say('This mod has too many files.'); } }; go(dir, ''); return out; }
const safe = n => String(n).replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/[. ]+$/, '').trim().slice(0, 70) || 'Mod';
// decides where each file of an unpacked mod belongs: returns [[from, to], ...] relative to a base folder
function plan(files, { loader, name, where, dir, src }) {
  const low = files.map(f => f.toLowerCase()), root = re => { const i = low.findIndex(f => re.test(f)); return i < 0 ? null : files[i].split('/').slice(0, -1); };
  if (auto(loader)) {
    const bep = loader === 'bepinex', at = bep ? root(/(^|\/)winhttp\.dll$/) : root(/(^|\/)(version|winmm|winhttp|dinput8)\.dll$/), core = low.some(f => bep ? /(^|\/)bepinex\/core\//.test(f) : /(^|\/)melonloader\//.test(f));
    if (at && core) { const pre = at.length ? at.join('/') + '/' : ''; return { base:dir, loader:true, map:files.filter(f => f.startsWith(pre)).map(f => [f, f.slice(pre.length)]) }; }
    const routes = bep ? ['plugins','patchers','monomod','core','config'] : ['mods','plugins','userlibs','userdata','melonloader'], real = bep ? r => 'BepInEx/' + r : r => ({ mods:'Mods', plugins:'Plugins', userlibs:'UserLibs', userdata:'UserData', melonloader:'MelonLoader' })[r], open = r => r === 'config' || r === 'userdata' || r === 'melonloader' || r === 'userlibs' || loader === 'melonloader';
    if (src === 'ts' || low.some(f => /\.dll$/.test(f)) || low.some(f => bep && /(^|\/)bepinex\//.test(f))) return { base:dir, map:files.map(f => { const p = f.split('/'), i = p.slice(0, -1).findIndex(s => routes.includes(s.toLowerCase())); if (i >= 0) { const r = p[i].toLowerCase(), rest = p.slice(i + 1).join('/'); return [f, open(r) ? `${real(r)}/${rest}` : `${real(r)}/${name}/${rest}`]; } if (!bep && !/\.dll$/i.test(f)) return [f, `UserData/${name}/${p.slice(-1)[0]}`]; const rest = p[0].toLowerCase() === 'bepinex' ? p.slice(1).join('/') : f; return [f, bep ? `BepInEx/plugins/${name}/${rest}` : open('mods') ? `Mods/${p.slice(-1)[0]}` : `Mods/${name}/${rest}`]; }) };
  }
  if (!where) return null; const last = path.basename(where.abs).toLowerCase(), tops = new Set(files.map(f => f.split('/')[0]));
  let strip = files.every(f => f.toLowerCase().includes('/' + last + '/') || f.toLowerCase().startsWith(last + '/')) ? files[0].split('/').findIndex(s => s.toLowerCase() === last) + 1 : 0;
  const cut = f => f.split('/').slice(strip).join('/'), loose = !strip && (tops.size > 1 || files.some(f => !f.includes('/')));
  if (where.how === 'loose') { if (!strip && tops.size === 1 && !loose) strip = 1; return { base:where.abs, map:files.map(f => [f, cut(f)]).filter(x => x[1]) }; }
  return { base:where.abs, map:files.map(f => [f, loose ? `${name}/${f}` : cut(f)]).filter(x => x[1]) };
}
const RISKY = /\.(exe|bat|cmd|msi|ps1|vbs|scr|com|lnk|js|jar)$/i;
async function put(g, meta, file) {   // unpack, plan, and lay the files in
  const l = loaderOf(g), where = place(g), stage = fs.mkdtempSync(path.join(env.data, 'mods', 'tmp-')), sorted = path.join(stage, 'sorted'), raw = path.join(stage, 'raw'); fs.mkdirSync(raw); fs.mkdirSync(sorted);
  try {
    let p, said = ''; const ext = path.extname(meta.file || '').toLowerCase(), closed = !['.zip','.7z','.rar','.gz','.tar'].includes(ext);
    if (g.id === 'minecraft') { const base = path.join(mc(), KINDS[meta.kind] || 'mods'); fs.copyFileSync(file, path.join(raw, safe(meta.file))); p = { base, map:[[safe(meta.file), safe(meta.file)]] }; }
    else if (closed || (where?.how === 'keep' && !auto(l))) { if (RISKY.test(meta.file)) throw say('This download is a program, not a mod file. Open its page if you want to run it yourself.'); if (!where && !auto(l)) return { need:'folder' }; const n = safe(meta.file); fs.copyFileSync(file, path.join(raw, n)); p = auto(l) ? plan([n], { loader:l, name:safe(meta.name), where, dir:g.dir, src:meta.src }) : { base:where.abs, map:[[n, n]] }; if (!p) return { need:'folder' }; }
    else { try { await unpack(file, raw); } catch { throw say(ext === '.zip' ? 'The download could not be unpacked. It may be damaged.' : `Windows on this PC can't unpack ${ext.slice(1)} files. Unpack it yourself, then use "Install from a file" with a zip.`); } const files = walk(raw); if (!files.length) throw say('The download was empty.'); if (!meta.text) { const mf = files.filter(f => /(^|\/)(manifest|mod|info|modinfo)\.json$/i.test(f)).sort((x, y) => x.length - y.length)[0]; if (mf) try { const j = JSON.parse(fs.readFileSync(path.join(raw, mf), 'utf8').replace(/^\uFEFF/, '')); said = String(j.description || j.Description || ''); } catch {} } p = plan(files, { loader:l, name:safe(meta.src === 'ts' ? meta.key.slice(3).replace('/', '-') : meta.name), where, dir:g.dir, src:meta.src }); if (!p) return { need:'folder' }; }
    const seen = new Set(), rels = []; for (const [a, b] of p.map) { const k = b.toLowerCase(); if (!b || seen.has(k)) continue; seen.add(k); move(inside(raw, a), inside(sorted, b)); rels.push(b); }
    const book = read(g), old = book.find(x => x.key === meta.key); if (old) { await remove({ id:g.id, key:meta.key }); }
    const m = { key:meta.key, src:meta.src, name:meta.name, author:meta.author || '', version:meta.version || '', text:text(meta.text || said, 220), stamp:meta.stamp || '', icon:meta.icon || null, page:meta.page || null, kind:meta.kind, dep:old ? old.dep && meta.dep : !!meta.dep, base:p.base, files:rels, on:true, at:Date.now(), loader:!!p.loader };
    fs.mkdirSync(p.base, { recursive:true }); lay(g, m, sorted); if (old && !old.on) { lift(g, m); m.on = false; } write(g, [...read(g), m]); return { ok:true, risky:rels.filter(r => RISKY.test(r) && !(g.id === 'minecraft' && /\.jar$/i.test(r))).length, loader:!!p.loader };
  } finally { fs.rmSync(stage, { recursive:true, force:true }); }
}
const dep = s => { const m = /^(.+)-([^-]+)-(\d+\.\d+\.\d+)$/.exec(s || ''); return m && /^[\w-]+$/.test(m[1]) && /^\w+$/.test(m[2]) ? { ns:m[1], name:m[2], version:m[3] } : null; };
const tsPack = async (ns, n, soft) => { if (!/^[\w-]+$/.test(ns || '') || !/^\w+$/.test(n || '')) throw say('That mod has an unusual name.'); const p = await json(`${TS}/experimental/package/${ns}/${n}/`, soft); if (!p?.latest?.version_number) { if (soft) return null; throw say('That mod is no longer available.'); } return p; };
async function mrPick(id, kind, loader, version) { const q = new URLSearchParams(); if (loader && kind === 'mod') q.set('loaders', JSON.stringify([loader])); if (version) q.set('game_versions', JSON.stringify([version])); const l = await json(`${MR}/project/${encodeURIComponent(id)}/version?${q}`, true); return (l || []).find(v => v.version_type === 'release') || l?.[0] || null; }
let working = Promise.resolve();   // one install at a time
const install = (p, tell) => { const job = working.then(() => doInstall(p, tell)); working = job.catch(() => {}); return job; };
async function doInstall({ id, src, mod, file, loader, version, card }, tell = () => {}) {
  const g = await game(id); if (!g.dir) throw say(`Install ${g.name} first, then add mods to it.`); if (!isDir(g.dir)) throw say(`Couldn't find ${g.name}'s folder on this PC.`); fs.mkdirSync(path.join(env.data, 'mods'), { recursive:true });
  if (src === 'nx') { const m = /^([a-z0-9]+)\/(\d+)$/i.exec(mod); if (!m) throw say('That mod has an unusual address.'); const c = card || {}, old = read(g).find(x => x.key === 'nx:' + mod) || {}, page = `https://www.nexusmods.com/${m[1]}/mods/${m[2]}`; nxWait(g, { key:'nx:' + mod, src, name:String(c.name || old.name || 'Mod ' + m[2]).slice(0, 120), author:String(c.author || old.author || '').slice(0, 80), version:String(c.version || '').slice(0, 30), text:String(c.text || old.text || '').slice(0, 300), stamp:String(c.version || '').slice(0, 30), icon:https(c.icon) || old.icon || null, page }, m[2], tell); env.open(page + '?tab=files'); return { wait:true }; }
  const tmp = path.join(env.data, 'mods', 'dl-' + crypto.randomBytes(5).toString('hex')), have = new Map(read(g).map(m => [m.key, m])), l = loaderOf(g); let risky = 0, added = 0, note = '';
  const one = async (meta, url, want) => { try { tell({ id, mod, name:meta.name, step:'Downloading', part:0 }); await download(url, tmp, want, (a, b) => tell({ id, mod, name:meta.name, step:'Downloading', part:b ? a / b : 0, got:a })); tell({ id, mod, name:meta.name, step:'Installing', part:1 }); const r = await put(g, meta, tmp); if (r.need) return r; risky += r.risky; added++; return r; } finally { fs.rmSync(tmp, { force:true }); } };
  try {
    if (src === 'gb') {
      const p = await json(`${GB}/Mod/${Number(mod)}/ProfilePage`), d = await json(`${GB}/Mod/${Number(mod)}/DownloadPage`, true), files = d?._aFiles || p._aFiles || [], f = files.find(x => String(x._idRow) === file) || files[0]; if (!f) throw say('This mod has no file to download here. Open its page instead.'); if (f._sAvResult && f._sAvResult !== 'clean') throw say("GameBanana's virus scan did not pass this file, so it was not downloaded.");
      const r = await one({ key:'gb:' + p._idRow, src, name:p._sName, author:p._aSubmitter?._sName, version:p._sVersion || '', text:about(p), stamp:String(f._idRow), icon:gbPic(p), page:https(p._sProfileUrl), file:String(f._sFile) }, String(f._sDownloadUrl), { md5:/^[a-f0-9]{32}$/i.test(f._sMd5Checksum || '') ? f._sMd5Checksum : null, size:f._nFilesize }); if (r.need) return r;
    } else if (src === 'ts') {
      if (!auto(l)) return { need:'loader' }; const [ns, n] = mod.split('/'), queue = [{ ns, name:n }], seen = new Set(), order = [];
      while (queue.length) { const q = queue.shift(), key = `ts:${q.ns}/${q.name}`; if (seen.has(key.toLowerCase())) continue; seen.add(key.toLowerCase()); if (order.length && have.has(key)) continue; if (seen.size > 250) throw say('This mod pack is too big to install here.'); tell({ id, mod, name:q.name.replace(/_/g, ' '), step:'Checking what it needs', part:0 }); const p = await tsPack(q.ns, q.name, order.length > 0); if (!p) { note = 'Some of the mods it needs are no longer available.'; continue; } order.push({ key, p, ns:q.ns, name:q.name, dep:order.length > 0 }); for (const x of p.latest.dependencies || []) { const y = dep(x); if (y) queue.push(y); } }
      for (const o of order.reverse()) { const v = o.p.latest; await one({ key:o.key, src, name:o.name.replace(/_/g, ' '), author:o.ns, version:v.version_number, text:v.description, stamp:v.version_number, icon:https(v.icon), page:known(g) ? `https://thunderstore.io/c/${known(g).c}/p/${o.ns}/${o.name}/` : null, file:'mod.zip', dep:o.dep }, `https://thunderstore.io/package/download/${o.ns}/${o.name}/${v.version_number}/`, {}); }
    } else {
      const queue = [{ id:mod }], seen = new Set(); let first = true;
      while (queue.length) { const q = queue.shift(); if (seen.has(q.id) || (!first && have.has('mr:' + q.id))) continue; seen.add(q.id); if (seen.size > 80) break; const p = await json(`${MR}/project/${encodeURIComponent(q.id)}`, !first), v = p && await mrPick(q.id, p.project_type, loader, version), f = v?.files?.find(x => x.primary) || v?.files?.[0]; if (!f) { if (first) throw say(`${p?.title || 'This mod'} has no version for ${[loader, version].filter(Boolean).join(' ') || 'your setup'}.`); note = 'Some of the mods it needs have no version for your setup.'; continue; }
        await one({ key:'mr:' + p.id, src, name:p.title, author:'', version:v.version_number, text:p.description, stamp:v.id, icon:https(p.icon_url), page:`https://modrinth.com/${p.project_type}/${p.slug}`, file:f.filename, kind:p.project_type, dep:!first }, f.url, { sha512:f.hashes?.sha512, sha1:f.hashes?.sha1, size:f.size }); first = false; for (const d of v.dependencies || []) if (d.dependency_type === 'required' && d.project_id) queue.push({ id:d.project_id }); }
    }
  } catch (e) { throw e.plain ? e : busy(e); } finally { tell({ id, mod, done:true }); }
  return { ok:true, added, risky, note };
}
async function installFile({ id }, tell) { const g = await game(id); if (!g.dir) throw say(`Install ${g.name} first, then add mods to it.`); const f = await env.pickFile(); if (!f) return { cancel:true }; fs.mkdirSync(path.join(env.data, 'mods'), { recursive:true }); const name = path.basename(f).replace(/\.[^.]+$/, ''); try { return await put(g, { key:'file:' + name.toLowerCase(), src:'file', name, file:path.basename(f), kind:'mod' }, f); } catch (e) { throw e.plain ? e : busy(e); } }
async function updates({ id, loader, version }) { const g = await game(id), out = []; for (const m of read(g)) { let s = null; if (m.src === 'ts') s = (await tsPack(...m.key.slice(3).split('/'), true))?.latest.version_number; else if (m.src === 'mr') s = (await mrPick(m.key.slice(3), m.kind, loader, version))?.id; else if (m.src === 'nx') s = m.stamp && (await nxOne(m.key.slice(3), m.name)).x?.version; else if (m.src === 'gb') s = String((await json(`${GB}/Mod/${m.key.slice(3)}/DownloadPage`, true))?._aFiles?.[0]?._idRow || ''); if (s && s !== m.stamp) out.push(m.key); } return out; }
async function setFolder({ id }) { const g = await game(id), f = await env.pickFolder(g.dir || undefined); if (!f) return false; if (path.parse(f).root === f || (process.env.SystemRoot && f.toLowerCase().startsWith(process.env.SystemRoot.toLowerCase()))) throw say('Pick a folder inside the game, not a whole drive or Windows itself.'); saved(g).folder = f; env.save(); return true; }
async function addGame({ name }) { const f = await env.pickFolder(); if (!f) return false; const o = env.state().modGames ||= [], id = 'own:' + Date.now().toString(36); o.push({ id, name:String(name || path.basename(f)).slice(0, 60), dir:f }); env.save(); return id; }
async function dropGame({ id }) { const s = env.state(); s.modGames = (s.modGames || []).filter(g => g.id !== id); env.save(); return true; }
async function link({ id, text:t }) { const g = await game(id), m = /(?:gamebanana\.com\/games\/|^\s*)(\d{1,7})/.exec(String(t || '')); if (!m) throw say('Paste the address of the game\'s GameBanana page, like gamebanana.com/games/6460.'); saved(g).gb = Number(m[1]); env.save(); return true; }
async function folderOf({ id }) { const g = await game(id), p = g.id === 'minecraft' ? path.join(mc(), 'mods') : place(g)?.abs || (auto(loaderOf(g)) ? path.join(g.dir, 'BepInEx', 'plugins') : g.dir); return isDir(p || '') ? p : g.dir; }
const list2 = async () => (await games()).map(g => ({ id:g.id, name:g.name, source:g.source, installed:!!g.dir, easy:g.id === 'minecraft' || (!!known(g) && auto(known(g).l)), count:read(g).length }));
// ---- the Downloads folder: a mod downloaded in the browser is recognised by where it came from and put into its game ----
// Windows notes the website on every browser download. Files from anywhere that is not a mod site are never looked at.
const MODSITE = /(^|\.)(nexusmods\.com|nexus-cdn\.com|gamebanana\.com|thunderstore\.io|modrinth\.com|curseforge\.com|forgecdn\.net|moddb\.com|dbolical\.com)$/i, ARCH = /\.(zip|7z|rar|pak|jar|dll|esp|esm|esl)$/i;
const cameFrom = f => { if (env.origin) return env.origin(f); try { const t = fs.readFileSync(f + ':Zone.Identifier', 'utf8'); return [/^HostUrl=(.+)$/m.exec(t)?.[1], /^ReferrerUrl=(.+)$/m.exec(t)?.[1]].filter(Boolean).map(s => s.trim()); } catch { return []; } }, hostOf = u => { try { return new URL(u).hostname; } catch { return ''; } };
const niceName = n => n.replace(/ \(\d+\)(?=\.\w+$)/, '').replace(/\.\w+$/, '').replace(/-\d+(-[\w.]+)*-\d{9,}$/, '').replace(/[_+]/g, ' ').replace(/\s*[- ]v?\d+(\.\d+)+\s*$/i, '').trim().slice(0, 80) || n;
async function guess(f, urls) {   // which game, and what we can find out about the mod
  const file = path.basename(f), all = urls.join(' '), gs = (await games()).filter(g => g.dir), out = { name:niceName(file), src:'file', key:'file:' + niceName(file).toLowerCase(), game:null }; let m;
  if (/nexus/i.test(all)) { out.site = 'Nexus Mods'; const page = /nexusmods\.com\/([a-z0-9]+)\/mods\/(\d+)/i.exec(all), cdn = /nexus-cdn\.com\/(?:[a-z]+\/)?(\d+)\/(\d+)\//i.exec(all), num = page?.[2] || cdn?.[2] || /-(\d+)(?:-[\w.]+)*-\d{9,}\.\w+$/.exec(file)?.[1]; let dom = page?.[1]?.toLowerCase();
    for (const g of gs) { if (out.game || (!dom && !cdn)) break; const s = saved(g); if (dom ? s.nx === dom || plain(g.name) === plain(dom) : s.nxid === +cdn[1]) { out.game = g; dom ||= s.nx; } } if (!out.game && (dom || cdn)) for (const g of gs.slice(0, 40)) { const d = await nxGame(g).catch(() => null); if (d && (dom ? d === dom : saved(g).nxid === +cdn[1])) { out.game = g; dom = d; break; } }
    if (dom && num) { out.src = 'nx'; out.key = `nx:${dom}/${num}`; const r = await nxOne(`${dom}/${num}`, out.name).catch(() => null); if (r?.x) Object.assign(out, { name:r.x.name, author:r.x.author, text:text(r.x.summary, 220), icon:https(r.x.thumbnailUrl) || https(r.x.pictureUrl), version:r.x.version, page:`https://www.nexusmods.com/${dom}/mods/${num}` }); } }
  else if (/thunderstore/i.test(all)) { out.site = 'Thunderstore'; const c = /thunderstore\.io\/c\/([\w-]+)/i.exec(all)?.[1], hits = gs.filter(g => { const k = known(g); return k && (!c || k.c === c); }); if (c && hits.length) out.game = hits[0]; m = /^([\w]+)-([\w]+)-(\d+\.\d+\.\d+)/.exec(file); if (m) Object.assign(out, { src:'ts', key:`ts:${m[1]}/${m[2]}`, name:m[2].replace(/_/g, ' '), author:m[1], version:m[3] }); }
  else if (/modrinth/i.test(all)) { out.site = 'Modrinth'; out.game = gs.find(g => g.id === 'minecraft') || null; const id = /\/data\/(\w+)\//.exec(all)?.[1], p = id && await json(`${MR}/project/${id}`, true); out.kind = /\.jar$/i.test(file) ? 'mod' : 'resourcepack'; if (p) Object.assign(out, { src:'mr', key:'mr:' + id, name:String(p.title || out.name).slice(0, 80), icon:https(p.icon_url), text:text(p.description, 220), kind:KINDS[p.project_type] ? p.project_type : out.kind }); }
  else if (/gamebanana/i.test(all)) { out.site = 'GameBanana'; const id = /gamebanana\.com\/mods\/(?:download\/)?(\d+)/i.exec(all)?.[1], p = id && await json(`${GB}/Mod/${id}/ProfilePage`, true); if (p?._sName) { Object.assign(out, { src:'gb', key:'gb:' + id, name:p._sName, author:p._aSubmitter?._sName || '', icon:gbPic(p), page:https(p._sProfileUrl) }); out.game = gs.find(g => plain(g.name) === plain(p._aGame?._sName)) || null; } }
  else out.site = /curse|forgecdn/i.test(all) ? 'CurseForge' : 'ModDB'; return out;
}
const found = () => (env.state().modFound ||= []), metaOf = x => ({ key:x.key, src:x.src, name:x.name, author:x.author, version:x.version, text:x.text, icon:x.icon, page:x.page, kind:x.kind || 'mod', file:path.basename(x.file).replace(/ \(\d+\)(?=\.\w+$)/, '') });
async function place1(g, x) { fs.mkdirSync(path.join(env.data, 'mods'), { recursive:true }); const job = working.then(() => put(g, metaOf(x), x.file)); working = job.catch(() => {}); try { return await job; } catch (e) { return { error:(e.plain ? e : busy(e)).message }; } }
let eye = null, eyeAt = 0; const met = new Set(), pend = new Map();
function track() {   // Windows tells us when something lands, so nothing runs in between
  eye?.close(); eye = null; if (env.state().modTrack === false) return; eyeAt = Date.now() - 2000; try { eye = fs.watch(env.downloads(), (ev, name) => { if (name && ARCH.test(name) && !pend.has(name)) pend.set(name, setTimeout(() => settle(name, 0, -1), 700)); }); eye.on('error', () => { eye = null; }); } catch (e) { console.error('downloads', e.message); }
}
async function settle(name, turn, size) {   // wait until the file has stopped growing
  const f = path.join(env.downloads(), name); let st; try { st = fs.statSync(f); } catch { pend.delete(name); return; } if (!st.isFile() || Math.max(st.mtimeMs, st.ctimeMs, st.birthtimeMs) < eyeAt) { pend.delete(name); return; }
  if ((st.size !== size || !st.size) && turn < 2400) { pend.set(name, setTimeout(() => settle(name, turn + 1, st.size), 700)); return; } pend.delete(name); const id = f + st.size + st.mtimeMs; if (met.has(id)) return; const urls = cameFrom(f); if (!urls.some(u => MODSITE.test(hostOf(u)))) return; if (watching && new RegExp(`(^|[^0-9])${watching.num}([^0-9]|$)`).test(name)) return; met.add(id);
  try { const x = { ...await guess(f, urls), file:f, at:Date.now(), id:crypto.randomBytes(6).toString('hex') }, g = x.game; x.game = g?.id || null; x.gameName = g?.name || ''; if (g && env.state().modsOk) { const r = await place1(g, x); if (r?.ok) { env.tell?.({ caught:{ name:x.name, game:g.name, id:g.id, risky:r.risky } }); return; } x.why = r?.error || (r?.need === 'folder' ? 'Choose where this game keeps its mods first.' : r?.need ? 'This game needs a mod loader first.' : ''); }
    env.state().modFound = [x, ...found().filter(y => y.file !== f)].slice(0, 20); env.save(); env.tell?.({ found:{ name:x.name, game:x.gameName, why:x.why } }); } catch (e) { console.error('downloads', e); }
}
const tracker = { found:() => ({ on:env.state().modTrack !== false, folder:env.downloads(), list:found().filter(x => exists(x.file)).map(({ file, ...x }) => ({ ...x, fileName:path.basename(file) })) }), trackSet:({ on }) => { env.state().modTrack = !!on; env.save(); track(); return true; }, agree:() => { env.state().modsOk = true; env.save(); return true; },
  foundUse:async ({ item, id }) => { const x = found().find(y => y.id === item); if (!x || !exists(x.file)) throw say('That file is not in your Downloads folder any more.'); const g = await game(id); if (!g.dir) throw say(`Install ${g.name} first, then add mods to it.`); const r = await place1(g, x); if (r?.ok) { env.state().modFound = found().filter(y => y !== x); env.save(); } return r; }, foundDrop:({ item }) => { env.state().modFound = found().filter(y => y.id !== item); env.save(); return true; } };
module.exports = { track, guess, init, plan, known, text, ACTIONS:{ games:list2, info, search, detail, install, installFile, toggle, remove, all, unwatch, brief, updates, ...tracker, setFolder, addGame, dropGame, link, folderOf } };
