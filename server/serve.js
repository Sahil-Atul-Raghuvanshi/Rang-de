// Small web server for Rang De. Needs only Node.js, with no packages to install.
// On your own computer it finds a free port and opens the browser. Online, PORT is set, and it only serves the files.
const http = require('http'), fs = require('fs'), path = require('path'), { execFile } = require('child_process');
const { ROOT, STATE, FIRST_PORT } = require('./config'), { running } = require('./status');
const ONLINE = Number(process.env.PORT) || 0;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const show = url => { if (!process.env.RANGDE_NO_OPEN) execFile('cmd', ['/c', 'start', '', url]); };

const server = http.createServer((req, res) => {
  let name; try { name = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end(); }
  if (name === '/__rangde' && !ONLINE) return res.end(String(process.pid)); // lets stop.bat confirm this is the right program
  const file = path.join(ROOT, name === '/' ? 'index.html' : name);
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, s) => {
    if (err || !s.isFile()) { res.writeHead(404); return res.end('Not found'); }
    const tag = `"${s.size.toString(36)}-${Math.round(s.mtimeMs).toString(36)}"`; // a file the browser already has is not sent again
    if (req.headers['if-none-match']?.replace(/^W\//, '') === tag) { res.writeHead(304, { ETag: tag, 'Cache-Control': 'no-cache' }); return res.end(); }
    res.writeHead(200, { ETag: tag, 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Content-Length': s.size, 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  });
});

(async () => {
  if (ONLINE) return server.listen(ONLINE, '0.0.0.0', () => console.log(`Rang De is listening on port ${ONLINE}`));
  const already = await running();
  if (already) { console.log(`Rang De is already running at http://localhost:${already.port}`); return show(`http://localhost:${already.port}`); }
  let port = FIRST_PORT;
  server.on('error', e => { if (e.code === 'EADDRINUSE' && port < FIRST_PORT + 20) server.listen(++port, '127.0.0.1'); else { console.error(e.message); process.exit(1); } });
  server.on('listening', () => {
    fs.writeFileSync(STATE, JSON.stringify({ pid: process.pid, port }));
    console.log(`Rang De is running at http://localhost:${port}\nRun stop.bat, or close this window, to stop it.`); show(`http://localhost:${port}`);
  });
  server.listen(port, '127.0.0.1');
})();
