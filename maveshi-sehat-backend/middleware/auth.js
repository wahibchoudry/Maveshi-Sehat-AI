const jwt = require('jsonwebtoken');
const { IS_VET } = require('../utils/accountSides');

const JWT_SECRET = process.env.JWT_SECRET || '';
if (JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be set to a random string of at least 32 characters.');
}

const ALGORITHM = 'HS256';
const ADMIN_ROLES = ['admin', 'superadmin', 'super_admin'];
const VET_ROLES = ['vet', 'veterinarian'];
const INACTIVE_USER_STATUSES = ['unverified', 'pending', 'rejected', 'blocked', 'info_requested'];
const INACTIVE_PHARMACY_STATUSES = ['pending', 'rejected', 'blocked'];

// Everything not listed here (or under /api/translate) needs a valid token.
const PUBLIC_ROUTES = new Set([
  'POST /login',
  'POST /register',
  'POST /verify-otp',
  'POST /resend-otp',
  'POST /forgot-password',
  'POST /verify-reset-code',
  'POST /reset-password',
  'POST /upload', // registration documents are uploaded before an account exists
  'POST /api/auth/user-login',
  'POST /api/auth/login',
  'POST /api/admin/login',
  'POST /api/auth/forgot-password',
  'POST /api/auth/verify-reset-code',
  'POST /api/auth/reset-password',
  'POST /api/pharmacy/login',
  'POST /api/pharmacy/register',
  'POST /api/pharmacy/forgot-password',
  'POST /api/pharmacy/reset-password',
  'POST /api/payments/webhook', // signed by Safepay
  'GET /payments/return',
  'GET /api/app/settings',
  'GET /api/translate/dictionary',
  'POST /api/translate'
]);

const isAdminRole = (role) => ADMIN_ROLES.includes(role);
const isVetRole = (role) => VET_ROLES.includes(role);

const isPublicRoute = (req) => {
  // Express matches paths case-insensitively and ignores a trailing slash
  let path = (req.baseUrl + req.path).toLowerCase();
  while (path.endsWith('/')) path = path.slice(0, -1);
  return PUBLIC_ROUTES.has(`${req.method} ${path}`);
};

// Users and pharmacies live in separate tables with overlapping ids, so `kind` is part of the identity.
const signUserToken = (user) =>
  jwt.sign({ kind: 'user' }, JWT_SECRET, {
    subject: String(user.id),
    algorithm: ALGORITHM,
    expiresIn: isAdminRole(user.role) ? '12h' : '14d'
  });

const signPharmacyToken = (pharmacy) =>
  jwt.sign({ kind: 'pharmacy' }, JWT_SECRET, {
    subject: String(pharmacy.id),
    algorithm: ALGORITHM,
    expiresIn: '12h'
  });

/** Returns { user } (with `is_vet`: may work as a vet) or { pharmacy } for a valid token of an active account, otherwise null. */
const resolveToken = async (pool, token) => {
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET, { algorithms: [ALGORITHM] });
  } catch (err) {
    return null;
  }

  if (payload.kind === 'user') {
    const { rows } = await pool.query(
      `SELECT id, full_name, email, phone_number, district, role, status, ${IS_VET('u')} AS is_vet FROM users u WHERE id = $1`,
      [payload.sub]
    );
    const user = rows[0];
    if (!user) return null;
    // The admin login only refuses blocked accounts, so match it here
    const inactive = isAdminRole(user.role)
      ? user.status === 'blocked'
      : INACTIVE_USER_STATUSES.includes(user.status);
    return inactive ? null : { user };
  }

  if (payload.kind === 'pharmacy') {
    const { rows } = await pool.query('SELECT id, name, status FROM pharmacies WHERE id = $1', [payload.sub]);
    const pharmacy = rows[0];
    if (!pharmacy || INACTIVE_PHARMACY_STATUSES.includes(pharmacy.status)) return null;
    return { pharmacy };
  }

  return null;
};

/** Deny-by-default gate. Mounted once in server.js, ahead of every router. */
const authenticate = (pool) => async (req, res, next) => {
  if (req.method === 'OPTIONS' || isPublicRoute(req)) return next();

  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (!token || scheme.toLowerCase() !== 'bearer') {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  try {
    const identity = await resolveToken(pool, token);
    if (!identity) {
      return res.status(401).json({ error: 'Your session is invalid or has expired. Please log in again.' });
    }
    // A pharmacy account may only use the pharmacy API
    if (identity.pharmacy && !req.path.toLowerCase().startsWith('/api/pharmacy/')) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    Object.assign(req, identity);
    next();
  } catch (err) {
    console.error('Authentication error:', err.message);
    res.status(500).json({ error: 'Server error during authentication.' });
  }
};

/** For public routes: sets req.user or req.pharmacy when a valid token was sent, and lets everyone through. */
const identifyGuest = (pool) => async (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (token && scheme.toLowerCase() === 'bearer') {
    try {
      Object.assign(req, await resolveToken(pool, token));
    } catch (err) {
      console.error('Authentication error:', err.message);
    }
  }
  next();
};

const requireWhen = (allowed, error) => (req, res, next) => {
  if (allowed(req) || isPublicRoute(req)) return next();
  res.status(403).json({ error });
};

const requireAdmin = requireWhen((req) => req.user && isAdminRole(req.user.role), 'Administrator access required.');
const requireVet = requireWhen((req) => req.user?.is_vet, 'Veterinarian access required.');
const requireUser = requireWhen((req) => !!req.user, 'Access denied.');
const requirePharmacy = requireWhen((req) => !!req.pharmacy, 'Pharmacy access required.');

/** For routes carrying a user id in the path: it must be the caller's own. */
const requireSelf = (param) => requireWhen(
  (req) => req.user && String(req.user.id) === String(req.params[param]),
  'Access denied.'
);

/** Same, for a pharmacy id in the path. */
const requireOwnPharmacy = (param) => requireWhen(
  (req) => req.pharmacy && String(req.pharmacy.id) === String(req.params[param]),
  'Access denied.'
);

const toId = (value) => (/^\d{1,9}$/.test(String(value)) ? Number(value) : null);

/** The conversation row if the user is its farmer or vet, otherwise null. */
const findOwnConversation = async (pool, user, conversationId) => {
  const id = toId(conversationId);
  if (!id) return null;
  const { rows } = await pool.query(
    'SELECT id, farmer_id, vet_id, consultation_id FROM conversations WHERE id = $1 AND (farmer_id = $2 OR vet_id = $2)',
    [id, user.id]
  );
  return rows[0] || null;
};

/** The consultation row if the user is its farmer or vet, otherwise null. */
const findOwnConsultation = async (pool, user, consultationId) => {
  const id = toId(consultationId);
  if (!id) return null;
  const { rows } = await pool.query(
    'SELECT id, farmer_id, vet_id FROM consultations WHERE id = $1 AND (farmer_id = $2 OR vet_id = $2)',
    [id, user.id]
  );
  return rows[0] || null;
};

module.exports = {
  authenticate,
  resolveToken,
  identifyGuest,
  isPublicRoute,
  signUserToken,
  signPharmacyToken,
  isAdminRole,
  isVetRole,
  requireAdmin,
  requireVet,
  requireUser,
  requirePharmacy,
  requireSelf,
  requireOwnPharmacy,
  findOwnConversation,
  findOwnConsultation
};
