// Finds emulators on this PC and the game files they can run. Read-only.
const fs = require('fs'), path = require('path');
const ls = d => { try { return fs.readdirSync(d, { withFileTypes:true }); } catch { return []; } };
const read = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const isDir = d => { try { return fs.statSync(d).isDirectory(); } catch { return false; } };
const isFile = f => { try { return fs.statSync(f).isFile(); } catch { return false; } };

// system -> file types that are unmistakably its own
const SYSTEMS = { NES:['nes','fds'], SNES:['sfc','smc'], 'Nintendo 64':['n64','z64','v64'], GameCube:['gcm','rvz','gcz'], Wii:['wbfs','wad'], 'Wii U':['wud','wux','wua','rpx'],
  Switch:['nsp','xci'], 'Game Boy':['gb','gbc'], 'Game Boy Advance':['gba'], 'Nintendo DS':['nds'], 'Nintendo 3DS':['3ds','cci','cxi','3dsx'], Genesis:['md','gen','smd'],
  'Master System':['sms','gg'], PSP:['cso','pbp'], PlayStation:[], 'PlayStation 2':[], Dreamcast:['gdi','cdi'], Xbox:['xiso'], 'Xbox 360':['xex'], 'PS Vita':['vpk'] };
const DISC = ['iso','bin','cue','chd','img','m3u'];   // shared by several consoles: the folder or emulator decides
const FOLDER_HINTS = [[/ps2|playstation ?2/i,'PlayStation 2'], [/psx|ps1|playstation/i,'PlayStation'], [/psp/i,'PSP'], [/gamecube|\bgc\b|ngc/i,'GameCube'], [/\bwii ?u\b/i,'Wii U'],
  [/wii/i,'Wii'], [/dreamcast|\bdc\b/i,'Dreamcast'], [/360/i,'Xbox 360'], [/xbox/i,'Xbox']];

const nin = ['NES','SNES','Game Boy','Game Boy Advance','Genesis','Master System','Nintendo 64','Nintendo DS','PlayStation','PSP','Dreamcast'];
// key, name, exe names, systems, arguments
const EMULATORS = [
  ['dolphin','Dolphin',/^dolphin\.exe$/i,['GameCube','Wii'], f => ['-b','-e',f]],
  ['pcsx2','PCSX2',/^pcsx2(-qt)?(x64)?(-avx2)?\.exe$/i,['PlayStation 2'], f => ['-batch','--',f]],
  ['duckstation','DuckStation',/^duckstation.*\.exe$/i,['PlayStation'], f => ['-batch','--',f]],
  ['ppsspp','PPSSPP',/^ppssppwindows(64)?\.exe$/i,['PSP'], f => [f]],
  ['cemu','Cemu',/^cemu\.exe$/i,['Wii U'], f => ['-g',f]],
  ['rpcs3','RPCS3',/^rpcs3\.exe$/i,['PlayStation 3'], f => ['--no-gui',f]],
  ['ryujinx','Ryujinx',/^ryujinx\.exe$/i,['Switch'], f => [f]],
  ['mgba','mGBA',/^mgba\.exe$/i,['Game Boy','Game Boy Advance'], f => [f]],
  ['vba','Visual Boy Advance',/^visualboyadvance.*\.exe$/i,['Game Boy','Game Boy Advance'], f => [f]],
  ['melonds','melonDS',/^melonds\.exe$/i,['Nintendo DS'], f => [f]],
  ['desmume','DeSmuME',/^desmume.*\.exe$/i,['Nintendo DS'], f => [f]],
  ['azahar','Azahar / Citra',/^(azahar|citra-qt)\.exe$/i,['Nintendo 3DS'], f => [f]],
  ['project64','Project64',/^project64\.exe$/i,['Nintendo 64'], f => [f]],
  ['snes9x','Snes9x',/^snes9x(-x64)?\.exe$/i,['SNES'], f => [f]],
  ['flycast','Flycast',/^flycast\.exe$/i,['Dreamcast'], f => [f]],
  ['xemu','xemu',/^xemu\.exe$/i,['Xbox'], f => ['-dvd_path',f]],
  ['xenia','Xenia',/^xenia(_canary)?\.exe$/i,['Xbox 360'], f => [f]],
  ['vita3k','Vita3K',/^vita3k\.exe$/i,['PS Vita'], f => [f]],
  ['retroarch','RetroArch',/^retroarch\.exe$/i,nin, null]
].map(([key, name, exe, systems, args]) => ({ key, name, exe, systems, args }));
const CORES = { NES:['mesen','nestopia','fceumm'], SNES:['snes9x','bsnes'], 'Game Boy':['gambatte','mgba','sameboy'], 'Game Boy Advance':['mgba','vba'], Genesis:['genesis_plus_gx','picodrive'],
  'Master System':['genesis_plus_gx','smsplus'], 'Nintendo 64':['mupen64plus','parallel_n64'], 'Nintendo DS':['melonds','desmume'], PlayStation:['swanstation','mednafen_psx','pcsx_rearmed'], PSP:['ppsspp'], Dreamcast:['flycast'] };

const identify = exe => EMULATORS.find(e => e.exe.test(path.basename(exe)));
function searchRoots(env) {
  const home = env.USERPROFILE || '', drives = env.DW_DRIVES?.split(';') || ['C:\\','D:\\','E:\\'];
  return [env.ProgramFiles, env['ProgramFiles(x86)'], env.APPDATA, env.LOCALAPPDATA, env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs'),
    ...['Desktop','Documents','Downloads'].map(d => home && path.join(home, d)),
    ...drives.flatMap(d => ['Emulators','Emulation','Games'].map(n => path.join(d, n))),
    env['ProgramFiles(x86)'] && path.join(env['ProgramFiles(x86)'], 'Steam', 'steamapps', 'common')].filter(Boolean);
}
// emulator folders sit at most two levels below the usual places
function findEmulators(env, extra = []) {
  const found = new Map();
  const add = exe => { const e = identify(exe); if (e && !found.has(e.key)) found.set(e.key, { ...e, path:exe }); };
  extra.filter(isFile).forEach(add);
  const look = (dir, depth) => ls(dir).forEach(f => {
    const full = path.join(dir, f.name);
    if (f.isDirectory()) { if (depth > 0 && (depth > 1 || /emu|retro|dolphin|pcsx|duck|ppsspp|cemu|rpcs|ryu|mgba|boy|melon|desmume|azahar|citra|project64|snes|flycast|xemu|xenia|vita/i.test(f.name))) look(full, depth - 1); }
    else add(full);
  });
  searchRoots(env).forEach(r => look(r, 2));
  return [...found.values()];
}
// game folders the emulators themselves are set up with
function configured(env, emulators) {
  const out = [], docs = path.join(env.USERPROFILE || '', 'Documents'), roam = env.APPDATA || '';
  const add = (dir, emu) => dir && isDir(dir) && out.push({ dir, emu });
  for (const e of emulators) {
    const home = path.dirname(e.path);
    const inis = { dolphin:[path.join(docs,'Dolphin Emulator','Config','Dolphin.ini'), path.join(roam,'Dolphin Emulator','Config','Dolphin.ini'), path.join(home,'User','Config','Dolphin.ini')],
      pcsx2:[path.join(docs,'PCSX2','inis','PCSX2.ini'), path.join(home,'inis','PCSX2.ini')], duckstation:[path.join(docs,'DuckStation','settings.ini'), path.join(env.LOCALAPPDATA || '','DuckStation','settings.ini'), path.join(home,'settings.ini')] }[e.key] || [];
    for (const ini of inis) for (const m of read(ini).matchAll(/^(?:ISOPath\d+|Paths|RecursivePaths)\s*=\s*(.+?)\s*$/gm)) add(m[1], e.key);
    for (const n of ['roms','Roms','ROMs','games','Games','isos','ISOs']) add(path.join(home, n), e.key);
  }
  const drives = env.DW_DRIVES?.split(';') || ['C:\\','D:\\','E:\\'];
  for (const base of [...drives, docs, path.join(env.USERPROFILE || '', 'Downloads')]) for (const n of ['ROMs','Roms','Emulation\\roms','Emulators\\roms']) add(path.join(base, ...n.split('\\')));
  return out;
}
function systemFor(file, emu) {
  const ext = path.extname(file).slice(1).toLowerCase();
  const own = Object.keys(SYSTEMS).find(s => SYSTEMS[s].includes(ext));
  if (own) return own;
  if (!DISC.includes(ext)) return null;
  const parts = path.dirname(file).split(/[\\/]/).reverse();
  for (const p of parts) for (const [re, s] of FOLDER_HINTS) if (re.test(p)) return s;
  const e = EMULATORS.find(x => x.key === emu);
  return e && e.key !== 'retroarch' ? e.systems[0] : null;
}
// box art comes from the open libretro thumbnail collection, which goes by the full file name
const ART = { NES:'Nintendo - Nintendo Entertainment System', SNES:'Nintendo - Super Nintendo Entertainment System', 'Nintendo 64':'Nintendo - Nintendo 64', GameCube:'Nintendo - GameCube', Wii:'Nintendo - Wii', 'Wii U':'Nintendo - Wii U', 'Game Boy':'Nintendo - Game Boy', 'Game Boy Advance':'Nintendo - Game Boy Advance', 'Nintendo DS':'Nintendo - Nintendo DS', 'Nintendo 3DS':'Nintendo - Nintendo 3DS', Genesis:'Sega - Mega Drive - Genesis', 'Master System':'Sega - Master System - Mark III', PSP:'Sony - PlayStation Portable', PlayStation:'Sony - PlayStation', 'PlayStation 2':'Sony - PlayStation 2', 'PlayStation 3':'Sony - PlayStation 3', Dreamcast:'Sega - Dreamcast', Xbox:'Microsoft - Xbox', 'Xbox 360':'Microsoft - Xbox 360', 'PS Vita':'Sony - PlayStation Vita' };
function boxArt(g) { const sys = /\.gbc$/i.test(g.path) ? 'Nintendo - Game Boy Color' : /\.gg$/i.test(g.path) ? 'Sega - Game Gear' : ART[g.system]; if (!sys) return []; const stem = path.basename(g.path, path.extname(g.path)).replace(/[&*/:`<>?\\|"]/g, '_'), names = [stem, ...(/\(/.test(stem) ? [] : [stem + ' (USA)', stem + ' (USA, Europe)', stem + ' (World)'])], u = (k, n) => `https://raw.githubusercontent.com/libretro-thumbnails/${sys.replace(/ /g, '_')}/master/${k}/${encodeURIComponent(n)}.png`; return [...names.map(n => u('Named_Boxarts', n)), u('Named_Titles', stem)]; }
const clean = name => name.replace(/\s*[([].*?[)\]]/g, '').replace(/_/g, ' ').trim() || name;
function coverFor(file) {
  const dir = path.dirname(file), stem = path.basename(file, path.extname(file));
  for (const d of [dir, path.join(dir, 'covers'), path.join(dir, 'images')]) for (const ext of ['.png','.jpg','.jpeg']) { const f = path.join(d, stem + ext); if (isFile(f)) return f; }
  return null;
}
function game(file, system, emu, name) {
  return { id:'emu:' + file.toLowerCase(), source:'emu', system, emu, path:file, name:name || clean(path.basename(file, path.extname(file))), cover:coverFor(file) };
}
function scan(env, settings = {}) {
  const emulators = findEmulators(env, settings.emulators || []);
  const folders = [...(settings.folders || []).map(dir => ({ dir })), ...configured(env, emulators)];
  const games = new Map();
  let seen = 0;
  const walk = (dir, emu, depth) => ls(dir).forEach(f => {
    if (seen++ > 20000 || games.size >= 1500) return;
    const full = path.join(dir, f.name);
    if (f.isDirectory()) { if (depth < 3 && !/^(bios|saves?|states|covers|images|cores|system)$/i.test(f.name)) walk(full, emu, depth + 1); return; }
    const system = systemFor(full, emu);
    if (system && !games.has(full.toLowerCase())) games.set(full.toLowerCase(), game(full, system, emu));
  });
  folders.forEach(f => walk(f.dir, f.emu, 0));
  // RetroArch playlists already know each game's name and core
  const ra = emulators.find(e => e.key === 'retroarch');
  if (ra) for (const f of ls(path.join(path.dirname(ra.path), 'playlists'))) {
    if (!f.name.endsWith('.lpl')) continue;
    let list; try { list = JSON.parse(read(path.join(path.dirname(ra.path), 'playlists', f.name))).items; } catch { continue; }
    for (const it of list || []) {
      const file = String(it.path || '').split('#')[0];
      if (!isFile(file)) continue;
      const g = game(file, systemFor(file) || f.name.slice(0, -4), 'retroarch', it.label);
      if (it.core_path && it.core_path !== 'DETECT') g.core = it.core_path;
      const art = path.join(path.dirname(ra.path), 'thumbnails', f.name.slice(0, -4), 'Named_Boxarts', String(it.label).replace(/[&*/:`<>?\\|"]/g, '_') + '.png');
      if (isFile(art)) g.cover = art;
      games.set(file.toLowerCase(), g);
    }
  }
  // a .cue or .m3u stands for the disc files beside it
  const sheets = new Set([...games.values()].filter(g => /\.(cue|m3u|gdi)$/i.test(g.path)).map(g => path.dirname(g.path).toLowerCase()));
  const list = [...games.values()].filter(g => !(/\.(bin|img)$/i.test(g.path) && sheets.has(path.dirname(g.path).toLowerCase())));
  for (const g of list) {
    const e = emulators.find(x => x.key === g.emu && (x.systems.includes(g.system) || x.key === 'retroarch')) || emulators.find(x => x.key !== 'retroarch' && x.systems.includes(g.system))
      || emulators.find(x => x.systems.includes(g.system));
    g.emu = e?.key; g.iconPath = e?.path;
  }
  return { emulators, games:list };
}
// The program and arguments to start a game, or an explanation of why it can't be.
function command(g, emulators, choice) {
  const e = emulators.find(x => x.key === choice) || emulators.find(x => x.key === g.emu);
  if (!e) return { error:`No emulator found for ${g.system}. Press "+ Emulator" and pick one.` };
  if (e.key !== 'retroarch') return { exe:e.path, args:e.args(g.path) };
  let core = g.core && isFile(g.core) ? g.core : null;
  if (!core) {
    const cores = ls(path.join(path.dirname(e.path), 'cores')).map(f => f.name).filter(n => /_libretro\.dll$/i.test(n));
    const name = (CORES[g.system] || []).map(c => cores.find(n => n.toLowerCase().startsWith(c))).find(Boolean);
    if (name) core = path.join(path.dirname(e.path), 'cores', name);
  }
  return core ? { exe:e.path, args:['-L', core, g.path] } : { error:`RetroArch has no core for ${g.system}. Download one inside RetroArch first.` };
}
module.exports = { boxArt, SYSTEMS, DISC, EMULATORS, identify, scan, command, systemFor };
