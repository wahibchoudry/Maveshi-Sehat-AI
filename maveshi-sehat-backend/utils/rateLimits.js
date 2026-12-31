const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { normalizePhoneNumber } = require('./phone');

const MINUTE = 60 * 1000;

const limiter = (options) => rateLimit({
  standardHeaders: true,
  legacyHeaders: false,
  ...options,
  handler: (req, res) => res.status(429).json({ error: options.message })
});

// The same account can be written as an email or as several phone formats
const accountKey = (req) => {
  const { identifier, email, phoneNumber, emailOrPhone } = req.body || {};
  return normalizePhoneNumber(identifier || email || phoneNumber || emailOrPhone).toLowerCase().slice(0, 255);
};

const failedLogins = (limit, keyGenerator) => limiter({
  windowMs: 15 * MINUTE,
  limit,
  keyGenerator,
  skipSuccessfulRequests: true,
  message: 'Too many failed login attempts. Please try again in 15 minutes.'
});

/**
 * Only failed logins count. Mobile networks put many users behind one address, so the strict limit is
 * per account and address; the other two stop guessing spread over many addresses or many accounts.
 */
const loginLimits = [
  failedLogins(10, (req) => `${accountKey(req)}|${ipKeyGenerator(req.ip)}`),
  failedLogins(50, accountKey),
  failedLogins(300, (req) => ipKeyGenerator(req.ip))
];

const registerLimit = limiter({
  windowMs: 60 * MINUTE,
  limit: 60,
  message: 'Too many registrations from this connection. Please try again later.'
});

/** Uploads by people who are not logged in, which only registration needs. */
const guestUploadLimit = limiter({
  windowMs: 60 * MINUTE,
  limit: 60,
  skip: (req) => Boolean(req.user || req.pharmacy),
  message: 'Too many uploads from this connection. Please try again later.'
});

/** Each wallet payment sends a request to someone's phone, so one account can only start a few. */
const paymentLimit = limiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  keyGenerator: (req) => String(req.user.id),
  message: 'Too many payment attempts. Please try again in 15 minutes.'
});

module.exports = { loginLimits, registerLimit, guestUploadLimit, paymentLimit };
