const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { startServer, until } = require('./helpers/server');

let app;
before(async () => { app = await startServer(); });
after(() => app?.stop());

const post = (route, body) => app.call(null, 'POST', route, body);
const codesFor = (email) => app.emails.filter(({ to }) => to === email).map(({ text }) => /\b\d{4}\b/.exec(text)[0]);
const otherCode = (code) => (code === '1234' ? '4321' : '1234');

const FARMER = { fullName: 'Ali Raza', phoneNumber: '03111111111', email: 'ali@example.test', password: 'secret1', role: 'farmer' };

// Everything a guest may reach. A route added here by mistake is open to everyone.
const PUBLIC_ROUTES = [
  'GET /api/app/settings',
  'GET /api/translate/dictionary',
  'GET /payments/return',
  'POST /api/admin/login',
  'POST /api/auth/forgot-password',
  'POST /api/auth/login',
  'POST /api/auth/reset-password',
  'POST /api/auth/user-login',
  'POST /api/auth/verify-reset-code',
  'POST /api/payments/webhook',
  'POST /api/pharmacy/forgot-password',
  'POST /api/pharmacy/login',
  'POST /api/pharmacy/register',
  'POST /api/pharmacy/reset-password',
  'POST /api/translate',
  'POST /forgot-password',
  'POST /login',
  'POST /register',
  'POST /resend-otp',
  'POST /reset-password',
  'POST /upload',
  'POST /verify-otp',
  'POST /verify-reset-code'
];

/** Every route in the code, as "GET /api/...". */
const listRoutes = () => {
  const folder = path.join(__dirname, '..', 'routes');
  return fs.readdirSync(folder).flatMap((file) => {
    const code = fs.readFileSync(path.join(folder, file), 'utf8');
    const prefix = file === 'chatbot.js' ? '/api/chatbot' : '';
    return [...code.matchAll(/router\.(get|post|put|patch|delete)\(\s*(\[[^\]]*\]|'[^']*')/g)].flatMap(([, method, paths]) => (
      [...paths.matchAll(/'([^']*)'/g)].map(([, route]) => `${method.toUpperCase()} ${prefix}${route.replace(/:\w+/g, '1')}`)
    ));
  });
};

test('a guest reaches only the public routes', async () => {
  const routes = [...new Set(listRoutes())];
  assert.ok(routes.length > 100, `Only ${routes.length} routes found`);
  const open = [];
  for (const route of routes) {
    const [method, url] = route.split(' ');
    const { status } = await app.call(null, method, url);
    if (status !== 401) open.push(route);
  }
  assert.deepEqual(open.sort(), PUBLIC_ROUTES);
});

test('a farmer registers, confirms the emailed code and logs in', async () => {
  assert.equal((await post('/register', FARMER)).status, 201);
  const early = await post('/login', FARMER);
  assert.equal(early.status, 403);
  assert.equal(early.body.unverified, true);

  const [code] = await until(() => codesFor(FARMER.email).length && codesFor(FARMER.email), 'the email with the code');
  assert.equal((await post('/verify-otp', { email: FARMER.email, otp: otherCode(code) })).status, 400);
  assert.equal((await post('/verify-otp', { email: FARMER.email, otp: code })).status, 200);

  assert.equal((await post('/login', { ...FARMER, password: 'wrong' })).status, 400);
  const login = await post('/login', { identifier: '+923111111111', password: FARMER.password, role: 'farmer' });
  assert.equal(login.status, 200);
  assert.equal((await app.call(login.body, 'GET', '/api/notifications')).status, 200);
  assert.equal((await app.row('SELECT password FROM users WHERE email = $1', [FARMER.email])).password.startsWith('$2'), true);
});

test('codes never appear in the log', async () => {
  const email = 'log@example.test';
  await app.addUser('farmer', { email });
  await post('/forgot-password', { email });
  const [code] = await until(() => codesFor(email).length && codesFor(email), 'the email');
  assert.ok(app.log().includes(email), 'the log mentions the email');
  assert.ok(!app.log().split('\n').some((line) => line.includes(email) && line.includes(code)));
});

test('nobody can register as an admin', async () => {
  const { status } = await post('/register', { ...FARMER, email: 'a@example.test', phoneNumber: '03111111112', role: 'admin' });
  assert.equal(status, 400);
});

test('a vet cannot log in before an admin has verified them', async () => {
  const password = await bcrypt.hash('secret1', 4);
  const vet = await app.addUser('vet', { status: 'pending', password });
  assert.equal((await post('/login', { identifier: vet.email, password: 'secret1' })).status, 403);
  assert.equal((await app.call(vet, 'GET', '/api/notifications')).status, 401);
  // The emailed code must not get around the admin
  await post('/forgot-password', { email: vet.email });
  const [code] = await until(() => codesFor(vet.email).length && codesFor(vet.email), 'the email');
  assert.equal((await post('/verify-otp', { email: vet.email, otp: code })).status, 400);
  assert.equal((await app.row('SELECT status FROM users WHERE id = $1', [vet.id])).status, 'pending');
});

test('a password can be reset only with the emailed code, and the old one then stops working', async () => {
  const user = await app.addUser('farmer', { password: await bcrypt.hash('old-password', 4) });
  await post('/forgot-password', { email: user.email });
  const [code] = await until(() => codesFor(user.email).length && codesFor(user.email), 'the email');
  const reset = (otp) => post('/reset-password', { email: user.email, otp, newPassword: 'new-password' });
  assert.equal((await reset(otherCode(code))).status, 400);
  assert.equal((await reset(code)).status, 200);
  assert.equal((await reset(code)).status, 400, 'a code works once');
  assert.equal((await post('/login', { identifier: user.email, password: 'old-password' })).status, 400);
  assert.equal((await post('/login', { identifier: user.email, password: 'new-password' })).status, 200);
});

test('a code stops working after five wrong tries, and after ten minutes', async () => {
  const user = await app.addUser('farmer');
  const check = (otp) => post('/verify-reset-code', { email: user.email, otp });
  await post('/forgot-password', { email: user.email });
  await until(() => codesFor(user.email).length === 1, 'the first email');
  const [first] = codesFor(user.email);
  for (let i = 0; i < 5; i++) assert.equal((await check(otherCode(first))).status, 400);
  assert.equal((await check(first)).status, 400);

  await post('/forgot-password', { email: user.email });
  await until(() => codesFor(user.email).length === 2, 'the second email');
  const second = codesFor(user.email)[1];
  assert.equal((await check(second)).status, 200);
  await app.rows("UPDATE otps SET created_at = created_at - INTERVAL '11 minutes' WHERE email = $1", [user.email]);
  assert.equal((await check(second)).status, 400);
});

test('after ten wrong passwords even the right one is refused for a while', async () => {
  const user = await app.addUser('farmer', { password: await bcrypt.hash('secret1', 4) });
  const login = (password) => post('/login', { identifier: user.email, password });
  for (let i = 0; i < 10; i++) assert.equal((await login('wrong')).status, 400);
  assert.equal((await login('secret1')).status, 429);
});

test('forged and expired tokens are refused', async () => {
  const { id } = await app.addUser('farmer');
  const refused = async (token) => assert.equal((await app.call({ token }, 'GET', '/api/notifications')).status, 401);
  const claims = { kind: 'user', sub: String(id) };
  await refused(jwt.sign(claims, 'another-secret-another-secret-another-secret'));
  await refused(jwt.sign(claims, '', { algorithm: 'none' }));
  await refused(jwt.sign({ ...claims, exp: 1 }, process.env.JWT_SECRET));
});

test('blocking an account ends its session at once', async () => {
  const user = await app.addUser('farmer');
  assert.equal((await app.call(user, 'GET', '/api/notifications')).status, 200);
  await app.rows("UPDATE users SET status = 'blocked' WHERE id = $1", [user.id]);
  assert.equal((await app.call(user, 'GET', '/api/notifications')).status, 401);
  await assert.rejects(app.socket(user), /unauthorized/);
});

test('farmers and vets cannot use the admin pages, nor farmers those of a vet', async () => {
  const [farmer, vet, admin] = [await app.addUser('farmer'), await app.addUser('vet'), await app.addUser('admin')];
  assert.equal((await app.call(farmer, 'GET', '/api/admin/users')).status, 403);
  assert.equal((await app.call(vet, 'GET', '/api/admin/users')).status, 403);
  assert.equal((await app.call(admin, 'GET', '/api/admin/users')).status, 200);
  assert.equal((await app.call(farmer, 'GET', '/api/vet/profile')).status, 403);
  assert.equal((await app.call(vet, 'GET', '/api/vet/profile')).status, 200);
});

test('a pharmacy and a user with the same number are not mixed up', async () => {
  const pharmacy = await app.addPharmacy({ id: 900 });
  const user = await app.addUser('admin', { id: 900 });
  assert.equal((await app.call(pharmacy, 'GET', '/api/pharmacy/orders')).status, 200);
  assert.equal((await app.call(pharmacy, 'GET', '/api/admin/users')).status, 403);
  assert.equal((await app.call(pharmacy, 'GET', '/api/notifications')).status, 403);
  assert.equal((await app.call(user, 'GET', '/api/pharmacy/orders')).status, 403);
});

test('nobody sees the data of someone else', async () => {
  const [farmer, vet, stranger] = [await app.addUser('farmer'), await app.addUser('vet'), await app.addUser('farmer')];
  const { id, conversationId } = await app.openCase(farmer, vet);
  await app.call(farmer, 'POST', '/api/chat/message', { conversationId, message: 'private' });
  const status = async (account, method, route, body) => (await app.call(account, method, route, body)).status;

  assert.equal(await status(vet, 'GET', `/api/chat/messages?conversationId=${conversationId}`), 200);
  assert.equal(await status(stranger, 'GET', `/api/chat/messages?conversationId=${conversationId}`), 404);
  assert.equal(await status(stranger, 'GET', `/api/chat/messages?consultationId=${id}`), 404);
  assert.equal(await status(stranger, 'POST', '/api/chat/message', { conversationId, message: 'hi', senderId: farmer.id }), 404);
  assert.equal(await status(stranger, 'GET', `/api/consultations/${id}`), 404);
  assert.equal(await status(stranger, 'GET', `/api/consultations/farmer/${farmer.id}`), 403);
  assert.equal(await status(stranger, 'GET', `/api/pharmacy/orders/user/${farmer.id}`), 403);
  assert.equal(await status(stranger, 'GET', `/api/subscriptions/status/${farmer.id}`), 403);

  const socket = await app.socket(stranger);
  socket.emit('join_room', conversationId);
  await status(vet, 'POST', '/api/chat/message', { conversationId, message: 'also private' });
  await new Promise((resolve) => { setTimeout(resolve, 200); });
  assert.equal(socket.find('receive_message'), undefined);
});
