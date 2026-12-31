const axios = require('axios');
const { createHmac, timingSafeEqual } = require('crypto');

/** Safepay (https://getsafepay.pk): card payments on its own page, and requests to JazzCash/Easypaisa over Raast. */

const HOSTS = {
  sandbox: { api: 'https://sandbox.api.getsafepay.com', checkout: 'https://sandbox.api.getsafepay.com/embedded/' },
  production: { api: 'https://api.getsafepay.com', checkout: 'https://getsafepay.com/embedded/' }
};

const environment = process.env.SAFEPAY_ENVIRONMENT === 'production' ? 'production' : 'sandbox';
const PUBLIC_KEY = (process.env.SAFEPAY_PUBLIC_KEY || '').trim();
const SECRET_KEY = (process.env.SAFEPAY_SECRET_KEY || '').trim();
const WEBHOOK_SECRET = (process.env.SAFEPAY_WEBHOOK_SECRET || '').trim();

const isConfigured = Boolean(PUBLIC_KEY && SECRET_KEY);
const isTestMode = environment === 'sandbox';

const REQUEST_EXPIRY_MINUTES = 15;
const FAILED_STATES = ['TRACKER_CANCELLED', 'TRACKER_REVERSED', 'TRACKER_VOIDED'];
const FAILED_WALLET_STATUSES = ['CANCELLED', 'REJECTED', 'FAILED'];

const call = async (method, path, { headers, data } = {}) => {
  try {
    const res = await axios({ method, url: HOSTS[environment].api + path, headers, data, timeout: 20000 });
    return res.data.data;
  } catch (err) {
    // Only the status and Safepay's own message: the request holds our key and the payer's account number
    const reason = err.response?.data?.status?.errors?.join(', ') || err.code || 'no details';
    throw new Error(`Safepay ${method} failed (${err.response?.status || 'no response'}): ${reason.replace(/\d{6,}/g, '***')}`);
  }
};

const withSecret = { headers: { 'X-SFPY-MERCHANT-SECRET': SECRET_KEY } };

/** Short-lived token for the calls that act on one payment. */
const createToken = () => call('POST', '/client/passport/v1/token', { ...withSecret, data: {} });

const createTracker = async (intent, amount, reference) => {
  const data = await call('POST', '/order/payments/v3/', {
    ...withSecret,
    data: {
      merchant_api_key: PUBLIC_KEY,
      intent,
      mode: 'payment',
      entry_mode: 'raw',
      currency: 'PKR',
      amount: Math.round(amount * 100),
      metadata: { source: 'maveshi-sehat', order_id: String(reference) }
    }
  });
  return { tracker: data.tracker.token, enabled: data.capabilities?.[intent] !== false };
};

const checkoutUrl = (tracker, token, returnUrl) => `${HOSTS[environment].checkout}?${new URLSearchParams({
  environment,
  tracker,
  tbt: token,
  source: 'hosted',
  redirect_url: returnUrl,
  cancel_url: `${returnUrl}?cancelled=1`
})}`;

/** Asks the payer's wallet or bank to approve the payment. Returns when the request expires. */
const requestWalletPayment = async (tracker, token, payer) => {
  const data = await call('POST', `/order/payments/v3/${tracker}`, {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      payload: {
        raast: {
          kind: 'RTP',
          payer: { identifier_kind: payer.kind, identifier: payer.identifier },
          expiry_in_minutes: REQUEST_EXPIRY_MINUTES
        }
      }
    }
  });
  const seconds = Number(data.tracker?.raast_payment?.expires_at?.seconds);
  return seconds ? new Date(seconds * 1000) : new Date(Date.now() + REQUEST_EXPIRY_MINUTES * 60000);
};

/** What Safepay itself says about a payment: `paid`, `failed`, `expired` or `pending`, and the amount in rupees. */
const fetchPayment = async (tracker) => {
  const token = await createToken();
  const data = await call('GET', `/order/payments/v3/${tracker}/status`, { headers: { Authorization: `Bearer ${token}` } });
  const found = data.tracker || data;
  const total = found.purchase_totals?.quote_amount || {};
  let status = 'pending';
  if (found.state === 'TRACKER_ENDED') status = 'paid';
  else if (found.state === 'TRACKER_EXPIRED') status = 'expired';
  else if (FAILED_STATES.includes(found.state) || FAILED_WALLET_STATUSES.includes(found.raast_payment?.status)) status = 'failed';
  return { status, amount: Number(total.amount) / 100, currency: total.currency };
};

/** Safepay's documents describe signing the whole message, its older library only `data`; both need the secret. */
const isGenuineWebhook = (rawBody, body, signature) => {
  if (!WEBHOOK_SECRET || !rawBody || typeof signature !== 'string') return false;
  const given = Buffer.from(signature.toLowerCase());
  return [rawBody, JSON.stringify(body), JSON.stringify(body?.data ?? null)].some((content) => {
    const expected = Buffer.from(createHmac('sha512', WEBHOOK_SECRET).update(content).digest('hex'));
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
};

module.exports = {
  isConfigured, isTestMode, environment,
  createTracker, createToken, checkoutUrl, requestWalletPayment, fetchPayment, isGenuineWebhook
};
