const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

const INSTALL_FOLDERS = ['C:/Program Files/PostgreSQL', '/usr/lib/postgresql'];

/** Finds the installed PostgreSQL. Returns a function that gives the path of one of its programs. */
const findPostgres = () => {
  if (spawnSync('initdb', ['--version']).status === 0) return (program) => program;
  for (const folder of INSTALL_FOLDERS.filter(fs.existsSync)) {
    const versions = fs.readdirSync(folder).sort((a, b) => Number.parseFloat(b) - Number.parseFloat(a));
    for (const version of versions) {
      const bin = path.join(folder, version, 'bin');
      if (spawnSync(path.join(bin, 'initdb'), ['--version']).status === 0) return (program) => path.join(bin, program);
    }
  }
  throw new Error('The tests need PostgreSQL on this computer (https://www.postgresql.org/download/).');
};

const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer();
  server.on('error', reject);
  server.listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
});

module.exports = { findPostgres, freePort };
