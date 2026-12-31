const { findRingingCall, relayCallEvent, startCall } = require('./callService');
const { ConsultationError, sendChatMessage } = require('./consultationService');
const {
  resolveToken, isAdminRole, findOwnConversation
} = require('../middleware/auth');

module.exports = (io, pool) => {
  io.use(async (socket, next) => {
    try {
      const identity = await resolveToken(pool, socket.handshake.auth?.token || '');
      if (!identity?.user) return next(new Error('unauthorized'));
      socket.data.user = identity.user;
      next();
    } catch (err) {
      console.error('Socket authentication error:', err.message);
      next(new Error('server_error'));
    }
  });

  io.on('connection', (socket) => {
    const { user } = socket.data;
    console.log('🔌 User connected to WebSocket:', socket.id);

    // Personal rooms come from the token, so clients never choose which user they listen as
    socket.join(`user_${user.id}`);
    if (isAdminRole(user.role)) socket.join('admins');

    socket.on('join_room', async (conversationId) => {
      try {
        if (await findOwnConversation(pool, user, conversationId)) {
          socket.join(String(conversationId));
        }
      } catch (err) {
        console.error('Error joining conversation room:', err.message);
      }
    });

    socket.on('send_message', async (data) => {
      try {
        await sendChatMessage({ pool, io, user, data });
      } catch (err) {
        if (err instanceof ConsultationError) socket.emit('message_rejected', { error: err.message, code: err.code });
        else console.error('Socket error sending message:', err.message);
      }
    });

    // --- Voice and video consultation calls ---
    const onCallEvent = (event, handler) => socket.on(event, async (data) => {
      try {
        const conversation = await findOwnConversation(pool, user, data?.conversationId);
        if (conversation) await handler(conversation, data);
      } catch (err) {
        console.error(`Error handling ${event} socket event:`, err.message);
      }
    });

    onCallEvent('call_user', (conversation, data) => (
      startCall({ pool, io, sender: socket, user, conversation, isVideo: data.isVideo !== false })
    ));

    const relay = (event, relayedAs) => onCallEvent(event, (conversation, { reason, duration }) => (
      relayCallEvent({ pool, io, sender: socket, user, conversation, event: relayedAs, reason, duration })
    ));
    relay('accept_call', 'call_accepted');
    relay('reject_call', 'call_rejected');
    relay('end_call', 'call_ended');

    // Someone who opens the app from the call notification still gets the ringing call
    const ringingCall = findRingingCall(user.id);
    if (ringingCall) socket.emit('incoming_call', ringingCall);

    socket.on('disconnect', () => {
      console.log('❌ User disconnected:', socket.id);
    });
  });
};
