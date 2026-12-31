const { doctorName } = require('../utils/personName');
const { sendNotification } = require('./notificationService');
const { findOwnConversation, findOwnConsultation } = require('../middleware/auth');
const {
  VaccinationError, readVaccination, saveFromMessage, listVaccinations, vaccinationMessage
} = require('./vaccinationService');

/** An error whose message may be shown to the user. */
class ConsultationError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Sends a notification without failing the action it belongs to. */
const notify = async (options) => {
  try {
    await sendNotification(options);
  } catch (err) {
    console.error('Consultation notification error:', err.message);
  }
};

const emitUpdate = (io, consultation) => {
  if (!io) return;
  io.to(`user_${consultation.farmer_id}`).to(`user_${consultation.vet_id}`).emit('consultation_updated', consultation);
};

/**
 * Messages and calls are only possible while the vet has approved the case and not closed it.
 * Older conversations without a consultation follow their own status.
 */
const isChatOpen = async (pool, conversationId, user) => {
  const { rows: [row] } = await pool.query(
    `SELECT conv.status AS conversation_status, conv.vet_id, c.id AS consultation_id, c.status,
            c.updated_at > CURRENT_TIMESTAMP - INTERVAL '1 minute' AS just_changed
     FROM conversations conv LEFT JOIN consultations c ON c.id = conv.consultation_id
     WHERE conv.id = $1`,
    [conversationId]
  );
  if (!row) return false;
  if (!row.consultation_id) return row.conversation_status !== 'resolved';
  if (row.status === 'approved') return true;
  // Older apps send the vet's closing summary as a message right after closing the case
  return row.status === 'completed' && row.just_changed && Number(row.vet_id) === Number(user.id);
};

const parseJson = (value) => {
  if (typeof value !== 'string') return value || null;
  try { return JSON.parse(value); } catch { return null; }
};

const checkPrescription = (value) => {
  const data = parseJson(value);
  if (!data || typeof data !== 'object') throw new ConsultationError(400, 'Valid prescriptionData object is required for prescriptions.');
  if (typeof data.diagnosis !== 'string' || data.diagnosis.trim().length < 2) {
    throw new ConsultationError(400, 'A clinical diagnosis (minimum 2 characters) is required.');
  }
  if (!Array.isArray(data.medicines) || !data.medicines.some((m) => typeof m?.name === 'string' && m.name.trim())) {
    throw new ConsultationError(400, 'At least one prescribed medicine is required.');
  }
  return JSON.stringify(data);
};

/** The vaccination in a vet's message, in the form that the apps show it. */
const checkVaccination = (value) => {
  try {
    const vaccination = readVaccination(parseJson(value));
    return {
      vaccineName: vaccination.name,
      animalType: vaccination.animalType,
      animalTag: vaccination.animalTag,
      vaccineDate: vaccination.given || '',
      nextDueDate: vaccination.due || '',
      repeatDate: vaccination.repeat || '',
      notes: vaccination.notes
    };
  } catch (err) {
    if (err instanceof VaccinationError) throw new ConsultationError(err.status, err.message);
    throw err;
  }
};

const notifyRecipient = async ({ pool, io, user, conversation, message, isPrescription, vaccination }) => {
  const recipientId = Number(user.id) === Number(conversation.farmer_id) ? conversation.vet_id : conversation.farmer_id;
  if (!recipientId) return;
  const data = {
    conversationId: conversation.id,
    consultationId: conversation.consultation_id,
    senderId: user.id,
    senderName: user.full_name,
    targetScreen: 'Chat'
  };
  if (isPrescription) {
    await notify({
      pool, io, userId: recipientId, type: 'prescription', data,
      title_en: 'New Prescription Issued',
      title_ur: 'نیا نسخہ جاری کیا گیا',
      message_en: `${doctorName(user.full_name)} issued a new prescription for your consultation.`,
      message_ur: `${doctorName(user.full_name)} نے آپ کی مشاورت کے لیے ایک نیا نسخہ جاری کیا ہے۔`
    });
    return;
  }
  if (vaccination) {
    await notify({ pool, io, userId: recipientId, type: 'vaccination', data, ...vaccinationMessage(user.full_name, vaccination) });
    return;
  }
  const text = message && message.length > 60 ? `${message.substring(0, 57)}...` : message;
  await notify({
    pool, io, userId: recipientId, type: 'chat', data,
    title_en: `New message from ${user.full_name}`,
    title_ur: `${user.full_name} کی طرف سے نیا پیغام`,
    message_en: text || 'Sent an attachment',
    message_ur: text || 'ایک فائل بھیجی ہے'
  });
};

/** Checks, saves and delivers a chat message. Used by the socket and the REST route. */
const sendChatMessage = async ({ pool, io, user, data }) => {
  const conversation = await findOwnConversation(pool, user, data?.conversationId);
  if (!conversation) throw new ConsultationError(404, 'Conversation not found');

  const isPrescription = !!data.isPrescription;
  const isVaccination = !!data.isVaccination;
  if ((isPrescription || isVaccination) && !(user.is_vet && Number(conversation.vet_id) === Number(user.id))) {
    throw new ConsultationError(403, 'Veterinarian access required.');
  }
  if (!(await isChatOpen(pool, conversation.id, user))) {
    throw new ConsultationError(409, 'This consultation is not open for messages.', 'CONSULTATION_NOT_OPEN');
  }

  const message = typeof data.message === 'string' ? data.message.trim() : '';
  const prescription = isPrescription ? checkPrescription(data.prescriptionData) : null;
  const vaccination = isVaccination ? checkVaccination(data.vaccinationData) : null;
  if (!message && !data.imageUrl && !prescription && !vaccination) throw new ConsultationError(400, 'The message is empty.');

  const { rows: [saved] } = await pool.query(
    `INSERT INTO messages (conversation_id, sender_id, message, image_url, is_prescription, prescription_data,
                           is_vaccination, vaccination_data, consultation_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
    [conversation.id, user.id, message || null, data.imageUrl || null, isPrescription, prescription,
      isVaccination, vaccination && JSON.stringify(vaccination), conversation.consultation_id || null]
  );
  if (io) io.to(String(conversation.id)).emit('receive_message', saved);
  if (vaccination && conversation.farmer_id) {
    try {
      await saveFromMessage(pool, { messageId: saved.id, farmerId: conversation.farmer_id, vetId: user.id, data: vaccination });
    } catch (err) {
      // The next run of the vaccination reminders adds it
      console.error('Vaccination list error:', err.message);
    }
  }
  await notifyRecipient({ pool, io, user, conversation, message, isPrescription, vaccination });
  return saved;
};

const markConversationRead = (pool, conversation, user) => {
  const column = Number(conversation.farmer_id) === Number(user.id) ? 'farmer_read_at' : 'vet_read_at';
  return pool.query(`UPDATE conversations SET ${column} = CURRENT_TIMESTAMP WHERE id = $1`, [conversation.id]);
};

// One consultation with both people, its chat, the last message and how many messages the reader has not seen.
// `appointment_at` is text: the time is Pakistani clock time and must not be shifted between time zones.
const consultationQuery = (side) => `
  SELECT c.*,
         to_char(c.appointment_date, 'YYYY-MM-DD HH24:MI') AS appointment_at,
         vet.full_name AS vet_name, vet.specialization AS vet_specialization, vet.district AS vet_district,
         vet.phone_number AS vet_phone, vet.consultation_mode AS vet_consultation_mode,
         farmer.full_name AS farmer_name, farmer.phone_number AS farmer_phone, farmer.district AS farmer_district,
         conv.id AS conversation_id,
         last.message AS last_message, last.created_at AS last_message_at, last.sender_id AS last_sender_id,
         last.image_url IS NOT NULL AS last_has_image, last.is_prescription AS last_is_prescription,
         last.is_vaccination AS last_is_vaccination,
         COALESCE(unread.count, 0) AS unread_count
  FROM consultations c
  JOIN users vet ON vet.id = c.vet_id
  JOIN users farmer ON farmer.id = c.farmer_id
  LEFT JOIN LATERAL (
    SELECT * FROM conversations WHERE consultation_id = c.id ORDER BY id DESC LIMIT 1
  ) conv ON TRUE
  LEFT JOIN LATERAL (
    SELECT * FROM messages WHERE conversation_id = conv.id ORDER BY created_at DESC, id DESC LIMIT 1
  ) last ON TRUE
  LEFT JOIN LATERAL (
    SELECT COUNT(*)::int AS count FROM messages
    WHERE conversation_id = conv.id AND sender_id <> c.${side}_id AND created_at > conv.${side}_read_at
  ) unread ON TRUE
  WHERE c.${side}_id = $1 AND NOT c.hidden_by_${side}`;

/** Consultations of a farmer or vet, those with the latest activity first. */
const listConsultations = async (pool, side, userId) => {
  const { rows } = await pool.query(
    `${consultationQuery(side)} ORDER BY GREATEST(c.updated_at, c.created_at, last.created_at) DESC, c.id DESC`,
    [userId]
  );
  return rows;
};

/** For the vet of an accepted case: the vaccinations of its animal, or of the whole herd if the case names none. */
const listCaseVaccinations = async (pool, consultation) => {
  if (!['approved', 'completed'].includes(consultation.status)) return [];
  const animalTag = String(parseJson(consultation.ai_record_data)?.animalId || '').trim().toUpperCase();
  const vaccinations = await listVaccinations(pool, consultation.farmer_id);
  return vaccinations.filter((item) => !animalTag || !item.animal_tag || item.animal_tag.trim().toUpperCase() === animalTag);
};

/** One consultation, with the other cases between the same two people. */
const getConsultation = async (pool, user, id) => {
  const own = await findOwnConsultation(pool, user, id);
  if (!own) return null;
  const side = Number(own.vet_id) === Number(user.id) ? 'vet' : 'farmer';
  const { rows: [consultation] } = await pool.query(`${consultationQuery(side)} AND c.id = $2`, [user.id, id]);
  if (!consultation) return null;
  const { rows: otherCases } = await pool.query(
    `${consultationQuery(side)} AND c.farmer_id = $2 AND c.vet_id = $3 AND c.id <> $4 ORDER BY c.id DESC LIMIT 20`,
    [user.id, consultation.farmer_id, consultation.vet_id, id]
  );
  const vaccinations = side === 'vet' ? await listCaseVaccinations(pool, consultation) : [];
  return { consultation, otherCases, vaccinations };
};

// A case moves from pending to approved or rejected, and from approved to completed
const DECISIONS = {
  approved: {
    title_en: 'Consultation Approved',
    title_ur: 'مشاورت منظور ہو گئی',
    message_en: (name) => `${doctorName(name)} has accepted your consultation request. You can now chat!`,
    message_ur: (name) => `${doctorName(name)} نے آپ کی مشاورت کی درخواست منظور کر لی ہے۔ اب آپ چیٹ کر سکتے ہیں۔`
  },
  rejected: {
    title_en: 'Consultation Declined',
    title_ur: 'مشاورت قبول نہیں ہوئی',
    message_en: (name) => `${doctorName(name)} was unable to accept your consultation request.`,
    message_ur: (name) => `${doctorName(name)} آپ کی مشاورت قبول نہیں کر سکے۔`
  }
};

/** The vet accepts or declines a request. */
const decideConsultation = async ({ pool, io, vet, id, status }) => {
  const texts = DECISIONS[status];
  if (!texts) throw new ConsultationError(400, 'Invalid status');

  const { rows: [consultation] } = await pool.query(
    `UPDATE consultations SET status = $1, updated_at = CURRENT_TIMESTAMP
     WHERE id = $2 AND vet_id = $3 AND status = 'pending' RETURNING *`,
    [status, id, vet.id]
  );
  if (!consultation) {
    const { rows: [current] } = await pool.query('SELECT * FROM consultations WHERE id = $1 AND vet_id = $2', [id, vet.id]);
    if (!current) throw new ConsultationError(404, 'Consultation not found');
    if (current.status === status) return current;
    throw new ConsultationError(409, 'This request has already been answered or cancelled.', 'NOT_PENDING');
  }

  if (status === 'approved') {
    const { rows } = await pool.query('SELECT id FROM conversations WHERE consultation_id = $1 ORDER BY id DESC LIMIT 1', [consultation.id]);
    if (rows[0]) {
      consultation.conversation_id = rows[0].id;
      await pool.query("UPDATE conversations SET status = 'active' WHERE id = $1", [rows[0].id]);
    } else {
      const created = await pool.query(
        "INSERT INTO conversations (farmer_id, vet_id, consultation_id, status) VALUES ($1, $2, $3, 'active') RETURNING id",
        [consultation.farmer_id, consultation.vet_id, consultation.id]
      );
      consultation.conversation_id = created.rows[0].id;
    }
  }

  emitUpdate(io, consultation);
  await notify({
    pool, io, userId: consultation.farmer_id, type: 'consultation',
    title_en: texts.title_en,
    title_ur: texts.title_ur,
    message_en: texts.message_en(vet.full_name),
    message_ur: texts.message_ur(vet.full_name),
    data: {
      consultationId: consultation.id,
      status,
      ...(consultation.conversation_id && { conversationId: consultation.conversation_id }),
      targetScreen: status === 'approved' ? 'Chat' : 'MyConsultations'
    }
  });
  return consultation;
};

const OUTCOMES = ['fully_recovered', 'improving', 'referred'];

/** The vet closes a case with an outcome, advice and an optional follow-up date. */
const closeConsultation = async ({ pool, io, vet, consultationId, conversationId, outcome, notes, followUpDays }) => {
  if (!OUTCOMES.includes(outcome)) throw new ConsultationError(400, `Invalid outcome. Must be one of: ${OUTCOMES.join(', ')}`);
  if (typeof notes !== 'string' || notes.trim().length < 3) {
    throw new ConsultationError(400, 'Discharge notes must be at least 3 characters long.');
  }
  const days = !followUpDays || followUpDays === 'none' ? null : Number(followUpDays);
  if (days !== null && !(days >= 1 && days <= 365)) throw new ConsultationError(400, 'Invalid follow-up period.');

  let id = consultationId;
  if (!id) {
    const conversation = await findOwnConversation(pool, vet, conversationId);
    id = conversation?.consultation_id;
  }
  if (!id) throw new ConsultationError(404, 'Consultation not found');

  const { rows: [consultation] } = await pool.query(
    `UPDATE consultations
     SET status = 'completed', outcome = $3, discharge_notes = $4,
         follow_up_date = CURRENT_TIMESTAMP + $5::int * INTERVAL '1 day',
         follow_up_reminded = FALSE, updated_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND vet_id = $2 AND status = 'approved'
     RETURNING *`,
    [id, vet.id, outcome, notes.trim(), days]
  );
  if (!consultation) {
    const { rowCount } = await pool.query('SELECT 1 FROM consultations WHERE id = $1 AND vet_id = $2', [id, vet.id]);
    if (!rowCount) throw new ConsultationError(404, 'Consultation not found');
    throw new ConsultationError(409, 'Only an active consultation can be closed.', 'NOT_ACTIVE');
  }

  const { rows: conversations } = await pool.query(
    "UPDATE conversations SET status = 'resolved' WHERE consultation_id = $1 RETURNING id",
    [consultation.id]
  );
  consultation.conversation_id = conversations[0]?.id || null;
  emitUpdate(io, consultation);

  await notify({
    pool, io, userId: consultation.farmer_id, type: 'consultation',
    title_en: 'Consultation Completed',
    title_ur: 'مشاورت مکمل',
    message_en: `${doctorName(vet.full_name)} has closed your case. See the advice and rate your consultation.`,
    message_ur: `${doctorName(vet.full_name)} نے آپ کا کیس مکمل کر دیا ہے۔ مشورہ دیکھیں اور اپنی رائے دیں۔`,
    data: {
      consultationId: consultation.id,
      status: 'completed',
      ...(consultation.conversation_id && { conversationId: consultation.conversation_id }),
      targetScreen: consultation.conversation_id ? 'Chat' : 'MyConsultations'
    }
  });
  return consultation;
};

/**
 * Removes a consultation from the caller's list. The case, its chat and prescriptions stay for the other person.
 * A farmer who removes a request that was not answered yet cancels it.
 */
const removeConsultation = async ({ pool, io, user, id }) => {
  const { rows: [consultation] } = await pool.query(
    'SELECT * FROM consultations WHERE id = $1 AND (farmer_id = $2 OR vet_id = $2)', [id, user.id]
  );
  if (!consultation) throw new ConsultationError(404, 'Consultation not found');
  const isFarmer = Number(consultation.farmer_id) === Number(user.id);

  if (consultation.status === 'approved') {
    throw new ConsultationError(409, 'An active consultation cannot be removed. The doctor has to close it first.', 'STILL_ACTIVE');
  }
  if (consultation.status === 'pending') {
    if (!isFarmer) throw new ConsultationError(409, 'Accept or decline this request first.', 'STILL_PENDING');
    // The vet may answer at the same moment, so the status is checked again here
    const { rows: [cancelled] } = await pool.query(
      `UPDATE consultations SET status = 'cancelled', hidden_by_vet = TRUE, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND status = 'pending' RETURNING *`,
      [id]
    );
    if (!cancelled) throw new ConsultationError(409, 'The doctor has just answered this request.', 'NOT_PENDING');
    emitUpdate(io, cancelled);
    return cancelled;
  }
  const { rows: [hidden] } = await pool.query(
    `UPDATE consultations SET ${isFarmer ? 'hidden_by_farmer' : 'hidden_by_vet'} = TRUE WHERE id = $1 RETURNING *`, [id]
  );
  return hidden;
};

/** Reminds farmers once when the follow-up date set by the vet arrives. */
const sendFollowUpReminders = async (pool, io) => {
  const { rows } = await pool.query(
    `UPDATE consultations c SET follow_up_reminded = TRUE
     FROM users vet
     WHERE vet.id = c.vet_id AND c.status = 'completed' AND NOT c.follow_up_reminded
       AND c.follow_up_date <= CURRENT_TIMESTAMP AND c.follow_up_date > CURRENT_TIMESTAMP - INTERVAL '7 days'
       AND NOT EXISTS (SELECT 1 FROM consultations f WHERE f.follow_up_of = c.id AND f.status IN ('pending', 'approved', 'completed'))
     RETURNING c.id, c.farmer_id, vet.full_name AS vet_name,
       (SELECT conv.id FROM conversations conv WHERE conv.consultation_id = c.id ORDER BY conv.id DESC LIMIT 1) AS conversation_id`
  );
  for (const row of rows) {
    await notify({
      pool, io, userId: row.farmer_id, type: 'consultation',
      title_en: 'Follow-up Check Due',
      title_ur: 'دوبارہ معائنے کا وقت',
      message_en: `${doctorName(row.vet_name)} asked for a follow-up check on your animal. Tap to request it.`,
      message_ur: `${doctorName(row.vet_name)} نے آپ کے جانور کے دوبارہ معائنے کا کہا تھا۔ درخواست کے لیے ٹیپ کریں۔`,
      data: {
        consultationId: row.id,
        ...(row.conversation_id && { conversationId: row.conversation_id }),
        targetScreen: row.conversation_id ? 'Chat' : 'MyConsultations'
      }
    });
  }
  return rows.length;
};

const startFollowUpReminders = (pool, io) => {
  const run = () => sendFollowUpReminders(pool, io).catch((err) => console.error('Follow-up reminder error:', err.message));
  // The first run waits until the startup migrations are done
  setTimeout(run, 60 * 1000).unref();
  setInterval(run, 30 * 60 * 1000).unref();
};

/** Answers a failed request: known problems with their own message, anything else as a server error. */
const sendConsultationError = (res, err, fallback) => {
  if (err instanceof ConsultationError) return res.status(err.status).json({ error: err.message, code: err.code });
  console.error(`${fallback}:`, err.message);
  return res.status(500).json({ error: fallback });
};

module.exports = {
  ConsultationError,
  isChatOpen,
  sendChatMessage,
  markConversationRead,
  listConsultations,
  getConsultation,
  decideConsultation,
  closeConsultation,
  removeConsultation,
  sendFollowUpReminders,
  startFollowUpReminders,
  sendConsultationError,
  emitUpdate,
  notify
};
