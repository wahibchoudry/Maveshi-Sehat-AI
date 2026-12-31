const crypto = require('crypto');

const OTP_VALID_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const MAX_CODES_PER_HOUR = 5;

/** Creates a new code for the email, or returns null when too many were requested in the last hour. */
async function issueOtp(pool, email) {
  await pool.query("DELETE FROM otps WHERE LOWER(email) = $1 AND created_at < NOW() - INTERVAL '1 hour'", [email]);
  // Older rows are kept for the hour so they can be counted; only the newest one is ever accepted.
  const recent = await pool.query('SELECT COUNT(*) FROM otps WHERE LOWER(email) = $1', [email]);
  if (Number.parseInt(recent.rows[0].count, 10) >= MAX_CODES_PER_HOUR) return null;

  const otp = crypto.randomInt(1000, 10000).toString();
  await pool.query('INSERT INTO otps (email, otp) VALUES ($1, $2)', [email, otp]);
  return otp;
}

/** Checks a code against the newest one issued, enforcing expiry and the attempt limit. */
async function checkOtp(pool, email, otp) {
  // Counting the attempt in the same statement keeps parallel guesses within the limit
  const { rows } = await pool.query(
    `UPDATE otps SET attempts = attempts + 1
     WHERE id = (SELECT id FROM otps WHERE LOWER(email) = $1 ORDER BY id DESC LIMIT 1)
       AND attempts < $2
       AND created_at > NOW() - make_interval(mins => $3)
     RETURNING id, otp`,
    [email, MAX_ATTEMPTS, OTP_VALID_MINUTES]
  );
  if (rows.length === 0 || rows[0].otp !== otp) return false;

  // A correct code is not a guess: the reset flow checks it once and then submits it again
  await pool.query('UPDATE otps SET attempts = attempts - 1 WHERE id = $1', [rows[0].id]);
  return true;
}

async function clearOtps(pool, email) {
  await pool.query('DELETE FROM otps WHERE LOWER(email) = $1', [email]);
}

module.exports = { issueOtp, checkOtp, clearOtps };
