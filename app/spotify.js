// Talks to the PowerShell helper; one helper process per music app.
const { spawn } = require('child_process'), path = require('path');
function player(appName) {
  let child, queue = [], buffer = '', art = null, key = '';
  function stop(error) {
    const c = child; child = null; c?.kill();
    queue.splice(0).forEach(q => { clearTimeout(q.timer); q.done({ running: false, error }); });
    buffer = ''; key = ''; art = null;
  }
  function start() {
    child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'spotify.ps1'), '-App', appName], { windowsHide: true });
    const mine = child;
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', d => {
      if (child !== mine) return;
      buffer += d;
      let i;
      while ((i = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, i); buffer = buffer.slice(i + 1);
        let r; try { r = JSON.parse(line); } catch { continue; }
        if (r.key !== key) { key = r.key; art = null; }
        if (r.art) art = r.art;
        r.art = art;
        const q = queue.shift(); if (q) { clearTimeout(q.timer); q.done(r); }
      }
    });
    child.stderr.resume();
    child.stdin.on('error', () => {});
    child.on('error', () => child === mine && stop('Windows PowerShell could not start'));
    child.on('exit', () => child === mine && stop('The music helper stopped'));
  }
  const send = (cmd, value) => new Promise(done => {
    if (process.platform !== 'win32') return done({ running: false, error: 'Windows only' });
    if (!['state', 'toggle', 'next', 'prev', 'volume', 'seek'].includes(cmd)) return done({ running: false });
    if (!child) start();
    queue.push({ done, timer: setTimeout(() => stop('The music helper timed out'), 20000) });
    const n = Math.max(0, Number(value) || 0);
    child.stdin.write(cmd === 'volume' ? `volume ${Math.min(1, n)}\n` : cmd === 'seek' ? `seek ${n}\n` : cmd + '\n');
  });
  return { send, stop: () => stop() };
}
const players = { spotify: player('Spotify'), applemusic: player('AppleMusic'), ytmusic: player('YTMusic') };
exports.send = (kind, cmd, value) => (players[kind] || players.spotify).send(cmd, value);
exports.stop = () => Object.values(players).forEach(p => p.stop());
