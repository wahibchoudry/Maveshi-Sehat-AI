const express = require('express');
const { requireUser } = require('../middleware/auth');
const { VetAccessError, getSides, applyAsVet, openFarmerSide } = require('../services/vetAccess');

const router = express.Router();

module.exports = (pool) => {
  const handle = (work) => async (req, res) => {
    try {
      await work(req);
      res.json(await getSides(pool, req.user.id));
    } catch (err) {
      if (err instanceof VetAccessError) return res.status(err.status).json({ error: err.message });
      console.error('Account sides error:', err.message);
      res.status(500).json({ error: 'Something went wrong. Please try again.' });
    }
  };

  router.get('/api/account/sides', requireUser, handle(() => {}));
  router.post('/api/account/vet-application', requireUser, handle((req) => applyAsVet(pool, req.user, req.body || {})));
  router.post('/api/account/farmer-side', requireUser, handle((req) => openFarmerSide(pool, req.user.id)));

  return router;
};
