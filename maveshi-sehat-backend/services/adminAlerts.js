const mailService = require('../config/mail');
const { notifyAdmin } = require('../utils/routeHelpers');

const OUTBREAK_CASES = 3;
const OUTBREAK_DAYS = 7;
const DEFAULT_CONFIDENCE_THRESHOLD = 85;

const readSetting = async (pool, key) => {
  const { rows } = await pool.query('SELECT setting_value FROM admin_settings WHERE setting_key = $1', [key]);
  const value = rows[0]?.setting_value;
  return (typeof value === 'string' ? JSON.parse(value) : value) || {};
};

/** Whether the admin left this notification switch on. They are on until switched off. */
const isAlertOn = async (pool, name) => (await readSetting(pool, 'notifications'))[name] !== false;

/** Adds an admin notification unless its switch in the admin settings is off. Never throws. */
const alertAdmin = async (pool, switchName, type, messageEn, messageUr) => {
  try {
    if (await isAlertOn(pool, switchName)) await notifyAdmin(pool, type, messageEn, messageUr);
  } catch (err) {
    console.error(`Admin alert (${type}) error:`, err.message);
  }
};

/** Scans below this confidence (percent) are marked as needing a vet's confirmation. */
const getConfidenceThreshold = async (pool) => {
  try {
    const threshold = Number((await readSetting(pool, 'system')).threshold);
    return threshold > 0 && threshold <= 100 ? threshold : DEFAULT_CONFIDENCE_THRESHOLD;
  } catch (err) {
    console.error('Confidence threshold read error:', err.message);
    return DEFAULT_CONFIDENCE_THRESHOLD;
  }
};

/** After a disease is found: alerts the admin when enough different animals in the district have it. Never throws. */
const checkForOutbreak = async (pool, { disease, district }) => {
  try {
    const area = (district || '').trim();
    if (!area || !(await isAlertOn(pool, 'outbreakAlerts'))) return;

    const { rows: [{ cases }] } = await pool.query(
      `SELECT COUNT(DISTINCT (d.owner_id, COALESCE(d.animal_tag, d.id)))::int AS cases
       FROM detections d JOIN users u ON u.id = d.owner_id
       WHERE d.disease = $1 AND LOWER(TRIM(u.district)) = LOWER($2)
         AND d.created_at > NOW() - make_interval(days => $3)`,
      [disease, area, OUTBREAK_DAYS]
    );
    if (cases < OUTBREAK_CASES) return;

    // One alert per disease and district in the period
    const subject = `Possible ${disease} outbreak in ${area}`;
    const { rows: alreadySent } = await pool.query(
      `SELECT 1 FROM admin_notifications
       WHERE type = 'disease_outbreak' AND STARTS_WITH(LOWER(message_en), LOWER($1))
         AND created_at > NOW() - make_interval(days => $2) LIMIT 1`,
      [`${subject}:`, OUTBREAK_DAYS]
    );
    if (alreadySent.length > 0) return;

    const message = `${subject}: ${cases} animals in the last ${OUTBREAK_DAYS} days.`;
    await notifyAdmin(pool, 'disease_outbreak', message,
      `${area} میں ${disease} کی ممکنہ وبا: پچھلے ${OUTBREAK_DAYS} دنوں میں ${cases} جانور متاثر`);

    if (await isAlertOn(pool, 'emailNotif')) {
      const { rows: admins } = await pool.query(
        "SELECT email FROM users WHERE role IN ('admin', 'superadmin', 'super_admin') AND status <> 'blocked'"
      );
      if (admins.length > 0) {
        await mailService.sendMail({ to: admins.map((a) => a.email), subject, html: `<p>${mailService.escapeHtml(message)}</p>`, text: message });
      }
    }
  } catch (err) {
    console.error('Outbreak check error:', err.message);
  }
};

module.exports = { alertAdmin, getConfidenceThreshold, checkForOutbreak };
