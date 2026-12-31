const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { startServer } = require('./helpers/server');

let app;
let admin;
before(async () => {
  app = await startServer();
  admin = await app.addUser('admin');
});
after(() => app?.stop());

const file = (name) => `http://localhost/uploads/${name}`;
const DETAILS = {
  pvmcNumber: 'pvmc-12345', cnic: '35201-1234567-1', specialization: 'Dairy cattle', experienceYears: '6',
  licenseDocumentUrl: file('license.jpg'), cnicDocumentUrl: file('cnic.jpg')
};
const apply = (user, details = {}) => app.call(user, 'POST', '/api/account/vet-application', { ...DETAILS, ...details });
const decide = (user, action, message) => app.call(admin, 'POST', '/api/admin/users/action', { userId: user.id, action, message });
const sides = async (user) => (await app.call(user, 'GET', '/api/account/sides')).body;
const vetPage = async (user) => (await app.call(user, 'GET', '/api/vet/profile')).status;
const isListed = async (reader, vet) => (await app.call(reader, 'GET', '/api/vets')).body.some(({ id }) => id === vet.id);

/** A farmer whom the admin also accepted as a vet. */
const addBoth = async (values) => {
  const user = await app.addUser('farmer', values);
  assert.equal((await apply(user)).status, 200);
  assert.equal((await decide(user, 'approve_vet')).status, 200);
  return user;
};

test('a farmer gets the vet side only after the admin approved it', async () => {
  const [farmer, other] = [await app.addUser('farmer'), await app.addUser('farmer')];
  assert.deepEqual(await sides(farmer), { isVet: false, application: null });
  assert.equal(await vetPage(farmer), 403);

  assert.equal((await apply(farmer)).body.application.status, 'pending');
  assert.equal(await vetPage(farmer), 403, 'waiting is not enough');
  assert.equal(await isListed(other, farmer), false);
  assert.equal((await app.call(farmer, 'GET', '/api/farmer/vaccinations')).status, 200, 'the farmer side keeps working');
  assert.equal((await apply(farmer)).status, 409, 'one application at a time');

  assert.equal((await decide(farmer, 'approve_vet')).status, 200);
  assert.equal((await sides(farmer)).isVet, true);
  assert.equal(await vetPage(farmer), 200, 'with the same login');
  assert.equal(await isListed(other, farmer), true);
});

test('an application needs all details and our own uploaded files', async () => {
  const farmer = await app.addUser('farmer');
  const wrong = {
    pvmcNumber: '12345', cnic: '35201', specialization: '', experienceYears: '-1',
    licenseDocumentUrl: 'https://example.com/fake.html', cnicDocumentUrl: ''
  };
  for (const [name, value] of Object.entries(wrong)) {
    assert.equal((await apply(farmer, { [name]: value })).status, 400, name);
  }
  assert.equal((await sides(farmer)).application, null);
  assert.equal((await apply(await app.addUser('vet'))).status, 409, 'a vet has nothing to apply for');
});

test('only an admin decides, and a rejected farmer sees why and can apply again', async () => {
  const farmer = await app.addUser('farmer');
  await apply(farmer);
  const own = await app.call(farmer, 'POST', '/api/admin/users/action', { userId: farmer.id, action: 'approve_vet' });
  assert.equal(own.status, 403);

  assert.equal((await decide(farmer, 'reject_vet')).status, 400, 'a reason is needed');
  assert.equal((await decide(farmer, 'reject_vet', 'The licence is not readable.')).status, 200);
  const { isVet, application } = await sides(farmer);
  assert.equal(isVet, false);
  assert.equal(application.status, 'rejected');
  assert.equal(application.message, 'The licence is not readable.');
  assert.equal((await apply(farmer)).body.application.status, 'pending');

  assert.equal((await decide(await app.addUser('farmer'), 'approve_vet')).status, 409, 'nobody becomes a vet without applying');
});

test('nobody consults themselves', async () => {
  const both = await addBoth();
  assert.equal(await isListed(both, both), false);
  assert.equal((await app.call(both, 'POST', '/api/consultations', { vetId: both.id, type: 'chat', reason: 'Test' })).status, 400);
  assert.equal((await app.call(both, 'POST', '/api/chat/conversation', { farmerId: both.id, vetId: both.id })).status, 400);
});

test('someone with both sides is the farmer in one case and the vet in another', async () => {
  const [both, vet, farmer] = [await addBoth(), await app.addUser('vet'), await app.addUser('farmer')];
  const [asFarmer, asVet] = [await app.openCase(both, vet), await app.openCase(farmer, both)];
  const prescribe = (user, conversationId) => app.call(user, 'POST', '/api/chat/message', {
    conversationId, isPrescription: true, prescriptionData: { diagnosis: 'Fever', medicines: [{ name: 'Test' }] }
  });

  assert.equal((await prescribe(both, asVet.conversationId)).status, 201);
  assert.equal((await prescribe(both, asFarmer.conversationId)).status, 403, 'not to themselves as a patient');
  const casesAs = async (side) => (await app.call(both, 'GET', `/api/consultations/${side}/${both.id}`)).body.consultations.map(({ id }) => id);
  assert.deepEqual(await casesAs('farmer'), [asFarmer.id]);
  assert.deepEqual(await casesAs('vet'), [asVet.id]);
  for (const { id } of [asFarmer, asVet]) {
    assert.equal((await app.call(both, 'GET', `/api/consultations/${id}`)).body.consultation.id, id);
  }
});

test('a vet uses the farmer side with the same account, also to consult another vet', async () => {
  const [vet, colleague] = [await app.addUser('vet'), await app.addUser('vet')];
  assert.equal((await app.call(vet, 'POST', '/api/account/farmer-side')).status, 200);
  assert.ok((await app.row('SELECT farmer_since FROM users WHERE id = $1', [vet.id])).farmer_since);
  assert.equal((await app.call(vet, 'GET', '/api/vaccinations/animals')).status, 200);
  assert.ok((await app.openCase(vet, colleague)).conversationId);
  assert.equal(await vetPage(vet), 200, 'and stays a vet');
});

test('the admin can remove the vet side alone, and block the whole account', async () => {
  for (const user of [await addBoth(), await app.addUser('vet')]) {
    assert.equal((await decide(user, 'remove_vet')).status, 200);
    assert.equal(await vetPage(user), 403);
    assert.equal((await app.call(user, 'GET', '/api/farmer/vaccinations')).status, 200);
    assert.equal((await apply(user)).status, 409, 'only the admin gives it back');
    assert.equal((await decide(user, 'approve_vet')).status, 200);
    assert.equal(await vetPage(user), 200);
    await decide(user, 'block');
    assert.equal((await app.call(user, 'GET', '/api/farmer/vaccinations')).status, 401);
  }
});

test('the login opens only a side the account has', async () => {
  const password = await bcrypt.hash('test-pass', 4);
  const login = (user, role, typed = 'test-pass') => app.call(null, 'POST', '/login', { identifier: user.email, password: typed, role });
  const [farmer, vet, both] = [await app.addUser('farmer', { password }), await app.addUser('vet', { password }), await addBoth({ password })];

  assert.equal((await login(farmer, 'vet')).status, 403);
  assert.equal((await login(farmer, 'vet', 'wrong')).status, 400, 'says nothing about the account without the password');
  assert.equal((await login(farmer, 'farmer')).body.user.role, 'farmer');
  assert.equal((await login(both, 'vet')).body.user.role, 'vet');
  assert.equal((await login(both, 'farmer')).body.user.role, 'farmer');
  assert.equal((await login(vet, 'vet')).body.user.role, 'vet');
  assert.equal((await login(vet, 'farmer')).body.user.role, 'farmer');
  const boss = await app.addUser('admin', { password });
  assert.equal((await login(boss, 'farmer')).status, 400);
});
