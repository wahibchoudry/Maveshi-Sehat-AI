const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, until } = require('./helpers/server');

let app;
before(async () => { app = await startServer(); });
after(() => app?.stop());

const phones = (user) => ({ rings: `rings-${user.id}`, older: `older-${user.id}` });
const register = (user, fcmToken, ringsCalls) => app.call(user, 'POST', '/api/notifications/register-token', { fcmToken, language: 'English', ringsCalls });

/** A vet and a farmer with an open chat. The farmer has a phone with the current app and one with an older app. */
const setUp = async () => {
  const [farmer, vet] = [await app.addUser('farmer'), await app.addUser('vet')];
  const { conversationId } = await app.openCase(farmer, vet);
  await register(farmer, phones(farmer).rings, true);
  await register(farmer, phones(farmer).older);
  const [farmerSocket, vetSocket] = [await app.socket(farmer), await app.socket(vet)];
  return { farmer, vet, conversationId, farmerSocket, vetSocket };
};
const pushTo = (token, type) => app.pushes.find((push) => push.token === token && push.data.type === type);
const lastNotification = ({ id }) => app.row('SELECT * FROM user_notifications WHERE user_id = $1 ORDER BY id DESC LIMIT 1', [id]);
const missedCall = (user) => until(async () => {
  const row = await lastNotification(user);
  return /^Missed/.test(row?.title_en) && row;
}, 'the missed call');
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

test('a call rings on the open app, on a locked phone and on a phone that connects late', async () => {
  const { farmer, vet, conversationId, farmerSocket, vetSocket } = await setUp();
  vetSocket.emit('call_user', { conversationId, isVideo: true });

  const ringing = await until(() => farmerSocket.find('incoming_call'), 'the open app rings');
  assert.equal(ringing.callerName, `Dr. ${vet.full_name}`);
  const push = await until(() => pushTo(phones(farmer).rings, 'incoming_call'), 'the push to the current app');
  assert.equal(push.notification, undefined, 'the app shows the call, not Android');
  assert.equal(push.data.isVideo, 'true');
  const older = await until(() => pushTo(phones(farmer).older, 'call'), 'the push to the older app');
  assert.match(older.notification.title, /^Incoming Video Call/);

  const late = await app.socket(farmer);
  await until(() => late.find('incoming_call'), 'the late phone rings');
});

test('declining on the lock screen stops the call without a missed call', async () => {
  const { farmer, conversationId, farmerSocket, vetSocket } = await setUp();
  vetSocket.emit('call_user', { conversationId });
  await until(() => pushTo(phones(farmer).rings, 'incoming_call'), 'the phone rings');
  assert.equal((await app.call(farmer, 'POST', '/api/calls/reject', { conversationId: String(conversationId) })).status, 200);
  assert.equal((await until(() => vetSocket.find('call_rejected'), 'the vet is told')).reason, 'declined');
  await until(() => pushTo(phones(farmer).rings, 'call_over'), 'the ringing stops');
  await pause(200);
  assert.match((await lastNotification(farmer)).title_en, /^Incoming/);
  assert.ok(farmerSocket.find('incoming_call'));
});

test('an accepted call stops ringing on the other phones', async () => {
  const { farmer, conversationId, farmerSocket, vetSocket } = await setUp();
  const second = await app.socket(farmer);
  vetSocket.emit('call_user', { conversationId });
  await until(() => second.find('incoming_call'), 'both phones ring');
  farmerSocket.emit('accept_call', { conversationId });
  await until(() => vetSocket.find('call_accepted'), 'the vet is told');
  await until(() => second.find('call_accepted'), 'the second phone is told');
  await until(() => pushTo(phones(farmer).rings, 'call_over'), 'a locked phone stops too');
  vetSocket.emit('end_call', { conversationId, duration: 5 });
  await until(() => farmerSocket.find('call_ended'), 'hanging up');
  await pause(200);
  assert.match((await lastNotification(farmer)).title_en, /^Incoming/, 'not a missed call');
});

test('a call nobody answers becomes one missed call', async () => {
  const { farmer, conversationId, vetSocket } = await setUp();
  vetSocket.emit('call_user', { conversationId, isVideo: false });
  await until(() => pushTo(phones(farmer).rings, 'incoming_call'), 'the phone rings');
  vetSocket.emit('end_call', { conversationId, reason: 'timeout' });
  assert.equal((await missedCall(farmer)).title_en, 'Missed voice call');
  const calls = await app.rows("SELECT id FROM user_notifications WHERE user_id = $1 AND type = 'call'", [farmer.id]);
  assert.equal(calls.length, 1);
});

test('the ringing also ends when the caller loses the connection', async () => {
  const { farmer, conversationId, vetSocket } = await setUp();
  vetSocket.emit('call_user', { conversationId });
  await until(() => pushTo(phones(farmer).rings, 'incoming_call'), 'the phone rings');
  vetSocket.close();
  await missedCall(farmer);
});

test('strangers cannot call, decline or join, and a closed case takes no calls', async () => {
  const { farmer, vet, conversationId, farmerSocket, vetSocket } = await setUp();
  const stranger = await app.addUser('farmer');
  const token = (user) => app.call(user, 'POST', '/api/calls/token', { conversationId });
  (await app.socket(stranger)).emit('call_user', { conversationId });
  assert.equal((await app.call(stranger, 'POST', '/api/calls/reject', { conversationId })).status, 404);
  assert.equal((await token(stranger)).status, 404);
  const [mine, theirs] = [await token(farmer), await token(vet)];
  assert.ok(mine.body.token);
  assert.equal(mine.body.channel, theirs.body.channel);

  await app.call(vet, 'PUT', '/api/chat/conversation/resolve', { conversationId, outcome: 'improving', dischargeNotes: 'All well.' });
  assert.equal((await token(farmer)).status, 409);
  farmerSocket.emit('call_user', { conversationId });
  await pause(300);
  assert.equal(farmerSocket.find('incoming_call'), undefined);
  assert.equal(vetSocket.find('incoming_call'), undefined);
});

test('nothing rings for someone who turned notifications off, but the call is listed', async () => {
  const { farmer, conversationId, farmerSocket, vetSocket } = await setUp();
  assert.equal((await app.call(farmer, 'PUT', '/api/notifications/preferences', { enabled: false })).status, 200);
  vetSocket.emit('call_user', { conversationId });
  await until(async () => /^Incoming/.test((await lastNotification(farmer))?.title_en), 'the entry in the list');
  await until(() => farmerSocket.find('incoming_call'), 'the open app');
  await pause(200);
  assert.equal(pushTo(phones(farmer).rings, 'incoming_call'), undefined);
});
