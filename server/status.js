// Finds a running Rang De server, and checks that it really is ours before anyone stops it.
const http = require('http'), fs = require('fs'), { STATE } = require('./config');
exports.running = () => new Promise(done => {
  let s; try { s = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch { return done(null); }
  const req = http.get({ host: '127.0.0.1', port: s.port, path: '/__rangde', timeout: 1500 }, res => { let t = ''; res.on('data', d => t += d).on('end', () => done(t === String(s.pid) ? s : null)); });
  req.on('timeout', () => req.destroy()).on('error', () => done(null));
});
