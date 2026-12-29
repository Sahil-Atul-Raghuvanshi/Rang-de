const path = require('path');
module.exports = {
  ROOT: path.join(__dirname, '..', 'public'),
  STATE: path.join(__dirname, '.running.json'), // which process and port the running server uses
  FIRST_PORT: 5180
};
