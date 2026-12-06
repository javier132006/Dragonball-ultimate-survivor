/* Lanza las pruebas automáticas con un servidor local del juego (no hace falta Python ni otro servidor).
   Uso:  node tools/test/run.js                 → menús, partidas, versus e inglés
         node tools/test/run.js menus perf      → solo las que digas (menus, play, versus, i18n, perf)
   Las capturas quedan en la carpeta de la variable OUT (por defecto, dbus-test en la carpeta temporal del sistema). */
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.woff2': 'font/woff2' };

// Servidor de archivos estáticos de la carpeta del juego
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, path.normalize(p).replace(/^[/\\]+/, ''));
  if (!f.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  fs.readFile(f, (e, data) => {
    if (e) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  });
});

server.listen(0, '127.0.0.1', async () => {
  const url = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const OUT = process.env.OUT || path.join(os.tmpdir(), 'dbus-test');
  const list = process.argv.slice(2).length ? process.argv.slice(2) : ['menus', 'play', 'versus', 'i18n'];
  console.log('Juego en ' + url + ' · capturas en ' + OUT + '\n');
  const res = [];
  for (const t of list) {
    const file = path.join(__dirname, t + '.js');
    if (!fs.existsSync(file)) { console.log('✗ no existe la prueba «' + t + '»'); res.push([t, 1, 0]); continue; }
    console.log('── ' + t + ' ──');
    const t0 = Date.now();
    const code = await new Promise((ok) => spawn(process.execPath, [file], { stdio: 'inherit', env: { ...process.env, GAME_URL: url, OUT } }).on('exit', ok));
    res.push([t, code, Math.round((Date.now() - t0) / 1000)]);
    console.log('');
  }
  server.close();
  console.log('Resumen:\n' + res.map(([t, c, s]) => (c ? '  ✗ ' : '  ✓ ') + t + ' (' + s + ' s)').join('\n'));
  process.exit(res.some((x) => x[1]) ? 1 : 0);
});
