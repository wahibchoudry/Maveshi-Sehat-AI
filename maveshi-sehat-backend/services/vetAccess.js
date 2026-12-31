/**
 * One account can have two sides. Everyone has the farmer side; the vet side needs an admin's approval.
 * `users.role` is the side the person registered with. For a farmer who applied to be a vet, `vet_status` says how
 * far that is: pending, info_requested, rejected, verified or removed. `farmer_since` is set when a vet first opens
 * the farmer side.
 */
const { doctorName } = require('../utils/personName');
const { sendNotification } = require('./notificationService');
const { alertAdmin } = require('./adminAlerts');
const { IS_VET } = require('../utils/accountSides');

/** An error whose message may be shown to the user. */
class VetAccessError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const UPLOADED_FILE = /^https?:\/\/[^/\s]+\/uploads\/[\w.-]+$/;

/** What is wrong with the details a vet has to give, or null. Used for registration and for a farmer's application. */
const findVetDetailsProblem = ({ pvmcNumber, cnic, specialization, experienceYears, licenseDocumentUrl, cnicDocumentUrl }) => {
  if (!/^pvmc-\d{4,}$/i.test(String(pvmcNumber || '').trim())) {
    return 'License number must start with PVMC- followed by at least 4 digits (e.g. PVMC-1234).';
  }
  if (String(cnic || '').replace(/\D/g, '').length !== 13) return 'CNIC must be exactly 13 digits (e.g. 35201-1234567-1).';
  if (String(specialization || '').trim().length < 2) return 'Please enter your professional veterinary specialization.';
  const years = Number.parseInt(experienceYears, 10);
  if (!(years >= 0 && years <= 65)) return 'Please enter valid years of experience (0 - 65).';
  if (!String(licenseDocumentUrl || '').trim()) return 'Please upload your official PVMC License Document.';
  if (!String(cnicDocumentUrl || '').trim()) return 'Please upload your National CNIC Document.';
  return null;
};

/** Which sides the person has, and their vet application if there is one. */
const getSides = async (pool, userId) => {
  const { rows: [user] } = await pool.query(
    `SELECT ${IS_VET('u')} AS is_vet, u.vet_status, u.vet_message, u.pvmc_number, u.cnic, u.specialization,
            u.experience_years, u.license_document_url, u.cnic_document_url
     FROM users u WHERE u.id = $1`,
    [userId]
  );
  return {
    isVet: user.is_vet,
    application: user.vet_status && {
      status: user.vet_status,
      message: user.vet_message,
      pvmcNumber: user.pvmc_number || '',
      cnic: user.cnic || '',
      specialization: user.specialization || '',
      experienceYears: user.experience_years,
      licenseDocumentUrl: user.license_document_url || '',
      cnicDocumentUrl: user.cnic_document_url || ''
    }
  };
};

/** A farmer asks for the vet side, or answers the admin after a rejection or a question. */
const applyAsVet = async (pool, user, details) => {
  const problem = findVetDetailsProblem(details);
  if (problem) throw new VetAccessError(400, problem);
  if (![details.licenseDocumentUrl, details.cnicDocumentUrl].every((url) => UPLOADED_FILE.test(url))) {
    throw new VetAccessError(400, 'Please upload your documents again.');
  }
  const { rowCount } = await pool.query(
    `UPDATE users SET vet_status = 'pending', vet_message = NULL, pvmc_number = $2, cnic = $3, specialization = $4,
                      experience_years = $5, license_document_url = $6, cnic_document_url = $7
     WHERE id = $1 AND role = 'farmer' AND (vet_status IS NULL OR vet_status IN ('rejected', 'info_requested'))`,
    [user.id, String(details.pvmcNumber).trim().toUpperCase(), String(details.cnic).trim(), String(details.specialization).trim(),
      Number.parseInt(details.experienceYears, 10), details.licenseDocumentUrl, details.cnicDocumentUrl]
  );
  if (!rowCount) throw new VetAccessError(409, 'You cannot send a vet application now.');
  await alertAdmin(pool, 'vetReq', 'vet_application',
    `Farmer applied to be a vet - ${doctorName(user.full_name)} (PVMC & CNIC pending verification)`,
    `کسان ${user.full_name} نے ڈاکٹر بننے کی درخواست دی — جانچ درکار ہے`);
};

/** A vet opens the farmer side. From then on they also count as a farmer, for example for heat alerts. */
const openFarmerSide = (pool, userId) => pool.query(
  "UPDATE users SET farmer_since = COALESCE(farmer_since, CURRENT_TIMESTAMP) WHERE id = $1 AND role <> 'farmer'",
  [userId]
);

const DECISIONS = {
  approve_vet: {
    from: ['pending', 'info_requested', 'rejected', 'removed'],
    status: 'verified',
    title_en: 'You are now a verified vet',
    title_ur: 'آپ کی بطور ڈاکٹر تصدیق ہو گئی',
    message_en: 'Open your profile and tap "Switch to vet" to start.',
    message_ur: 'شروع کرنے کے لیے پروفائل کھولیں اور "ڈاکٹر کا حصہ کھولیں" دبائیں۔'
  },
  reject_vet: {
    from: ['pending', 'info_requested'],
    status: 'rejected',
    title_en: 'Vet application not approved',
    title_ur: 'ڈاکٹر کی درخواست منظور نہیں ہوئی',
    message_en: 'Open your profile to see why. You can correct it and apply again.',
    message_ur: 'وجہ دیکھنے کے لیے پروفائل کھولیں۔ آپ درستی کر کے دوبارہ درخواست دے سکتے ہیں۔'
  },
  request_info_vet: {
    from: ['pending'],
    status: 'info_requested',
    title_en: 'Your vet application needs more information',
    title_ur: 'ڈاکٹر کی درخواست کے لیے مزید معلومات درکار ہیں',
    message_en: 'Open your profile to see what is missing.',
    message_ur: 'کیا کمی ہے، یہ دیکھنے کے لیے پروفائل کھولیں۔'
  },
  remove_vet: {
    from: ['verified'],
    status: 'removed',
    title_en: 'Your vet access was removed',
    title_ur: 'ڈاکٹر کے حصے تک آپ کی رسائی ختم کر دی گئی',
    message_en: 'You can still use the farmer side. Contact support if this is a mistake.',
    message_ur: 'آپ کسان کا حصہ استعمال کر سکتے ہیں۔ اگر یہ غلطی ہے تو سپورٹ سے رابطہ کریں۔'
  }
};

const isVetDecision = (action) => Object.hasOwn(DECISIONS, action);

/** The admin decides about the vet side only; the farmer side of the account keeps working. */
const decideVetSide = async ({ pool, io, userId, action, message }) => {
  const { from, status, ...texts } = DECISIONS[action];
  const reason = String(message || '').trim().slice(0, 1000) || null;
  if (['reject_vet', 'request_info_vet'].includes(action) && !reason) {
    throw new VetAccessError(400, 'Please write a message for the applicant.');
  }
  // Someone who registered as a vet and loses that side goes on as a farmer
  const { rowCount } = await pool.query(
    `UPDATE users u SET vet_status = $2::varchar, vet_message = $3, role = 'farmer'
     WHERE u.id = $1 AND (u.vet_status = ANY($4) OR ($2::varchar = 'removed' AND u.role = 'vet' AND ${IS_VET('u')}))`,
    [userId, status, reason, from]
  );
  if (!rowCount) throw new VetAccessError(409, 'This is not possible for this account any more. Please reload the page.');
  await sendNotification({ pool, io, userId, type: 'account', ...texts, data: { targetScreen: 'Profile' } });
  return status;
};

module.exports = {
  VetAccessError, findVetDetailsProblem, getSides, applyAsVet, openFarmerSide, isVetDecision, decideVetSide
};
