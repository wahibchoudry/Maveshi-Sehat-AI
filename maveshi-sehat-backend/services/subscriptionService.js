/** The plans a farmer can buy. The ids are stored with payments and requests, so they must not change. */
const PLANS = {
  monthly_300: { price: 300, days: 30, name_en: 'Monthly Pro', name_ur: 'ماہانہ پرو' },
  yearly_3000: { price: 3000, days: 365, name_en: 'Yearly Pro', name_ur: 'سالانہ پرو' }
};
const DEFAULT_PLAN = 'monthly_300';

/** The plan with this id, or undefined. Older apps send no id and mean the monthly plan. */
const findPlan = (id = DEFAULT_PLAN) => (typeof id === 'string' && Object.hasOwn(PLANS, id) ? { id, ...PLANS[id] } : undefined);

const RENEWAL_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

const isRunning = ({ subscription_status: status, subscription_expires_at: expiresAt }) =>
  status === 'lifetime' || (status === 'active' && (!expiresAt || new Date(expiresAt) > new Date()));

/** When a running plan can be bought again, or null if there is nothing to renew. */
const renewalDate = (user) =>
  (user.subscription_status === 'active' && user.subscription_expires_at && isRunning(user)
    ? new Date(new Date(user.subscription_expires_at).getTime() - RENEWAL_DAYS * DAY_MS)
    : null);

/** The ids of the plans this user can buy now. A running plan can only be changed for a longer one until it is nearly over. */
const buyablePlans = (user) => {
  const all = Object.keys(PLANS);
  if (!isRunning(user)) return all;
  const renewFrom = renewalDate(user);
  if (!renewFrom) return []; // Never ends
  if (renewFrom <= new Date()) return all;
  const current = findPlan(user.subscription_plan) || findPlan();
  return all.filter((id) => PLANS[id].days > current.days);
};

/** Why this user cannot pay for the plan now, or null if they can. */
const findPurchaseProblem = async (pool, userId, plan) => {
  const { rows } = await pool.query(
    `SELECT subscription_status, subscription_plan, subscription_expires_at,
       EXISTS (SELECT 1 FROM subscription_requests WHERE user_id = users.id AND status = 'pending') AS under_review
     FROM users WHERE id = $1`,
    [userId]
  );
  const user = rows[0];
  if (user.subscription_status === 'lifetime') return 'You already have lifetime access.';
  if (user.under_review) return 'Your last payment is still under review.';
  return buyablePlans(user).includes(plan.id) ? null : 'Your plan is already active. You do not need to pay again.';
};

/** Turns a plan on. Time bought before the current plan ends is added to it. Returns the user's new state. */
const activateSubscription = async (client, userId, plan) => {
  const { rows } = await client.query(
    plan === 'lifetime'
      ? `UPDATE users SET subscription_status = 'lifetime', subscription_plan = $2, subscription_expires_at = NULL
         WHERE id = $1 RETURNING full_name, subscription_status, subscription_expires_at`
      : `UPDATE users SET subscription_status = 'active', subscription_plan = $2,
           subscription_expires_at = GREATEST(COALESCE(subscription_expires_at, LOCALTIMESTAMP), LOCALTIMESTAMP) + make_interval(days => $3)
         WHERE id = $1 RETURNING full_name, subscription_status, subscription_expires_at`,
    plan === 'lifetime' ? [userId, plan] : [userId, plan, (findPlan(plan) || findPlan()).days]
  );
  return rows[0];
};

module.exports = { PLANS, DEFAULT_PLAN, findPlan, renewalDate, buyablePlans, findPurchaseProblem, activateSubscription };
