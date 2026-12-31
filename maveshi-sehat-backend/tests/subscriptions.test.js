const { after, before, beforeEach, test } = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { startServer } = require('./helpers/server');

let app;
before(async () => { app = await startServer(); });
beforeEach(() => safepaySays('TRACKER_STARTED'));
after(() => app?.stop());

const WALLET = '03451234567';
const DAY = 24 * 60 * 60 * 1000;

const safepaySays = (state, amount = 300, currency = 'PKR') => app.set({ payment: { state, amount, currency } });
const pay = (farmer, plan = 'monthly_300') => app.call(farmer, 'POST', '/api/payments/subscription', { method: 'wallet', account: WALLET, plan });
const check = (farmer, { body }) => app.call(farmer, 'GET', `/api/payments/${body.id}`);
const planOf = async (farmer) => {
  const { body } = await app.call(farmer, 'GET', `/api/subscriptions/status/${farmer.id}`);
  return {
    status: body.subscriptionStatus,
    plan: body.subscriptionPlan,
    unlimited: body.isUnlimited,
    canBuy: body.buyablePlans,
    days: body.expiresAt && Math.round((new Date(body.expiresAt) - Date.now()) / DAY)
  };
};
const withPlan = (plan, days) => app.addUser('farmer', {
  subscription_status: 'active', subscription_plan: plan, subscription_expires_at: new Date(Date.now() + days * DAY)
});

test('a plan starts only when Safepay says that the right amount was paid', async () => {
  const farmer = await app.addUser('farmer');
  const payment = await pay(farmer);
  assert.equal(payment.status, 201);
  assert.equal((await check(farmer, payment)).body.status, 'pending');
  assert.equal((await planOf(farmer)).unlimited, false);

  await safepaySays('TRACKER_ENDED', 1);
  assert.equal((await check(farmer, payment)).body.status, 'pending', 'one rupee is not enough');
  await safepaySays('TRACKER_ENDED', 300, 'USD');
  assert.equal((await check(farmer, payment)).body.status, 'pending');
  assert.equal((await planOf(farmer)).unlimited, false);

  await safepaySays('TRACKER_ENDED');
  assert.equal((await check(farmer, payment)).body.status, 'paid');
  assert.deepEqual(await planOf(farmer), { status: 'active', plan: 'monthly_300', unlimited: true, canBuy: ['yearly_3000'], days: 30 });
});

test('one payment is never counted twice', async () => {
  const farmer = await app.addUser('farmer');
  const payment = await pay(farmer);
  await safepaySays('TRACKER_ENDED');
  await Promise.all(Array.from({ length: 5 }, () => check(farmer, payment)));
  assert.equal((await planOf(farmer)).days, 30);
});

test('a cancelled payment unlocks nothing', async () => {
  const farmer = await app.addUser('farmer');
  const payment = await pay(farmer);
  await safepaySays('TRACKER_CANCELLED');
  assert.equal((await check(farmer, payment)).body.status, 'failed');
  assert.equal((await planOf(farmer)).status, 'free');
});

test('a message to the webhook must be signed, and Safepay is still asked', async () => {
  const farmer = await app.addUser('farmer');
  await pay(farmer);
  const { tracker } = await app.row('SELECT tracker FROM payments WHERE user_id = $1', [farmer.id]);
  const body = JSON.stringify({ data: { tracker, state: 'TRACKER_ENDED' } });
  const send = async (secret) => (await fetch(`${app.url}/api/payments/webhook`, {
    method: 'POST', body, headers: { 'Content-Type': 'application/json', 'x-sfpy-signature': createHmac('sha512', secret).update(body).digest('hex') }
  })).status;

  assert.equal(await send('wrong'), 400);
  assert.equal(await send('webhook-test'), 200);
  assert.equal((await planOf(farmer)).unlimited, false, 'Safepay does not confirm it');
  await safepaySays('TRACKER_ENDED');
  assert.equal(await send('webhook-test'), 200);
  assert.equal((await planOf(farmer)).unlimited, true);
});

test('nobody pays twice for a running plan, except to extend it or for a longer one', async () => {
  const monthly = await withPlan('monthly_300', 20);
  assert.equal((await pay(monthly)).status, 409);
  const upgrade = await pay(monthly, 'yearly_3000');
  assert.equal(upgrade.status, 201);
  await safepaySays('TRACKER_ENDED', 3000);
  await check(monthly, upgrade);
  assert.equal((await planOf(monthly)).days, 20 + 365);

  await safepaySays('TRACKER_STARTED');
  assert.equal((await pay(await withPlan('yearly_3000', 100))).status, 409);
  assert.equal((await pay(await withPlan('monthly_300', 6))).status, 201);
});

test('only plans on sale can be bought, and only real numbers are asked to pay', async () => {
  const farmer = await app.addUser('farmer');
  assert.equal((await pay(farmer, 'lifetime')).status, 400);
  const wrong = await app.call(farmer, 'POST', '/api/payments/subscription', { method: 'wallet', account: '123' });
  assert.equal(wrong.status, 400);
});

test('a payment is private and the number of the payer is kept nowhere', async () => {
  const [farmer, stranger] = [await app.addUser('farmer'), await app.addUser('farmer')];
  const payment = await pay(farmer);
  assert.equal((await check(stranger, payment)).status, 404);
  const saved = JSON.stringify(await app.rows('SELECT * FROM payments'));
  assert.ok(!saved.includes(WALLET.slice(1)));
  assert.ok(!app.log().includes(WALLET.slice(1)));
});

test('an uploaded proof starts the plan only after an admin approves it', async () => {
  const [farmer, admin] = [await app.addUser('farmer'), await app.addUser('admin')];
  const submit = () => {
    const form = new FormData();
    form.append('proofImage', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' }), 'proof.jpg');
    form.append('planType', 'monthly_300');
    form.append('senderPhone', WALLET);
    return app.call(farmer, 'POST', '/api/subscriptions/submit-proof', form);
  };
  const sent = await submit();
  assert.equal(sent.status, 201);
  assert.equal((await planOf(farmer)).unlimited, false);
  assert.equal((await submit()).status, 409);
  assert.equal((await pay(farmer)).status, 409, 'not twice while the proof is under review');

  const approve = (account) => app.call(account, 'PUT', `/api/admin/subscriptions/${sent.body.request.id}/approve`);
  assert.equal((await approve(farmer)).status, 403);
  assert.equal((await approve(admin)).status, 200);
  assert.equal((await approve(admin)).status, 409);
  assert.equal((await planOf(farmer)).days, 30);
});
