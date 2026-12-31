const { replaceNotification, sendNotification } = require('./notificationService');
const { sendCallOver } = require('./pushService');
const { isChatOpen } = require('./consultationService');
const { doctorName } = require('../utils/personName');

// The app stops calling after 35 seconds without an answer
const RINGING_MS = 35 * 1000;
// Covers a caller who lost their connection and never said that they gave up
const GIVE_UP_MS = RINGING_MS + 5000;

// Calls nobody has answered yet: conversation id -> { recipientId, call, notification, timer }
const ringingCalls = new Map();

const incomingText = ({ callerName, isVideo }) => (isVideo ? {
  title_en: `Incoming Video Call from ${callerName}`,
  title_ur: `${callerName} کی طرف سے ویڈیو کال`,
  message_en: `${callerName} is calling for a live video consultation.`,
  message_ur: `${callerName} لائیو ویڈیو مشاورت کے لیے کال کر رہے ہیں۔`
} : {
  title_en: `Incoming Voice Call from ${callerName}`,
  title_ur: `${callerName} کی طرف سے وائس کال`,
  message_en: `${callerName} is calling for a voice consultation.`,
  message_ur: `${callerName} وائس مشاورت کے لیے کال کر رہے ہیں۔`
});

const missedText = ({ callerName, isVideo }) => ({
  title_en: isVideo ? 'Missed video call' : 'Missed voice call',
  title_ur: isVideo ? 'مسڈ ویڈیو کال' : 'مسڈ وائس کال',
  message_en: `${callerName} called you. Tap to open the chat.`,
  message_ur: `${callerName} نے آپ کو کال کی تھی۔ چیٹ کھولنے کے لیے دبائیں۔`
});

/** Stops the ringing on every phone of the person called. */
const stopRinging = async (pool, io, conversationId, { missed }) => {
  const ringing = ringingCalls.get(conversationId);
  if (!ringing) return;
  ringingCalls.delete(conversationId);
  clearTimeout(ringing.timer);

  const { recipientId, call } = ringing;
  const notification = await ringing.notification; // Never overtakes the message that starts the ringing
  if (!notification || notification.muted) return;
  await sendCallOver(pool, recipientId, call);
  if (missed) await replaceNotification({ pool, io, notification, ...missedText(call) });
};

/** Rings the other person in the conversation. `sender` is the caller's socket. */
const startCall = async ({ pool, io, sender, user, conversation, isVideo }) => {
  const recipientId = Number(Number(conversation.farmer_id) === Number(user.id) ? conversation.vet_id : conversation.farmer_id);
  if (!recipientId || recipientId === Number(user.id)) return;
  if (!(await isChatOpen(pool, conversation.id, user))) return;
  await stopRinging(pool, io, conversation.id, { missed: false });

  const isVet = Number(conversation.vet_id) === Number(user.id);
  const call = {
    conversationId: conversation.id,
    callerId: user.id,
    callerName: isVet ? doctorName(user.full_name) : user.full_name,
    callerRole: isVet ? 'vet' : 'farmer',
    isVideo,
    timestamp: Date.now()
  };
  const timer = setTimeout(() => {
    stopRinging(pool, io, conversation.id, { missed: true })
      .catch((err) => console.error('Error ending an unanswered call:', err.message));
  }, GIVE_UP_MS);
  const ringing = { recipientId, call, timer };
  ringingCalls.set(conversation.id, ringing);
  sender.to(String(conversation.id)).to(`user_${recipientId}`).emit('incoming_call', call);

  const { timestamp, ...details } = call;
  ringing.notification = sendNotification({
    pool,
    io,
    userId: recipientId,
    type: 'call',
    ...incomingText(call),
    data: { ...details, callId: timestamp, targetScreen: 'Chat' }
  });
  await ringing.notification;
};

/**
 * Tells everyone in the call that it was accepted, rejected or ended. One emit to several rooms reaches each
 * connection once, and the other phones of the same person stop ringing too. `sender` is a socket, or `io`.
 */
const relayCallEvent = async ({ pool, io, sender, user, conversation, event, reason, duration }) => {
  sender
    .to(String(conversation.id))
    .to(`user_${conversation.farmer_id}`)
    .to(`user_${conversation.vet_id}`)
    .emit(event, {
      conversationId: conversation.id,
      byUserId: user.id,
      reason: String(reason || '').slice(0, 30),
      duration: Number(duration) || 0
    });
  const gaveUp = Number(ringingCalls.get(conversation.id)?.call.callerId) === Number(user.id);
  await stopRinging(pool, io, conversation.id, { missed: event === 'call_ended' && gaveUp });
};

/** The call that is ringing for this user right now, for a phone that connects late. */
const findRingingCall = (userId) => [...ringingCalls.values()].find(({ recipientId, call }) => (
  recipientId === Number(userId) && Date.now() - call.timestamp <= RINGING_MS
))?.call;

module.exports = { findRingingCall, relayCallEvent, startCall };
