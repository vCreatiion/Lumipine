// Looks things up on the RuneScape wikis (wiki text is CC BY-NC-SA, shown with a link back) and their live price feeds.
const SITES = { os:'https://oldschool.runescape.wiki', rs:'https://runescape.wiki' }, UA = { 'User-Agent':'Lumipine/1.6 (RuneScape Wiki desktop widget)' }; let env = {}; const cache = new Map(), init = e => { env = e; cache.clear(); };
const say = m => Object.assign(new Error(m), { plain:true }), site = g => SITES[g] || SITES.os;
async function get(url, soft, keep = 18e5) {
  const hit = cache.get(url); if (hit && Date.now() - hit.at < keep) return hit.v; let r, v; try { r = await (env.fetch || fetch)(url, { headers:UA, signal:AbortSignal.timeout(15000) }); } catch { if (soft) return null; throw say("Couldn't reach the wiki. Check your internet and try again."); }
  if (!r.ok) { if (soft) return null; throw say(`The wiki answered with an error (${r.status}). Try again in a moment.`); } try { v = await r.json(); } catch { if (soft) return null; throw say('The wiki sent something unexpected.'); } if (cache.size > 120) cache.clear(); cache.set(url, { at:Date.now(), v }); return v;
}
const api = (g, o) => `${site(g)}/api.php?${new URLSearchParams({ format:'json', formatversion:'2', ...o })}`;
const bare = s => String(s || '').replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
async function search({ game, q, deep }) {
  q = String(q || '').trim().slice(0, 120); if (!q) return []; const first = await get(api(game, { action:'opensearch', search:q, limit:'10', redirects:'resolve' })), out = (Array.isArray(first?.[1]) ? first[1] : []).map(t => ({ title:String(t), text:'' }));
  if (deep || out.length < 4) { const r = await get(api(game, { action:'query', list:'search', srsearch:q, srlimit:'20', srprop:'snippet' }), true); for (const x of r?.query?.search || []) { const o = out.find(y => y.title === x.title); if (o) o.text = bare(x.snippet); else out.push({ title:x.title, text:bare(x.snippet) }); } }
  if (out.length) { const r = await get(api(game, { action:'query', prop:'pageimages', piprop:'thumbnail', pithumbsize:'80', pilimit:'50', titles:out.slice(0, 30).map(x => x.title).join('|') }), true); for (const p of r?.query?.pages || []) { const o = out.find(x => x.title === p.title); if (o && /^https:/.test(p.thumbnail?.source || '')) o.pic = p.thumbnail.source; } } return out;
}
async function page({ game, title }) {
  const r = await get(api(game, { action:'parse', page:String(title || '').slice(0, 250), prop:'text|sections|displaytitle', redirects:'1', disabletoc:'1', disableeditsection:'1' })); if (r?.error || !r?.parse) throw say(r?.error?.code === 'missingtitle' ? "There's no page with that name." : "Couldn't open that page.");
  const t = r.parse.title; return { title:t, html:String(r.parse.text || ''), site:site(game), url:`${site(game)}/w/${encodeURIComponent(t.replace(/ /g, '_')).replace(/%2F/g, '/').replace(/%3A/g, ':')}` };
}
async function price({ game, title }) {
  if (game === 'rs') { const r = await get(`https://api.weirdgloop.org/exchange/history/rs/latest?name=${encodeURIComponent(title)}`, true, 3e5), x = r?.[title]; return x?.price ? { price:x.price, volume:x.volume || 0, at:Date.parse(x.timestamp) || Number(x.timestamp) || 0 } : null; }
  const map = await get('https://prices.runescape.wiki/api/v1/osrs/mapping', true, 864e5), item = Array.isArray(map) && map.find(x => x.name?.toLowerCase() === String(title).toLowerCase()); if (!item) return null; const r = await get(`https://prices.runescape.wiki/api/v1/osrs/latest?id=${item.id}`, true, 6e4), p = r?.data?.[item.id]; return p && (p.high || p.low) ? { high:p.high, low:p.low, limit:item.limit || 0, alch:item.highalch || 0, at:Math.max(p.highTime || 0, p.lowTime || 0) * 1000 } : null;
}
async function random({ game }) { const r = await get(api(game, { action:'query', list:'random', rnnamespace:'0', rnlimit:'1', x:String(Date.now()) }).replace(/&x=\d+/, ''), false, 0); const t = r?.query?.random?.[0]?.title; if (!t) throw say('Try again in a moment.'); return t; }
module.exports = { init, ACTIONS:{ search, page, price, random } };
