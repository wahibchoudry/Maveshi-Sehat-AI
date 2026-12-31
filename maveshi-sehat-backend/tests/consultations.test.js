const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./helpers/server');

let app;
let farmer;
let vet;
before(async () => {
  app = await startServer();
  farmer = await app.addUser('farmer');
  vet = await app.addUser('vet');
});
after(() => app?.stop());

const send = (account, conversationId, message = 'Hello') => app.call(account, 'POST', '/api/chat/message', { conversationId, message });
const close = (account, id) => app.call(account, 'PUT', '/api/chat/conversation/resolve', {
  consultationId: id, outcome: 'improving', dischargeNotes: 'Give clean water.', followUpDays: 7
});

test('the chat opens when the vet accepts and ends when the vet closes the case', async () => {
  const booked = await app.call(farmer, 'POST', '/api/consultations', { vetId: vet.id, type: 'chat', reason: 'Fever' });
  assert.equal(booked.status, 201);
  const { id } = booked.body.consultation;
  const { conversationId } = booked.body;

  assert.equal((await send(farmer, conversationId)).body.code, 'CONSULTATION_NOT_OPEN');
  assert.equal((await close(vet, id)).status, 409);

  assert.equal((await app.call(vet, 'PUT', `/api/consultations/${id}/status`, { status: 'approved' })).status, 200);
  assert.equal((await send(farmer, conversationId)).status, 201);
  assert.equal((await app.call(farmer, 'DELETE', `/api/consultations/${id}`)).body.code, 'STILL_ACTIVE');

  assert.equal((await close(vet, id)).status, 200);
  assert.equal((await send(farmer, conversationId)).body.code, 'CONSULTATION_NOT_OPEN');
  const saved = await app.row('SELECT status, outcome, follow_up_date FROM consultations WHERE id = $1', [id]);
  assert.equal(saved.status, 'completed');
  assert.equal(saved.outcome, 'improving');
  assert.ok(saved.follow_up_date);
});

test('a farmer can cancel a request, and the vet can then no longer accept it', async () => {
  const other = await app.addUser('vet');
  const { body } = await app.call(farmer, 'POST', '/api/consultations', { vetId: other.id, type: 'chat', reason: 'Fever' });
  const { id } = body.consultation;
  assert.equal((await app.call(farmer, 'DELETE', `/api/consultations/${id}`)).status, 200);
  assert.equal((await app.call(other, 'PUT', `/api/consultations/${id}/status`, { status: 'approved' })).body.code, 'NOT_PENDING');
});

test('only a verified vet can be booked, and only the vet of a case can answer it', async () => {
  const waiting = await app.addUser('vet', { status: 'pending' });
  assert.equal((await app.call(farmer, 'POST', '/api/consultations', { vetId: waiting.id, type: 'chat' })).status, 400);

  const [first, second] = [await app.addUser('vet'), await app.addUser('vet')];
  const { body } = await app.call(farmer, 'POST', '/api/consultations', { vetId: first.id, type: 'chat', reason: 'Fever' });
  const route = `/api/consultations/${body.consultation.id}/status`;
  assert.equal((await app.call(second, 'PUT', route, { status: 'approved' })).status, 404);
  assert.equal((await app.call(farmer, 'PUT', route, { status: 'approved' })).status, 403);
});

test('removing a closed case hides it only from the person who removed it', async () => {
  const owner = await app.addUser('farmer');
  const { id } = await app.openCase(owner, vet);
  await close(vet, id);
  assert.equal((await app.call(owner, 'DELETE', `/api/consultations/${id}`)).status, 200);
  const has = async (account, side) => (await app.call(account, 'GET', `/api/consultations/${side}/${account.id}`)).body.consultations.some((item) => item.id === id);
  assert.equal(await has(owner, 'farmer'), false);
  assert.equal(await has(vet, 'vet'), true);
});

test('only a vet can send a prescription', async () => {
  const patient = await app.addUser('farmer');
  const { conversationId } = await app.openCase(patient, vet);
  const prescription = { conversationId, isPrescription: true, prescriptionData: { diagnosis: 'Fever', medicines: [{ name: 'Oxytetracycline' }] } };
  assert.equal((await app.call(vet, 'POST', '/api/chat/message', prescription)).status, 201);
  assert.equal((await app.call(patient, 'POST', '/api/chat/message', prescription)).status, 403);
});
