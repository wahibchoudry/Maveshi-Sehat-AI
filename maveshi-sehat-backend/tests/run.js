/**
 * Runs the tests: `npm test`, or `npm test orders calls` for single files.
 * They use a new, empty PostgreSQL that is started here and deleted afterwards, never the database in `.env`.
 */
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { freePort, findPostgres } = require('./helpers/postgres');

const BACKEND = path.join(__dirname, '..');
const SERVER_PARTS = ['config', 'middleware', 'routes', 'services', 'utils', 'server.js', 'setupDatabase.js'];

const chooseFiles = (names) => {
  const all = fs.readdirSync(__dirname).filter((file) => file.endsWith('.test.js'));
  const chosen = names.length ? all.filter((file) => names.some((name) => file.startsWith(name))) : all;
  if (chosen.length === 0) throw new Error(`No tests found. Choose from: ${all.map((file) => file.replace('.test.js', '')).join(', ')}`);
  return chosen.map((file) => path.join(__dirname, file));
};

const main = async () => {
  const files = chooseFiles(process.argv.slice(2));
  const postgres = findPostgres();
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'maveshi-tests-'));
  const data = path.join(folder, 'data');
  const quiet = { stdio: 'ignore' };
  let isRunning = false;
  // Ctrl+C reaches the tests too: they end, and the database is then stopped below
  process.on('SIGINT', () => {});

  try {
    // The tested server is a copy without `.env`, so it cannot find real keys and its uploads stay out of the project
    const server = path.join(folder, 'server');
    SERVER_PARTS.forEach((part) => fs.cpSync(path.join(BACKEND, part), path.join(server, part), { recursive: true }));
    fs.mkdirSync(path.join(server, 'uploads'));

    const port = await freePort();
    execFileSync(postgres('initdb'), ['-D', data, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C', '--no-sync'], quiet);
    execFileSync(postgres('pg_ctl'), [
      'start', '-w', '-D', data, '-l', path.join(folder, 'postgres.log'),
      '-o', `-p ${port} -c listen_addresses=127.0.0.1 -c unix_socket_directories= -c fsync=off -c max_connections=200`
    ], quiet);
    isRunning = true;

    Object.assign(process.env, {
      TEST_SERVER: server,
      TEST_DB_PORT: String(port),
      JWT_SECRET: 'only-for-tests-only-for-tests-only-for-tests',
      DATABASE_URL: ''
    });
    await require('./helpers/server').prepareDatabase();
    const { status } = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' });
    process.exitCode = status ?? 1;
  } finally {
    if (isRunning) execFileSync(postgres('pg_ctl'), ['stop', '-m', 'immediate', '-D', data], quiet);
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
};

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
