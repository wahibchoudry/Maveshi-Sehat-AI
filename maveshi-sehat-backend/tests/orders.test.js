const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./helpers/server');

let app;
let farmer;
before(async () => {
  app = await startServer();
  farmer = await app.addUser('farmer');
});
after(() => app?.stop());

const DELIVERY = 150;

const addMedicine = (pharmacy, values = {}) => app.insert('medicines', {
  name: 'Oxytetracycline', category: 'Antibiotic', pharmacy_id: pharmacy.id, price: 100, stock: 20, min_stock: 5, ...values
});
const order = (pharmacy, items, values = {}) => app.call(farmer, 'POST', '/api/pharmacy/orders', {
  buyerName: 'Ali', pharmacyId: pharmacy.id, paymentMethod: 'COD', deliveryAddress: 'Street 1, Lahore', phone: '03001234567',
  items: items.map(([medicine, quantity]) => ({ medicineId: medicine.id, quantity, price: 1 })),
  ...values
});
const setStatus = (pharmacy, id, status) => app.call(pharmacy, 'PUT', `/api/pharmacy/orders/${id}/status`, { status });
const medicineNow = ({ id }) => app.row('SELECT stock, status FROM medicines WHERE id = $1', [id]);
const pharmacyNow = async ({ id }) => {
  const { due, locked } = await app.row('SELECT commission_due::float AS due, is_locked AS locked FROM pharmacies WHERE id = $1', [id]);
  return { due, locked };
};

test('the server works out the total, the stock and the commission itself', async () => {
  const pharmacy = await app.addPharmacy();
  const [first, second] = [await addMedicine(pharmacy), await addMedicine(pharmacy, { price: 49.5 })];
  const { status, body } = await order(pharmacy, [[first, 2], [second, 1], [first, 1]]);
  assert.equal(status, 201);
  assert.equal(Number(body.total_price), 3 * 100 + 49.5 + DELIVERY);
  assert.equal(body.payment_status, 'unpaid');
  assert.equal(Number(body.user_id), farmer.id);
  assert.equal((await medicineNow(first)).stock, 17);
  assert.equal((await pharmacyNow(pharmacy)).due, 49.95);
});

test('nobody is charged a total they did not see', async () => {
  const pharmacy = await app.addPharmacy();
  const medicine = await addMedicine(pharmacy);
  const { status, body } = await order(pharmacy, [[medicine, 1]], { totalPrice: 1 });
  assert.equal(status, 409);
  assert.equal(body.code, 'PRICE_CHANGED');
  assert.equal(body.totalPrice, 250);
  assert.equal((await medicineNow(medicine)).stock, 20);
  assert.equal((await order(pharmacy, [[medicine, 1]], { totalPrice: 250 })).status, 201);
});

test('an order is refused when it asks for something the pharmacy cannot sell', async () => {
  const [pharmacy, other] = [await app.addPharmacy(), await app.addPharmacy()];
  const medicine = await addMedicine(pharmacy, { stock: 3 });
  const code = async (items) => (await order(pharmacy, items)).body.code;
  assert.equal(await code([[medicine, 4]]), 'OUT_OF_STOCK');
  assert.equal(await code([[medicine, 1], [await addMedicine(other), 1]]), 'MIXED_PHARMACIES');
  assert.equal(await code([[medicine, 1], [await addMedicine(pharmacy, { status: 'inactive' }), 1]]), 'UNAVAILABLE');
  for (const quantity of [0, -5, 1.5, 'x']) assert.equal((await order(pharmacy, [[medicine, quantity]])).status, 400);
  assert.equal((await medicineNow(medicine)).stock, 3);
});

test('two people cannot both buy the last one', async () => {
  const pharmacy = await app.addPharmacy();
  const medicine = await addMedicine(pharmacy, { stock: 1 });
  const results = await Promise.all(Array.from({ length: 5 }, () => order(pharmacy, [[medicine, 1]])));
  assert.deepEqual(results.map(({ status }) => status).sort(), [201, 409, 409, 409, 409]);
  assert.deepEqual(await medicineNow(medicine), { stock: 0, status: 'out_of_stock' });
});

test('cancelling returns the stock and the commission, once', async () => {
  const pharmacy = await app.addPharmacy();
  const medicine = await addMedicine(pharmacy, { stock: 2 });
  const { id } = (await order(pharmacy, [[medicine, 2]])).body;
  await Promise.all([setStatus(pharmacy, id, 'cancelled'), setStatus(pharmacy, id, 'cancelled')]);
  assert.equal((await medicineNow(medicine)).stock, 2);
  assert.equal((await pharmacyNow(pharmacy)).due, 0);
  assert.equal((await setStatus(pharmacy, id, 'processing')).status, 409);
});

test('a delivered order cannot be cancelled', async () => {
  const pharmacy = await app.addPharmacy();
  const medicine = await addMedicine(pharmacy);
  const { id } = (await order(pharmacy, [[medicine, 1]])).body;
  assert.equal((await setStatus(pharmacy, id, 'delivered')).status, 200);
  assert.equal((await setStatus(pharmacy, id, 'cancelled')).status, 409);
  assert.equal((await medicineNow(medicine)).stock, 19);
});

test('a pharmacy can only change its own orders', async () => {
  const [pharmacy, other] = [await app.addPharmacy(), await app.addPharmacy()];
  const { id } = (await order(pharmacy, [[await addMedicine(pharmacy), 1]])).body;
  assert.equal((await setStatus(other, id, 'cancelled')).status, 404);
  assert.equal((await app.call(other, 'PUT', `/api/pharmacy/orders/${id}/verify-payment`)).status, 404);
  assert.deepEqual((await app.call(other, 'GET', `/api/pharmacy/orders/${id}/items`)).body, []);
});

test('an online payment needs proof, waits for the pharmacy, and rejecting it cancels the order', async () => {
  const pharmacy = await app.addPharmacy();
  const medicine = await addMedicine(pharmacy);
  const pay = (values) => order(pharmacy, [[medicine, 1]], { paymentMethod: 'JazzCash', ...values });
  assert.equal((await pay()).status, 400);
  const paid = (await pay({ transactionId: 'T1' })).body;
  const fake = (await pay({ transactionId: 'T2', paymentStatus: 'paid' })).body;
  assert.equal(fake.payment_status, 'pending_verification');

  await app.call(pharmacy, 'PUT', `/api/pharmacy/orders/${paid.id}/verify-payment`);
  await app.call(pharmacy, 'PUT', `/api/pharmacy/orders/${fake.id}/reject-payment`);
  const states = await app.rows('SELECT status, payment_status FROM orders WHERE pharmacy_id = $1 ORDER BY transaction_id', [pharmacy.id]);
  assert.deepEqual(states, [{ status: 'pending', payment_status: 'paid' }, { status: 'cancelled', payment_status: 'rejected' }]);
  assert.equal((await medicineNow(medicine)).stock, 19);
});

test('a pharmacy is locked at Rs. 2,000 commission and opened again when it falls below', async () => {
  const pharmacy = await app.addPharmacy();
  const medicine = await addMedicine(pharmacy, { price: 19850 });
  const { id } = (await order(pharmacy, [[medicine, 1]])).body;
  assert.deepEqual(await pharmacyNow(pharmacy), { due: 2000, locked: true });
  assert.equal((await order(pharmacy, [[medicine, 1]])).body.isLocked, true);
  await setStatus(pharmacy, id, 'cancelled');
  assert.deepEqual(await pharmacyNow(pharmacy), { due: 0, locked: false });
});

test('the store settings of a pharmacy are respected', async () => {
  const closed = await app.addPharmacy({ settings: { storeOpen: false } });
  assert.equal((await order(closed, [[await addMedicine(closed), 1]])).body.storeClosed, true);

  const strict = await app.addPharmacy({ settings: { minOrderValue: 500, enforcePrescription: true } });
  const medicine = await addMedicine(strict, { prescription_required: true });
  assert.equal((await order(strict, [[medicine, 1]])).body.code, 'BELOW_MINIMUM');
  const { id } = (await order(strict, [[medicine, 5]])).body;
  assert.equal((await setStatus(strict, id, 'dispatched')).status, 409);
});

test('a deleted medicine leaves the shop but stays in old orders', async () => {
  const pharmacy = await app.addPharmacy();
  const medicine = await addMedicine(pharmacy);
  const { id } = (await order(pharmacy, [[medicine, 1]])).body;
  assert.equal((await app.call(pharmacy, 'DELETE', `/api/pharmacy/medicines/${medicine.id}`)).status, 200);
  for (const [account, route] of [[farmer, '/api/medicines'], [pharmacy, '/api/pharmacy/medicines']]) {
    const { status, body } = await app.call(account, 'GET', route);
    assert.equal(status, 200);
    assert.ok(!body.some((item) => item.id === medicine.id), route);
  }
  assert.equal((await order(pharmacy, [[medicine, 1]])).body.code, 'UNAVAILABLE');
  assert.equal((await app.call(pharmacy, 'GET', `/api/pharmacy/orders/${id}/items`)).body[0].name, medicine.name);
});
