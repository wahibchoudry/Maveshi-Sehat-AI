const { execFileSync, fork } = require('node:child_process');
const path = require('node:path');
const { Pool } = require('pg');
const { signUserToken, signPharmacyToken } = require('../../middleware/auth');
const { connectSocket } = require('./socket');

const { TEST_SERVER, TEST_DB_PORT } = process.env;
if (!TEST_SERVER || !TEST_DB_PORT) throw new Error('Start the tests with: npm test');

const TEMPLATE = 'maveshi_template';
const READY = 'PostgreSQL tables verified and updated';

const connect = (database) => new Pool({ host: '127.0.0.1', port: Number(TEST_DB_PORT), user: 'postgres', password: 'x', database });

/** Only what is listed here reaches the server, so no real key of this computer can. It also runs in its own folder. */
const environment = (database) => ({
  ...Object.fromEntries(['PATH', 'Path', 'SystemRoot', 'TEMP', 'TMP', 'TMPDIR', 'HOME', 'TZ'].map((name) => [name, process.env[name]]).filter(([, value]) => value)),
  NODE_PATH: path.join(__dirname, '..', '..', 'node_modules'),
  PORT: '0',
  JWT_SECRET: process.env.JWT_SECRET,
  DATABASE_URL: '',
  DB_HOST: '127.0.0.1',
  DB_PORT: TEST_DB_PORT,
  DB_USER: 'postgres',
  DB_PASSWORD: 'x',
  DB_NAME: database,
  BREVO_API_KEY: 'test',
  ROBOFLOW_API_KEY: 'test',
  GEMINI_API_KEY: 'test',
  FIREBASE_SERVICE_ACCOUNT_JSON: '{}',
  AGORA_APP_ID: '0'.repeat(32),
  AGORA_APP_CERTIFICATE: '1'.repeat(32),
  SAFEPAY_ENVIRONMENT: 'sandbox',
  SAFEPAY_PUBLIC_KEY: 'test',
  SAFEPAY_SECRET_KEY: 'test',
  SAFEPAY_WEBHOOK_SECRET: 'webhook-test'
});

const createDatabase = async (name, template = 'template1') => {
  const admin = connect('postgres');
  try {
    await admin.query(`CREATE DATABASE ${name} TEMPLATE ${template}`);
  } finally {
    await admin.end();
  }
};

/** Starts the server on `database`. Resolves when it listens and its tables are ready. */
const launch = (database) => new Promise((resolve, reject) => {
  const emails = [];
  const pushes = [];
  const waiting = new Map();
  let log = '';
  let port;
  const child = fork(path.join(TEST_SERVER, 'server.js'), {
    execArgv: ['--require', path.join(__dirname, 'fakes.js')], cwd: TEST_SERVER, env: environment(database), silent: true
  });
  const stop = () => new Promise((stopped) => {
    if (child.exitCode !== null) return stopped();
    child.once('exit', stopped);
    child.kill();
  });
  const check = () => {
    if (log.includes('Error executing migrations')) reject(new Error(log));
    else if (port && log.includes(READY)) resolve({ url: `http://127.0.0.1:${port}`, emails, pushes, stop, set, log: () => log });
  };
  const set = (values) => new Promise((done) => {
    const id = waiting.size + 1;
    waiting.set(id, done);
    child.send({ set: values, id });
  });
  [child.stdout, child.stderr].forEach((stream) => stream.setEncoding('utf8').on('data', (text) => {
    log += text;
    check();
  }));
  child.on('message', (message) => {
    if (message.email) emails.push(message.email);
    if (message.push) pushes.push(message.push);
    if (message.done) waiting.get(message.done)();
    if (message.port) port = message.port;
    check();
  });
  child.once('exit', () => reject(new Error(`The server stopped:\n${log}`)));
});

/** Builds the tables once; every test file then works on its own copy. */
const prepareDatabase = async () => {
  await createDatabase(TEMPLATE);
  execFileSync(process.execPath, [path.join(TEST_SERVER, 'setupDatabase.js')], { cwd: TEST_SERVER, env: environment(TEMPLATE), stdio: 'ignore' });
  const server = await launch(TEMPLATE);
  await server.stop();
};

let accounts = 0;

/** A running server with its own database, and what the tests need to use it. */
const startServer = async () => {
  const database = `maveshi_test_${process.pid}`;
  await createDatabase(database, TEMPLATE);
  const server = await launch(database);
  const db = connect(database);
  const sockets = [];

  const rows = async (sql, values) => (await db.query(sql, values)).rows;
  const row = async (sql, values) => (await rows(sql, values))[0];
  const insert = (table, values) => {
    const names = Object.keys(values);
    return row(
      `INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
      Object.values(values)
    );
  };

  /** Calls the API as `account`, or as a guest when it is null. */
  const call = async (account, method, route, body) => {
    const isForm = body instanceof FormData;
    const res = await fetch(server.url + route, {
      method,
      headers: {
        ...(account && { Authorization: `Bearer ${account.token}` }),
        ...(body && !isForm && { 'Content-Type': 'application/json' })
      },
      body: isForm || !body ? body : JSON.stringify(body)
    });
    const text = await res.text();
    try {
      return { status: res.status, body: JSON.parse(text) };
    } catch {
      return { status: res.status, body: text };
    }
  };

  const addUser = async (role, values = {}) => {
    const number = ++accounts;
    const user = await insert('users', {
      full_name: `Test ${role} ${String.fromCharCode(64 + number)}`,
      phone_number: `0300${String(number).padStart(7, '0')}`,
      email: `${role}${number}@example.test`,
      role,
      password: 'x',
      status: role === 'vet' ? 'verified' : 'approved',
      ...values
    });
    return { ...user, token: signUserToken(user) };
  };

  const addPharmacy = async (values = {}) => {
    const number = ++accounts;
    const pharmacy = await insert('pharmacies', {
      name: `Test Pharmacy ${number}`,
      license_number: `L-${number}`,
      owner_name: 'Owner',
      phone: `0301${String(number).padStart(7, '0')}`,
      email: `pharmacy${number}@example.test`,
      password: 'x',
      status: 'approved',
      ...values
    });
    return { ...pharmacy, token: signPharmacyToken(pharmacy) };
  };

  /** A consultation that the vet has accepted, with its chat. */
  const openCase = async (farmer, vet) => {
    const booked = await call(farmer, 'POST', '/api/consultations', { vetId: vet.id, type: 'chat', reason: 'Test' });
    const { id } = booked.body.consultation;
    await call(vet, 'PUT', `/api/consultations/${id}/status`, { status: 'approved' });
    return { id, conversationId: booked.body.conversationId };
  };

  return {
    ...server, db, rows, row, insert, call, addUser, addPharmacy, openCase,
    socket: async (account) => {
      const socket = await connectSocket(server.url, account?.token);
      sockets.push(socket);
      return socket;
    },
    stop: async () => {
      sockets.forEach((socket) => socket.close());
      await server.stop();
      await db.end();
    }
  };
};

/** Waits until `find` returns something, and fails after three seconds. */
const until = async (find, what) => {
  const end = Date.now() + 3000;
  while (Date.now() < end) {
    const found = await find();
    if (found) return found;
    await new Promise((resolve) => { setTimeout(resolve, 20); });
  }
  throw new Error(`Did not happen: ${what}`);
};

module.exports = { prepareDatabase, startServer, until };
