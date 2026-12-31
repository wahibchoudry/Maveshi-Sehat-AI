const path = require('node:path');
const { cert, initializeApp } = require('firebase-admin/app');
const { getMessaging } = require('firebase-admin/messaging');

const CALL_RINGS_FOR_MS = 35 * 1000;

// Android channels created by the app. Anything else uses the general one.
const CHANNELS = {
  heat_alert: 'maveshi_heat_alerts',
  consultation: 'maveshi_consultations',
  vaccination: 'maveshi_consultations',
  chat: 'maveshi_messages',
  prescription: 'maveshi_messages',
  call: 'maveshi_calls'
};

// Where a tap leads when the notification does not say
const SCREENS = { heat_alert: 'HeatAlert', consultation: 'MyConsultations' };

const GONE_TOKENS = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token'
]);

const readServiceAccount = () => {
  const { FIREBASE_SERVICE_ACCOUNT_JSON: json, FIREBASE_SERVICE_ACCOUNT_PATH: file } = process.env;
  if (json) return JSON.parse(json);
  return file ? require(path.resolve(file)) : null;
};

const connect = () => {
  try {
    const account = readServiceAccount();
    if (!account) {
      console.warn('⚠️ Push notifications are off: FIREBASE_SERVICE_ACCOUNT_JSON is not set.');
      return null;
    }
    const messaging = getMessaging(initializeApp({ credential: cert(account) }));
    console.log('🔥 Push notifications are on.');
    return messaging;
  } catch {
    // The error text can contain part of the key
    console.error('❌ Push notifications are off: the Firebase service account is not valid.');
    return null;
  }
};

const messaging = connect();

/** Whether this server can reach phones that do not have the app open. */
const isPushEnabled = () => messaging !== null;

// Firebase accepts only text here
const asText = (values) => Object.fromEntries(
  Object.entries(values).filter(([, value]) => value !== null && value !== undefined).map(([key, value]) => [key, String(value)])
);

/** One push message for one phone, in the language of the app on it. */
const buildMessage = ({ fcm_token: token, language, rings_calls: ringsCalls }, notification) => {
  const { id, type, data } = notification;
  const text = (field) => (language === 'Urdu' && notification[`${field}_ur`]) || notification[`${field}_en`] || '';
  const values = { targetScreen: SCREENS[type] || 'Notifications', ...data, notificationId: id, type };
  if (ringsCalls && data?.callId) {
    // The app shows a ringing call itself (IncomingCallReceiver.kt), so Android must not show anything
    return { token, data: asText({ ...values, type: 'incoming_call' }), android: { priority: 'high', ttl: CALL_RINGS_FOR_MS } };
  }
  return {
    token,
    notification: { title: text('title'), body: text('message') },
    data: asText(values),
    android: {
      priority: 'high', // Wakes a sleeping phone
      // A call that is delivered late has already stopped ringing
      ...(type === 'call' && { ttl: CALL_RINGS_FOR_MS }),
      notification: {
        channelId: CHANNELS[type] || 'maveshi_general',
        tag: String(id), // The same notification is never shown twice
        sound: 'default',
        priority: 'max'
      }
    }
  };
};

/** Sends a stored notification to all phones the user is signed in on. */
const sendPush = async (pool, userId, notification) => {
  if (!messaging) return;
  try {
    const { rows: phones } = await pool.query('SELECT fcm_token, language, rings_calls FROM user_push_tokens WHERE user_id = $1', [userId]);
    if (phones.length === 0) {
      console.log(`Push ${notification.id} (${notification.type}): user ${userId} has no registered phone.`);
      return;
    }

    const { responses, successCount } = await messaging.sendEach(phones.map((phone) => buildMessage(phone, notification)));
    console.log(`Push ${notification.id} (${notification.type}): Firebase accepted ${successCount} of ${phones.length} for user ${userId}.`);
    const gone = [];
    responses.forEach(({ error }, index) => {
      if (!error) return;
      if (GONE_TOKENS.has(error.code)) gone.push(phones[index].fcm_token);
      else console.error('Push notification failed:', error.code);
    });
    if (gone.length > 0) await pool.query('DELETE FROM user_push_tokens WHERE fcm_token = ANY($1)', [gone]);
  } catch (err) {
    console.error('Push notification failed:', err.code || err.message);
  }
};

/** Stops the ringing on the user's phones when a call was answered elsewhere, declined or given up. */
const sendCallOver = async (pool, userId, { conversationId, timestamp }) => {
  if (!messaging) return;
  try {
    const { rows: phones } = await pool.query('SELECT fcm_token FROM user_push_tokens WHERE user_id = $1 AND rings_calls', [userId]);
    if (phones.length === 0) return;
    await messaging.sendEach(phones.map(({ fcm_token: token }) => ({
      token,
      data: asText({ type: 'call_over', conversationId, callId: timestamp }),
      android: { priority: 'high', ttl: CALL_RINGS_FOR_MS }
    })));
  } catch (err) {
    console.error('Could not stop the ringing:', err.code || err.message);
  }
};

module.exports = { buildMessage, isPushEnabled, sendCallOver, sendPush };
