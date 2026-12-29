const fs = require('fs'), { STATE } = require('./config'), { running } = require('./status');
running().then(s => {
  if (s) process.kill(s.pid);
  fs.rmSync(STATE, { force: true });
  console.log(s ? 'Rang De has stopped.' : 'Rang De was not running.');
});
