const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./helpers/server');
const { sendVaccinationReminders } = require('../services/vaccinationService');
const { addDays, pakistanToday } = require('../utils/dates');

let app;
before(async () => { app = await startServer(); });
after(() => app?.stop());

const VACCINE = 'Anthrax Vaccine';
const inDays = (days) => addDays(pakistanToday(), days);
const list = async (farmer) => (await app.call(farmer, 'GET', '/api/farmer/vaccinations')).body;
const doses = async (farmer) => (await list(farmer)).map((item) => [item.status, item.vaccine_date || item.next_due_date]);
const add = (farmer, values) => app.call(farmer, 'POST', '/api/farmer/vaccinations', { vaccineName: VACCINE, animalType: 'Cow', ...values });
const complete = (farmer, id, values = {}) => app.call(farmer, 'PUT', `/api/farmer/vaccinations/${id}/complete`, values);

/** A vet advises a vaccination in the chat with `farmer`. */
const advise = async (farmer, vaccinationData) => {
  const vet = await app.addUser('vet');
  const { conversationId } = await app.openCase(farmer, vet);
  return app.call(vet, 'POST', '/api/chat/message', {
    conversationId, isVaccination: true, vaccinationData: { vaccineName: VACCINE, animalType: 'Cow', ...vaccinationData }
  });
};

test('a dose that was given and the next one are two entries', async () => {
  const farmer = await app.addUser('farmer');
  assert.equal((await add(farmer, { vaccineDate: inDays(-1), nextDueDate: inDays(30) })).status, 201);
  assert.deepEqual(await doses(farmer), [['Upcoming', inDays(30)], ['Completed', inDays(-1)]]);
});

test('dates that make no sense are refused', async () => {
  const farmer = await app.addUser('farmer');
  const refused = [
    {}, { vaccineDate: '2026-02-31' }, { vaccineDate: inDays(-1), nextDueDate: inDays(-2) }, { vaccineName: '', vaccineDate: inDays(0) }
  ];
  for (const values of refused) assert.equal((await add(farmer, values)).status, 400, JSON.stringify(values));
  await add(farmer, { nextDueDate: inDays(1) });
  const [{ id }] = await list(farmer);
  assert.equal((await complete(farmer, id, { givenDate: inDays(1) })).status, 400, 'not given in the future');
  assert.deepEqual(await doses(farmer), [['Upcoming', inDays(1)]]);
});

test('the vet plans the dose after the next one, counted from the day the farmer gave it', async () => {
  const farmer = await app.addUser('farmer');
  assert.equal((await advise(farmer, { nextDueDate: inDays(5), repeatDate: inDays(26) })).status, 201);
  assert.deepEqual(await doses(farmer), [['Upcoming', inDays(5)]]);
  const [{ id, source }] = await list(farmer);
  assert.equal(source, 'vet');

  await complete(farmer, id, { givenDate: inDays(-1), nextDueDate: inDays(100) });
  await complete(farmer, id, { givenDate: inDays(-1) }); // Tapped twice
  assert.deepEqual(await doses(farmer), [['Upcoming', inDays(20)], ['Completed', inDays(-1)]]);
});

test('only a vet can advise a vaccination, and only the owner can change one', async () => {
  const [farmer, vet, stranger] = [await app.addUser('farmer'), await app.addUser('vet'), await app.addUser('farmer')];
  const { conversationId } = await app.openCase(farmer, vet);
  const message = { conversationId, isVaccination: true, vaccinationData: { vaccineName: VACCINE, nextDueDate: inDays(3) } };
  assert.equal((await app.call(farmer, 'POST', '/api/chat/message', message)).status, 403);

  await add(farmer, { nextDueDate: inDays(3) });
  const [{ id }] = await list(farmer);
  assert.equal((await complete(stranger, id)).status, 404);
  await app.call(stranger, 'DELETE', `/api/farmer/vaccinations/${id}`);
  assert.deepEqual(await doses(farmer), [['Upcoming', inDays(3)]]);
});

test('removing what a vet advised only hides it', async () => {
  const farmer = await app.addUser('farmer');
  await advise(farmer, { nextDueDate: inDays(5) });
  const [{ id }] = await list(farmer);
  await app.call(farmer, 'DELETE', `/api/farmer/vaccinations/${id}`);
  assert.deepEqual(await list(farmer), []);
  assert.ok(await app.row('SELECT id FROM farmer_vaccinations WHERE id = $1', [id]));
});

test('entries of older apps are read correctly', async () => {
  const farmer = await app.addUser('farmer');
  await add(farmer, { administeredDate: inDays(0), nextDueDate: inDays(9), status: 'Upcoming' }); // They always send a date given
  await add(farmer, { administeredDate: inDays(8) }); // Planned for later
  assert.deepEqual(await doses(farmer), [['Upcoming', inDays(8)], ['Upcoming', inDays(9)]]);
});

test('each reminder is sent once: three days before, on the day and when missed', async () => {
  const farmer = await app.addUser('farmer');
  await add(farmer, { nextDueDate: inDays(20) });
  const [{ id }] = await list(farmer);
  const titles = async () => (await app.rows("SELECT title_en FROM user_notifications WHERE user_id = $1 AND type = 'vaccination' ORDER BY id", [farmer.id]))
    .map(({ title_en: title }) => title);
  const remindWhenDueIn = async (days) => {
    await app.rows('UPDATE farmer_vaccinations SET next_due_date = $2 WHERE id = $1', [id, inDays(days)]);
    await sendVaccinationReminders(app.db, null);
    await sendVaccinationReminders(app.db, null);
  };
  await remindWhenDueIn(4);
  assert.deepEqual(await titles(), []);
  await remindWhenDueIn(3);
  await remindWhenDueIn(2);
  assert.deepEqual(await titles(), ['Vaccination Coming Up']);
  await remindWhenDueIn(0);
  await remindWhenDueIn(-1);
  assert.deepEqual(await titles(), ['Vaccination Coming Up', 'Vaccination Due Today', 'Vaccination Missed']);
});

test('nobody is reminded of a dose that was given', async () => {
  const farmer = await app.addUser('farmer');
  await add(farmer, { nextDueDate: inDays(10) });
  const [{ id }] = await list(farmer);
  await complete(farmer, id);
  await app.rows('UPDATE farmer_vaccinations SET next_due_date = $2 WHERE id = $1', [id, inDays(0)]);
  assert.equal(await sendVaccinationReminders(app.db, null), 0);
});
