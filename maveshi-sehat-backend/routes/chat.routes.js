const express = require('express');
const router = express.Router();
const { requireVet, findOwnConversation, findOwnConsultation } = require('../middleware/auth');
const {
  sendChatMessage, markConversationRead, closeConsultation, sendConsultationError
} = require('../services/consultationService');

module.exports = (pool, io) => {
  // Adds what the chat screen shows about the two people
  const addPartyDetails = async (conv) => {
    const { rows } = await pool.query(
      'SELECT id, full_name, phone_number, specialization, consultation_mode FROM users WHERE id = ANY($1)',
      [[conv.vet_id, conv.farmer_id]]
    );
    const vet = rows.find((user) => user.id === conv.vet_id);
    const farmer = rows.find((user) => user.id === conv.farmer_id);
    conv.vet_name = vet?.full_name;
    conv.vet_specialization = vet?.specialization;
    conv.vet_phone = vet?.phone_number;
    conv.vet_consultation_mode = vet?.consultation_mode || 'Chat + Video';
    conv.farmer_name = farmer?.full_name;
    conv.farmer_phone = farmer?.phone_number;
  };

  // Create or Get Conversation
  router.post('/api/chat/conversation', async (req, res) => {
    try {
      const { conversationId, farmerId, farmerName, vetId, consultationId } = req.body;

      if (consultationId && !(await findOwnConsultation(pool, req.user, consultationId))) {
        return res.status(404).json({ error: 'Consultation not found' });
      }
      if (!consultationId && conversationId && !(await findOwnConversation(pool, req.user, conversationId))) {
        return res.status(404).json({ error: 'Conversation not found' });
      }

      // 1. If consultationId is passed, find or create the exact 1-to-1 conversation for this consultation (CHAT ISOLATION)
      if (consultationId) {
        let convRes = await pool.query('SELECT * FROM conversations WHERE consultation_id = $1 ORDER BY id DESC LIMIT 1', [consultationId]);
        if (convRes.rows.length === 0) {
          const cRow = await pool.query('SELECT farmer_id, vet_id FROM consultations WHERE id = $1', [consultationId]);
          if (cRow.rows.length > 0) {
            convRes = await pool.query(
              "INSERT INTO conversations (farmer_id, vet_id, consultation_id, status) VALUES ($1, $2, $3, 'active') RETURNING *",
              [cRow.rows[0].farmer_id, cRow.rows[0].vet_id, consultationId]
            );
          }
        }

        if (convRes.rows.length > 0) {
          const conv = { ...convRes.rows[0] };
          try {
            await addPartyDetails(conv);
            const consultRes = await pool.query('SELECT * FROM consultations WHERE id = $1', [consultationId]);
            conv.latest_consultation = consultRes.rows[0] || null;
          } catch (cErr) {
            console.warn('Could not query extra conversation details:', cErr.message);
          }
          return res.status(200).json(conv);
        }
      }

      // 2. If direct conversationId is passed, look it up immediately
      if (conversationId) {
        const convRes = await pool.query('SELECT * FROM conversations WHERE id = $1', [conversationId]);
        if (convRes.rows.length > 0) {
          const conv = { ...convRes.rows[0] };
          try {
            await addPartyDetails(conv);
            if (conv.consultation_id) {
              const consultRes = await pool.query('SELECT * FROM consultations WHERE id = $1', [conv.consultation_id]);
              conv.latest_consultation = consultRes.rows[0] || null;
            } else {
              const consultRes = await pool.query(
                'SELECT id, type, status, ai_record_data, reason, created_at FROM consultations WHERE farmer_id = $1 AND vet_id = $2 ORDER BY id DESC LIMIT 1',
                [conv.farmer_id, conv.vet_id]
              );
              conv.latest_consultation = consultRes.rows[0] || null;
            }
          } catch (cErr) {
            console.warn('Could not query extra conversation details:', cErr.message);
          }
          return res.status(200).json(conv);
        }
      }

      // 3. Otherwise open a conversation in which the caller is one of the two parties
      const callerIsVet = req.user.is_vet && (!vetId || Number(vetId) === req.user.id);
      let fId = callerIsVet ? farmerId : req.user.id;
      if (!fId && farmerName) {
        const farmerRes = await pool.query(
          "SELECT id FROM users WHERE (full_name ILIKE $1 OR phone_number ILIKE $1) AND role IN ('farmer', 'vet') AND id <> $2 LIMIT 1",
          [farmerName, req.user.id]
        );
        if (farmerRes.rows.length > 0) {
          fId = farmerRes.rows[0].id;
        }
      }

      if (!fId) {
        return res.status(400).json({ error: 'Valid farmerId or farmerName is required' });
      }

      const safeVetId = callerIsVet ? req.user.id : vetId;
      if (!safeVetId) {
        return res.status(400).json({ error: 'Valid vetId is required' });
      }
      if (Number(fId) === Number(safeVetId)) return res.status(400).json({ error: 'You cannot consult yourself.' });

      let convRes = await pool.query(
        'SELECT * FROM conversations WHERE farmer_id = $1 AND vet_id = $2 ORDER BY id DESC LIMIT 1',
        [fId, safeVetId]
      );

      if (convRes.rows.length === 0) {
        convRes = await pool.query(
          "INSERT INTO conversations (farmer_id, vet_id, status) VALUES ($1, $2, 'active') RETURNING *",
          [fId, safeVetId]
        );
      }

      const conv = { ...convRes.rows[0] };
      try {
        await addPartyDetails(conv);
        const consultRes = await pool.query(
          'SELECT id, type, status, ai_record_data, reason, created_at FROM consultations WHERE farmer_id = $1 AND vet_id = $2 ORDER BY id DESC LIMIT 1',
          [fId, safeVetId]
        );
        conv.latest_consultation = consultRes.rows[0] || null;
      } catch (cErr) {
        console.warn('Could not query latest consultation for conversation:', cErr.message);
      }

      res.status(200).json(conv);
    } catch (err) {
      console.error('Error creating conversation:', err.message);
      res.status(500).json({ error: 'Server error handling conversation' });
    }
  });

  // Send a chat message. Without a conversationId the request is for the AI chatbot, which shares this path.
  router.post('/api/chat/message', async (req, res, next) => {
    if (!req.body?.conversationId) return next();
    try {
      res.status(201).json(await sendChatMessage({ pool, io, user: req.user, data: req.body }));
    } catch (err) {
      sendConsultationError(res, err, 'Server error sending message');
    }
  });

  // The caller has seen the chat
  router.post('/api/chat/conversation/:id/read', async (req, res) => {
    try {
      const conversation = await findOwnConversation(pool, req.user, req.params.id);
      if (!conversation) return res.status(404).json({ error: 'Conversation not found' });
      await markConversationRead(pool, conversation, req.user);
      res.json({ success: true });
    } catch (err) {
      sendConsultationError(res, err, 'Could not mark the chat as read');
    }
  });

  // Get Messages for a Conversation or Consultation
  router.get('/api/chat/messages', async (req, res) => {
    try {
      const { conversationId, consultationId } = req.query;
      let targetConvId = conversationId;

      if (!targetConvId && consultationId) {
        const convLookup = await pool.query('SELECT id FROM conversations WHERE consultation_id = $1 ORDER BY id DESC LIMIT 1', [consultationId]);
        if (convLookup.rows.length > 0) {
          targetConvId = convLookup.rows[0].id;
        }
      }

      if (!targetConvId) {
        return res.status(400).json({ error: 'conversationId or consultationId is required' });
      }
      const conversation = await findOwnConversation(pool, req.user, targetConvId);
      if (!conversation) return res.status(404).json({ error: 'Conversation not found' });

      const messagesRes = await pool.query(
        'SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at ASC',
        [targetConvId]
      );
      await markConversationRead(pool, conversation, req.user);
      res.status(200).json(messagesRes.rows);
    } catch (err) {
      console.error('Error fetching messages:', err.message);
      res.status(500).json({ error: 'Server error fetching messages' });
    }
  });

  // Get All Conversations for a Vet
  router.get('/api/chat/conversations/vet', requireVet, async (req, res) => {
    try {
      const query = `
        SELECT c.*, u.full_name as farmer_name, u.district as farmer_district, u.phone_number as farmer_phone
        FROM conversations c
        JOIN users u ON c.farmer_id = u.id
        WHERE c.vet_id = $1
        ORDER BY c.created_at DESC
      `;

      const result = await pool.query(query, [req.user.id]);
      res.status(200).json(result.rows);
    } catch (err) {
      console.error('Error fetching vet conversations:', err.message);
      res.status(500).json({ error: 'Server error fetching conversations' });
    }
  });

  // The vet closes a case
  router.put('/api/chat/conversation/resolve', requireVet, async (req, res) => {
    try {
      const { conversationId, consultationId, outcome, dischargeNotes, followUpDays } = req.body || {};
      const consultation = await closeConsultation({
        pool, io, vet: req.user, consultationId, conversationId, outcome, notes: dischargeNotes, followUpDays
      });
      res.status(200).json({ success: true, consultation, allResolved: true });
    } catch (err) {
      sendConsultationError(res, err, 'Server error closing the consultation');
    }
  });

  // Submit Farmer Rating & Review for a Consultation
  router.post('/api/consultations/:id/rating', async (req, res) => {
    try {
      const { id } = req.params;
      const { rating, review } = req.body;

      const numRating = Number(rating);
      if (!numRating || numRating < 1 || numRating > 5) {
        return res.status(400).json({ error: 'Rating must be an integer between 1 and 5' });
      }

      // Update consultation record
      const consultRes = await pool.query(
        `UPDATE consultations
         SET rating = $1, review = $2, rating_date = CURRENT_TIMESTAMP
         WHERE id = $3 AND farmer_id = $4 AND status = 'completed'
         RETURNING vet_id`,
        [numRating, (review || '').trim(), id, req.user.id]
      );

      if (consultRes.rows.length === 0) {
        return res.status(404).json({ error: 'Consultation not found' });
      }

      const vetId = consultRes.rows[0].vet_id;
      if (vetId) {
        // Recalculate average rating and total reviews for the vet
        const stats = await pool.query(
          `SELECT AVG(rating)::numeric(3,2) as avg_rating, COUNT(rating) as total_reviews
           FROM consultations
           WHERE vet_id = $1 AND rating IS NOT NULL`,
          [vetId]
        );

        const newAvg = stats.rows[0]?.avg_rating || 5.0;
        const total = stats.rows[0]?.total_reviews || 1;

        await pool.query(
          `UPDATE users
           SET avg_rating = $1, total_reviews = $2
           WHERE id = $3`,
          [newAvg, total, vetId]
        );
      }

      res.status(200).json({
        success: true,
        message: 'Rating and review submitted successfully'
      });
    } catch (err) {
      console.error('Error submitting consultation rating:', err.message);
      res.status(500).json({ error: 'Server error saving rating' });
    }
  });

  return router;
};
