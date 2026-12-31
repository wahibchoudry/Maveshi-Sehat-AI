const express = require('express');
const { requireUser, findOwnConversation } = require('../middleware/auth');
const {
  VaccinationError, listVaccinations, addVaccination, completeVaccination, removeVaccination, listAnimals
} = require('../services/vaccinationService');

const router = express.Router();

module.exports = (pool) => {
  /** Runs a handler and answers known problems with their own message. */
  const handle = (fallback, work) => async (req, res) => {
    try {
      await work(req, res);
    } catch (err) {
      if (err instanceof VaccinationError) return res.status(err.status).json({ error: err.message });
      console.error(`${fallback}:`, err.message);
      res.status(500).json({ error: fallback });
    }
  };
  const idOf = (req) => Number.parseInt(req.params.id, 10) || 0;

  router.get('/api/farmer/vaccinations', requireUser, handle('Failed to load the vaccinations.', async (req, res) => {
    res.json(await listVaccinations(pool, req.user.id));
  }));

  router.post('/api/farmer/vaccinations', requireUser, handle('Failed to save the vaccination.', async (req, res) => {
    const ids = await addVaccination(pool, req.user.id, req.body || {});
    res.status(201).json({ success: true, ids });
  }));

  router.put('/api/farmer/vaccinations/:id/complete', requireUser, handle('Failed to save the vaccination.', async (req, res) => {
    await completeVaccination(pool, req.user.id, idOf(req), req.body || {});
    res.json({ success: true });
  }));

  router.delete('/api/farmer/vaccinations/:id', requireUser, handle('Failed to remove the vaccination.', async (req, res) => {
    await removeVaccination(pool, req.user.id, idOf(req));
    res.json({ success: true });
  }));

  // Animals to choose from: the caller's own, or in a conversation those of its farmer
  router.get('/api/vaccinations/animals', requireUser, handle('Failed to load the animals.', async (req, res) => {
    let farmerId = req.user.id;
    if (req.query.conversationId) {
      const conversation = await findOwnConversation(pool, req.user, req.query.conversationId);
      if (!conversation) return res.status(404).json({ error: 'Conversation not found' });
      farmerId = conversation.farmer_id;
    }
    res.json(await listAnimals(pool, farmerId));
  }));

  return router;
};
