const express = require('express');
const safepay = require('../services/safepayService');
const { toView, refreshPayment, refreshRecentPayments, startSubscriptionPayment } = require('../services/paymentService');
const { PLANS, DEFAULT_PLAN, findPlan, findPurchaseProblem } = require('../services/subscriptionService');
const { requireUser } = require('../middleware/auth');
const { paymentLimit } = require('../utils/rateLimits');
const { normalizePhoneNumber } = require('../utils/phone');

const router = express.Router();

/** A Pakistani mobile number (the Raast ID) or an IBAN, otherwise null. */
const readPayer = (value) => {
  const text = String(value || '').replace(/[\s-]/g, '').toUpperCase();
  if (/^PK\d{2}[A-Z]{4}[A-Z0-9]{16}$/.test(text)) return { kind: 'IBAN', identifier: text };
  const phone = normalizePhoneNumber(text);
  return /^03\d{9}$/.test(phone) ? { kind: 'RAAST_ID', identifier: phone } : null;
};

const returnPage = (cancelled) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Maveshi Sehat</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Naskh+Arabic&display=swap">
<style>body{font-family:system-ui,sans-serif;margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f8fafc;color:#0f172a}
main{text-align:center;padding:24px;max-width:360px}h1{font-size:20px;margin:0 0 8px}p{margin:0 0 8px;line-height:1.6;color:#475569}
[lang=ur]{font-family:"Noto Naskh Arabic",sans-serif;line-height:1.8}
a{display:inline-block;margin-top:16px;padding:14px 24px;border-radius:10px;background:#059669;color:#fff;text-decoration:none;font-weight:600}</style></head>
<body><main><h1>${cancelled ? 'Payment cancelled' : 'Thank you'}</h1>
<p>${cancelled ? 'No money was taken.' : 'Go back to the app to see your payment.'}</p>
<p dir="rtl" lang="ur">${cancelled ? 'ادائیگی منسوخ ہو گئی۔ کوئی رقم نہیں کاٹی گئی۔' : 'اپنی ادائیگی دیکھنے کے لیے ایپ پر واپس جائیں۔'}</p>
<a href="maveshisehat://payment">Back to Maveshi Sehat</a></main></body></html>`;

module.exports = (pool, io) => {
  router.get('/api/payments/options', requireUser, async (req, res) => {
    if (safepay.isConfigured) {
      await refreshRecentPayments(pool, io, req.user.id).catch((err) => console.error('Payment refresh error:', err.message));
    }
    res.json({
      available: safepay.isConfigured,
      testMode: safepay.isTestMode,
      plans: Object.entries(PLANS).map(([id, { price, days }]) => ({ id, price, days })),
      amount: PLANS[DEFAULT_PLAN].price // For installed older apps, which only know the monthly plan
    });
  });

  router.post('/api/payments/subscription', requireUser, paymentLimit, async (req, res) => {
    const { method, account, plan: planId } = req.body || {};
    const plan = findPlan(planId);
    if (!safepay.isConfigured) return res.status(503).json({ error: 'Online payment is not available right now.' });
    if (!plan) return res.status(400).json({ error: 'Please choose a plan.' });
    if (method !== 'wallet' && method !== 'card') return res.status(400).json({ error: 'Please choose how to pay.' });
    const payer = method === 'wallet' ? readPayer(account) : null;
    if (method === 'wallet' && !payer) {
      return res.status(400).json({ error: 'Please enter a valid mobile number or IBAN.' });
    }

    try {
      // A payment made a moment ago may have started the plan without us knowing yet
      await refreshRecentPayments(pool, io, req.user.id);
      const problem = await findPurchaseProblem(pool, req.user.id, plan);
      if (problem) return res.status(409).json({ error: problem });
      const payment = await startSubscriptionPayment(
        pool, req.user.id, plan, method, payer, `${req.protocol}://${req.get('host')}/payments/return`
      );
      if (payment.unavailable) {
        return res.status(409).json({ error: 'This way of paying is not available right now. Please choose the other one.' });
      }
      res.status(201).json(payment);
    } catch (err) {
      console.error('Start payment error:', err.message);
      res.status(502).json({ error: 'The payment could not be started. Please try again.' });
    }
  });

  // Safepay calls this; what it says is then checked with Safepay itself
  router.post('/api/payments/webhook', async (req, res) => {
    if (!safepay.isGenuineWebhook(req.rawBody, req.body, req.get('x-sfpy-signature'))) {
      return res.status(400).json({ error: 'Invalid signature.' });
    }
    try {
      const { rows } = await pool.query('SELECT * FROM payments WHERE tracker = $1', [String(req.body.data?.tracker || '')]);
      if (rows[0]) await refreshPayment(pool, io, rows[0]);
      res.json({ received: true });
    } catch (err) {
      console.error('Payment webhook error:', err.message);
      res.status(500).json({ error: 'Please send this again.' });
    }
  });

  // Where Safepay's page sends the browser afterwards. It decides nothing.
  router.get('/payments/return', (req, res) => res.type('html').send(returnPage(Boolean(req.query.cancelled))));

  router.get('/api/payments/:id', requireUser, async (req, res) => {
    try {
      const { rows } = await pool.query(
        'SELECT * FROM payments WHERE id = $1 AND user_id = $2',
        [Number.parseInt(req.params.id, 10) || 0, req.user.id]
      );
      if (!rows[0]) return res.status(404).json({ error: 'Payment not found.' });
      res.json(toView(await refreshPayment(pool, io, rows[0])));
    } catch (err) {
      console.error('Payment status error:', err.message);
      res.status(502).json({ error: 'The payment could not be checked. Please try again.' });
    }
  });

  return router;
};
