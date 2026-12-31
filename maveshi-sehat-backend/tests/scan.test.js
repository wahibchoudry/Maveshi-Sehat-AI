const { after, before, beforeEach, test } = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./helpers/server');

let app;
before(async () => { app = await startServer(); });
beforeEach(() => app.set({ findings: [], report: {} }));
after(() => app?.stop());

const PHOTO = new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0])], { type: 'image/jpeg' });

/** `sameAnimal` is the farmer's answer about an ID that is already saved. */
const scan = (farmer, { animalId = '', sameAnimal } = {}) => {
  const form = new FormData();
  form.append('image', PHOTO, 'photo.jpg');
  form.append('province', 'Punjab');
  form.append('animalId', animalId);
  if (sameAnimal) form.append('sameAnimal', sameAnimal);
  return app.call(farmer, 'POST', '/api/ai/scan-disease', form);
};
const scansUsed = async ({ id }) => (await app.row('SELECT COALESCE(scans_used, 0) AS used FROM users WHERE id = $1', [id])).used;
const savedScans = async (farmer) => (await app.call(farmer, 'GET', '/api/detections')).body;

test('a scan is saved for its farmer only and uses one free scan', async () => {
  const [farmer, other] = [await app.addUser('farmer'), await app.addUser('farmer')];
  const { status, body } = await scan(farmer);
  assert.equal(status, 200);
  assert.equal(body.scansRemaining, 9);
  assert.equal(await scansUsed(farmer), 1);
  const [saved, ...more] = await savedScans(farmer);
  assert.equal(more.length, 0);
  assert.equal(saved.disease, 'Lumpy Skin Disease (LSD)');
  assert.equal(saved.breed, 'Sahiwal');
  assert.deepEqual(await savedScans(other), []);
});

test('the confidence is Roboflow\'s when both agree, otherwise Gemini\'s, and a vet should look when they disagree', async () => {
  const farmer = await app.addUser('farmer');
  await app.set({ findings: [{ class: 'lumpy', confidence: 0.873 }], report: { matching_finding: 'lumpy' } });
  const agreed = (await scan(farmer)).body.diagnosis;
  assert.equal(agreed.confidence, '87.3%');
  assert.equal(agreed.needsVetReview, false);

  await app.set({ report: { condition: 'Mange', matching_finding: null, confidence: 90 } });
  const disputed = (await scan(farmer)).body.diagnosis;
  assert.equal(disputed.confidence, '90%');
  assert.equal(disputed.needsVetReview, true);
});

test('a photo without an animal, or too unclear, costs nothing', async () => {
  const farmer = await app.addUser('farmer');
  for (const report of [{ is_livestock: false }, { can_assess: false }]) {
    await app.set({ report });
    const { status, body } = await scan(farmer);
    assert.equal(status, 200);
    assert.equal(body.diagnosis.isCattle, false);
  }
  assert.equal(await scansUsed(farmer), 0);
  assert.deepEqual(await savedScans(farmer), []);
});

test('Gemini works without Roboflow, and without Gemini there is no made-up result', async () => {
  const farmer = await app.addUser('farmer');
  await app.set({ findings: null });
  assert.deepEqual((await scan(farmer)).body.diagnosis.checkedBy, ['Gemini']);

  await app.set({ findings: [{ class: 'lumpy', confidence: 0.9 }], report: null });
  assert.equal((await scan(farmer)).status, 503);
  assert.equal(await scansUsed(farmer), 1);
});

test('the eleventh scan needs a plan that is still running', async () => {
  const farmer = await app.addUser('farmer', { scans_used: 9 });
  assert.equal((await scan(farmer)).status, 200);
  const refused = await scan(farmer);
  assert.equal(refused.status, 403);
  assert.equal(refused.body.requiresSubscription, true);

  const setPlan = (days) => app.rows(
    "UPDATE users SET subscription_status = 'active', subscription_expires_at = LOCALTIMESTAMP + make_interval(days => $2) WHERE id = $1", [farmer.id, days]
  );
  await setPlan(5);
  assert.equal((await scan(farmer)).status, 200);
  await setPlan(-1);
  assert.equal((await scan(farmer)).status, 403);
});

test('an animal ID that is already saved is asked about first', async () => {
  const [farmer, other] = [await app.addUser('farmer'), await app.addUser('farmer')];
  assert.equal((await scan(farmer, { animalId: 'COW 1', sameAnimal: 'no' })).status, 200);

  const asked = await scan(farmer, { animalId: ' cow  1 ', sameAnimal: 'no' });
  assert.equal(asked.status, 409);
  assert.equal(asked.body.code, 'ANIMAL_ID_USED');
  assert.equal(await scansUsed(farmer), 1, 'the question costs no scan');

  assert.equal((await scan(farmer, { animalId: 'COW 1', sameAnimal: 'yes' })).status, 200);
  assert.equal((await scan(farmer, { animalId: 'COW 1' })).status, 200, 'older apps are not asked');
  assert.equal((await scan(other, { animalId: 'COW 1', sameAnimal: 'no' })).status, 200, 'another farmer may use the same ID');
  assert.deepEqual((await savedScans(farmer)).map(({ animalId }) => animalId), ['COW 1', 'COW 1', 'COW 1']);
});

test('a buffalo cannot be saved under the ID of a cow', async () => {
  const farmer = await app.addUser('farmer');
  await scan(farmer, { animalId: 'A1', sameAnimal: 'no' });
  await app.set({ report: { species: 'Buffalo' } });
  assert.equal((await scan(farmer, { animalId: 'A1', sameAnimal: 'yes' })).body.code, 'ANIMAL_TYPE_DIFFERS');
  assert.equal(await scansUsed(farmer), 1);
});
