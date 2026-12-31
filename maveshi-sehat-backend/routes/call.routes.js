const express = require('express');
const router = express.Router();
const { createHmac } = require('crypto');
const { RtcTokenBuilder, RtcRole } = require('agora-token');
const { requireUser, findOwnConversation } = require('../middleware/auth');
const { relayCallEvent } = require('../services/callService');
const { isChatOpen } = require('../services/consultationService');

const AGORA_APP_ID = process.env.AGORA_APP_ID || '6756f1bffa824551b8db9a0e87037f91';
const TOKEN_SECONDS = 60 * 60;

module.exports = (pool, io) => {
  // Room name and token for a video call, given only to the two people in the conversation
  router.post('/api/calls/token', requireUser, async (req, res) => {
    try {
      const conversation = await findOwnConversation(pool, req.user, req.body?.conversationId);
      if (!conversation) return res.status(404).json({ error: 'Conversation not found' });
      if (!(await isChatOpen(pool, conversation.id, req.user))) {
        return res.status(409).json({ error: 'This consultation is not open for calls.' });
      }

      const certificate = (process.env.AGORA_APP_CERTIFICATE || '').trim();
      if (!certificate) {
        // Tokens are not set up yet: use the room name that already installed apps join
        return res.json({ appId: AGORA_APP_ID, channel: `maveshi_conv_${conversation.id}`, token: '' });
      }

      const channel = `call_${createHmac('sha256', process.env.JWT_SECRET).update(`video-call:${conversation.id}`).digest('hex').slice(0, 40)}`;
      const token = RtcTokenBuilder.buildTokenWithUid(
        AGORA_APP_ID, certificate, channel, 0, RtcRole.PUBLISHER, TOKEN_SECONDS, TOKEN_SECONDS
      );
      if (!token) throw new Error('AGORA_APP_ID or AGORA_APP_CERTIFICATE is not valid');
      res.json({ appId: AGORA_APP_ID, channel, token });
    } catch (err) {
      console.error('Call token error:', err.message);
      res.status(500).json({ error: 'Could not start the video call.' });
    }
  });

  // Declined on the lock screen, where the app itself is not running and has no socket
  router.post('/api/calls/reject', requireUser, async (req, res) => {
    try {
      const conversation = await findOwnConversation(pool, req.user, req.body?.conversationId);
      if (!conversation) return res.status(404).json({ error: 'Conversation not found' });
      await relayCallEvent({ pool, io, sender: io, user: req.user, conversation, event: 'call_rejected', reason: 'declined' });
      res.json({ success: true });
    } catch (err) {
      console.error('Call reject error:', err.message);
      res.status(500).json({ error: 'Could not decline the call.' });
    }
  });

  return router;
};
