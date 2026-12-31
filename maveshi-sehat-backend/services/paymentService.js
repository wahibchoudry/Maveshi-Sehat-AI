const safepay = require('./safepayService');
const { findPlan, activateSubscription } = require('./subscriptionService');
const { sendNotification } = require('./notificationService');
const { withTransaction } = require('../utils/transaction');
const { notifyAdmin } = require('../utils/routeHelpers');

/** Online payments. Safepay is asked before anything is unlocked; neither the app nor a webhook is taken at its word. */

const toView = (payment) => ({
  id: payment.id,
  method: payment.method,
  status: payment.status,
  amount: Number(payment.amount),
  expiresAt: payment.expires_at
});

const setStatus = async (pool, payment, status) => {
  const { rows } = await pool.query(
    "UPDATE payments SET status = $1 WHERE id = $2 AND status <> 'paid' RETURNING *",
    [status, payment.id]
  );
  return rows[0] || payment;
};

/** Records the payment and starts the plan. Only the first caller does it, however many arrive together. */
const completePayment = async (pool, io, payment) => {
  const result = await withTransaction(pool, async (client) => {
    const { rows } = await client.query(
      "UPDATE payments SET status = 'paid', paid_at = CURRENT_TIMESTAMP WHERE id = $1 AND status <> 'paid' RETURNING *",
      [payment.id]
    );
    if (!rows[0]) return null;
    return { payment: rows[0], user: await activateSubscription(client, payment.user_id, payment.plan) };
  });
  if (!result) return { ...payment, status: 'paid' };

  const { user } = result;
  const { days, name_en, name_ur } = findPlan(payment.plan);
  const price = Number(payment.amount);
  if (io) {
    io.to(`user_${payment.user_id}`).emit('subscription_status_updated', {
      userId: payment.user_id, status: user.subscription_status, expiresAt: user.subscription_expires_at
    });
  }
  // The money is in and the plan is on: a failed message must not undo either
  await Promise.allSettled([
    sendNotification({
      pool, io,
      userId: payment.user_id,
      type: 'subscription_approved',
      title_en: 'Payment received',
      title_ur: 'ادائیگی موصول ہو گئی',
      message_en: `Your payment of Rs. ${price} was received. ${name_en} is on: unlimited disease scans for ${days} days.`,
      message_ur: `آپ کی ${price} روپے کی ادائیگی موصول ہو گئی۔ ${name_ur} فعال ہے: ${days} دن کے لیے لامحدود بیماری اسکین۔`,
      data: { targetScreen: 'Subscription' }
    }),
    notifyAdmin(
      pool,
      'subscription_payment',
      `${user.full_name} paid Rs. ${price} online for ${name_en}${safepay.isTestMode ? ' (test payment)' : ''}. The subscription started automatically.`,
      `${user.full_name} نے ${name_ur} کے لیے ${price} روپے آن لائن ادا کیے${safepay.isTestMode ? ' (آزمائشی ادائیگی)' : ''}۔ رکنیت خود بخود شروع ہو گئی۔`
    )
  ]);
  return result.payment;
};

/** Brings a payment up to date with Safepay. */
const refreshPayment = async (pool, io, payment) => {
  if (payment.status === 'paid' || payment.environment !== safepay.environment) return payment;
  const found = await safepay.fetchPayment(payment.tracker);
  if (found.status === 'paid') {
    if (found.currency !== 'PKR' || found.amount !== Number(payment.amount)) {
      console.error(`Payment ${payment.id}: Safepay reports ${found.currency} ${found.amount}, expected PKR ${payment.amount}`);
      return payment;
    }
    return completePayment(pool, io, payment);
  }
  if (found.status !== 'pending') return setStatus(pool, payment, found.status);
  if (payment.expires_at && new Date(payment.expires_at) < new Date()) return setStatus(pool, payment, 'expired');
  return payment;
};

/** For someone who paid and closed the app before it could check: looks again at their recent payments. */
const refreshRecentPayments = async (pool, io, userId) => {
  const { rows } = await pool.query(
    `SELECT * FROM payments WHERE user_id = $1 AND status = 'pending' AND created_at > LOCALTIMESTAMP - INTERVAL '1 day'
     ORDER BY id DESC LIMIT 3`,
    [userId]
  );
  await Promise.allSettled(rows.map((payment) => refreshPayment(pool, io, payment)));
};

const startSubscriptionPayment = async (pool, userId, plan, method, payer, returnUrl) => {
  const intent = method === 'card' ? 'CYBERSOURCE' : 'RAAST';
  const { tracker, enabled } = await safepay.createTracker(intent, plan.price, `subscription-${userId}`);
  if (!enabled) return { unavailable: true };

  const { rows } = await pool.query(
    `INSERT INTO payments (user_id, purpose, plan, method, amount, tracker, environment)
     VALUES ($1, 'subscription', $2, $3, $4, $5, $6) RETURNING *`,
    [userId, plan.id, method, plan.price, tracker, safepay.environment]
  );
  const payment = rows[0];
  const token = await safepay.createToken();
  if (method === 'card') return { ...toView(payment), checkoutUrl: safepay.checkoutUrl(tracker, token, returnUrl) };

  try {
    const expiresAt = await safepay.requestWalletPayment(tracker, token, payer);
    const saved = await pool.query('UPDATE payments SET expires_at = $1 WHERE id = $2 RETURNING *', [expiresAt, payment.id]);
    return toView(saved.rows[0]);
  } catch (err) {
    await setStatus(pool, payment, 'failed');
    throw err;
  }
};

module.exports = { toView, refreshPayment, refreshRecentPayments, startSubscriptionPayment };
