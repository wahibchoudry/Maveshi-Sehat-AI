const { doctorName } = require('../utils/personName');
const { withTransaction } = require('../utils/transaction');
const { isValidCalendarDate, pakistanToday, daysBetween, addDays } = require('../utils/dates');
const { sendNotification } = require('./notificationService');

/** An error whose message may be shown to the user. */
class VaccinationError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const SPECIES = ['Cow', 'Buffalo', 'Cattle']; // Cattle comes from older apps, which did not ask which of the two
const YOUR_ANIMAL_URDU = { Cow: 'آپ کی گائے', Buffalo: 'آپ کی بھینس', Cattle: 'آپ کے مویشی' };
const VACCINES_URDU = {
  'Foot & Mouth Disease (FMD)': 'منہ کھر',
  'Hemorrhagic Septicemia (HS)': 'گل گھوٹو',
  'Black Quarter (BQ)': 'چوڑے مار',
  'Anthrax Vaccine': 'انتھراکس',
  'Lumpy Skin Disease (LSD)': 'لمپی سکن',
  Enterotoxemia: 'انتڑیوں کے زہر'
};

const text = (value, length) => String(value ?? '').trim().slice(0, length);

/** A date as YYYY-MM-DD, or null. Older apps also send dates like 2026-1-5. */
const readDate = (value) => {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text(value, 30));
  if (!match) return null;
  const date = `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
  return isValidCalendarDate(date) ? date : null;
};

const requireDate = (value, name) => {
  if (!text(value, 30)) return null;
  const date = readDate(value);
  if (!date) throw new VaccinationError(400, `Please choose a valid ${name} date.`);
  return date;
};

const checkDates = ({ given, due }) => {
  if (given && given > pakistanToday()) throw new VaccinationError(400, 'The date given cannot be in the future.');
  if (given && due && due <= given) throw new VaccinationError(400, 'The next dose must be after the date given.');
};

/**
 * Reads a vaccination sent by the farmer or in a vet's message: `given` is when it was injected, `due` when it
 * (or its next dose) has to be. At least one is set. A vet may also set `repeat`: when the dose after a planned one is due.
 */
const readVaccination = (data) => {
  const name = text(data?.vaccineName, 255);
  if (name.length < 2) throw new VaccinationError(400, 'A valid vaccine name is required.');
  let given = requireDate(data.vaccineDate ?? data.administeredDate, 'vaccination');
  let due = requireDate(data.nextDueDate, 'next due');
  // Older vet apps always ask for the date given, so a vaccination planned for later arrives as a future date
  if (given && given > pakistanToday()) {
    due = due || given;
    given = null;
  }
  if (!given && !due) throw new VaccinationError(400, 'Please choose a date.');
  checkDates({ given, due });
  const repeat = given ? null : requireDate(data.repeatDate, 'next dose');
  if (repeat && repeat <= due) throw new VaccinationError(400, 'The next dose must be after the due date.');
  return {
    name,
    animalType: SPECIES.includes(data.animalType) ? data.animalType : 'Cattle',
    animalTag: text(data.animalTag, 100) || null,
    given,
    due,
    repeat,
    notes: text(data.notes, 1000)
  };
};

// Reminders are sent once per stage: three days before, on the day and when it was missed
const STAGE = { none: 0, soon: 1, today: 2, missed: 3 };

/** The stage a new entry has already reached, so that nobody is reminded of what they entered a moment ago. */
const reachedStage = (due) => {
  const days = daysBetween(pakistanToday(), due);
  if (days < 0) return STAGE.missed;
  if (days === 0) return STAGE.today;
  return days <= 3 ? STAGE.soon : STAGE.none;
};

const insertRow = async (db, entry, { status, given = null, due = null }) => {
  const { rows: [row] } = await db.query(
    `INSERT INTO farmer_vaccinations
       (farmer_id, vet_id, message_id, vaccine_name, animal_type, animal_tag, administered_date, next_due_date,
        status, notes, administered_by, reminder_stage, repeat_days)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
    [entry.farmerId, entry.vetId || null, entry.messageId || null, entry.name, entry.animalType, entry.animalTag,
      given, due, status, entry.notes, entry.vetId ? 'Veterinarian' : 'Self-Administered', due ? reachedStage(due) : STAGE.none,
      entry.repeat ? daysBetween(due, entry.repeat) : null]
  );
  return row.id;
};

/** Saves a vaccination: one completed entry for a dose already given, and one upcoming entry for the dose that is due. */
const saveVaccination = async (db, entry) => {
  const ids = [];
  if (entry.given) ids.push(await insertRow(db, entry, { status: 'Completed', given: entry.given }));
  if (entry.due) ids.push(await insertRow(db, entry, { status: 'Upcoming', due: entry.due }));
  return ids;
};

const listQuery = `
  SELECT v.id, v.vaccine_name, COALESCE(v.animal_type, 'Cattle') AS animal_type, v.animal_tag, v.notes, v.created_at, v.repeat_days,
         to_char(v.administered_date, 'YYYY-MM-DD') AS vaccine_date,
         to_char(v.next_due_date, 'YYYY-MM-DD') AS next_due_date,
         CASE WHEN v.status = 'Completed' THEN 'Completed' ELSE 'Upcoming' END AS status,
         CASE WHEN v.administered_by = 'Veterinarian' THEN 'vet' ELSE 'self' END AS source, vet.full_name AS vet_name
  FROM farmer_vaccinations v LEFT JOIN users vet ON vet.id = v.vet_id
  WHERE v.farmer_id = $1 AND NOT v.hidden_by_farmer`;

/** A farmer's vaccinations: what is due first, then the latest given. */
const listVaccinations = async (pool, farmerId) => {
  const { rows } = await pool.query(
    `${listQuery} ORDER BY (v.status = 'Completed'), CASE WHEN v.status = 'Completed' THEN NULL ELSE v.next_due_date END,
              v.administered_date DESC NULLS LAST, v.id DESC`,
    [farmerId]
  );
  return rows.map((row) => {
    const vetName = row.source === 'vet' ? doctorName(row.vet_name) : 'Self-Administered';
    return {
      ...row,
      vet_name: vetName,
      // Installed older apps read these
      vaccination_data: {
        vaccineName: row.vaccine_name,
        vaccineDate: row.vaccine_date,
        nextDueDate: row.next_due_date,
        animalType: row.animal_type,
        status: row.status,
        notes: row.notes || '',
        vetName
      }
    };
  });
};

/** The farmer adds a vaccination of their own. */
const addVaccination = (pool, farmerId, body) => {
  const entry = { ...readVaccination(body), farmerId };
  // Older apps fill in today as the date given even for a dose that is only planned, and mark it as upcoming
  if (body.status === 'Upcoming' && entry.due) entry.given = null;
  return withTransaction(pool, (client) => saveVaccination(client, entry));
};

/**
 * The farmer marks a dose as given. The next one is planned as the vet set it, counted from the day this one was given;
 * for a dose without such a plan the farmer may choose it.
 */
const completeVaccination = (pool, farmerId, id, { givenDate, nextDueDate } = {}) => {
  const given = requireDate(givenDate, 'vaccination') || pakistanToday();
  const due = requireDate(nextDueDate, 'next due');
  checkDates({ given, due });
  return withTransaction(pool, async (client) => {
    const { rows: [row] } = await client.query(
      `UPDATE farmer_vaccinations SET status = 'Completed', administered_date = $3
       WHERE id = $1 AND farmer_id = $2 AND status IS DISTINCT FROM 'Completed'
       RETURNING vaccine_name, animal_type, animal_tag, vet_id, message_id, repeat_days`,
      [id, farmerId, given]
    );
    if (!row) {
      const { rowCount } = await client.query('SELECT 1 FROM farmer_vaccinations WHERE id = $1 AND farmer_id = $2', [id, farmerId]);
      if (!rowCount) throw new VaccinationError(404, 'Vaccination not found.');
      return; // Tapped twice
    }
    const next = { farmerId, name: row.vaccine_name, animalType: row.animal_type, animalTag: row.animal_tag, notes: '' };
    if (row.repeat_days) {
      const vetsPlan = { ...next, vetId: row.vet_id, messageId: row.message_id };
      await insertRow(client, vetsPlan, { status: 'Upcoming', due: addDays(given, row.repeat_days) });
    } else if (due) {
      await insertRow(client, next, { status: 'Upcoming', due });
    }
  });
};

/** Removes an entry from the farmer's list. What a vet advised is only hidden, because the chat still shows it. */
const removeVaccination = async (pool, farmerId, id) => {
  const { rowCount } = await pool.query(
    'UPDATE farmer_vaccinations SET hidden_by_farmer = TRUE WHERE id = $1 AND farmer_id = $2 AND message_id IS NOT NULL', [id, farmerId]
  );
  if (!rowCount) await pool.query('DELETE FROM farmer_vaccinations WHERE id = $1 AND farmer_id = $2', [id, farmerId]);
};

/** Animals of a farmer that have an ID, from their scans and earlier vaccinations. */
const listAnimals = async (pool, farmerId) => {
  const { rows } = await pool.query(
    `SELECT DISTINCT ON (UPPER(tag)) tag, type FROM (
       SELECT animal_tag AS tag, animal_type AS type, created_at FROM detections WHERE owner_id = $1
       UNION ALL
       SELECT animal_tag, animal_type, created_at FROM farmer_vaccinations WHERE farmer_id = $1 AND NOT hidden_by_farmer
     ) animals
     WHERE TRIM(COALESCE(tag, '')) <> '' ORDER BY UPPER(tag), created_at DESC LIMIT 1000`,
    [farmerId]
  );
  return rows
    .map(({ tag, type }) => ({ tag, type: /buffalo/i.test(type || '') ? 'Buffalo' : 'Cow' }))
    .sort((a, b) => a.tag.localeCompare(b.tag, 'en', { numeric: true })); // COW-2 before COW-10
};

/** Puts the vaccination of a vet's chat message on the farmer's list. */
const saveFromMessage = (pool, { messageId, farmerId, vetId, data }) =>
  withTransaction(pool, (client) => saveVaccination(client, { ...readVaccination(data), farmerId, vetId, messageId }));

/** Adds vaccinations that were sent in a chat before the list held them. */
const importFromChat = async (pool) => {
  const { rows } = await pool.query(
    `SELECT m.id, m.sender_id, m.vaccination_data, m.created_at, conv.farmer_id
     FROM messages m JOIN conversations conv ON conv.id = m.conversation_id
     WHERE m.is_vaccination AND conv.farmer_id IS NOT NULL AND m.created_at < CURRENT_TIMESTAMP - INTERVAL '1 minute'
       AND NOT EXISTS (SELECT 1 FROM farmer_vaccinations v WHERE v.message_id = m.id)`
  );
  for (const row of rows) {
    const old = typeof row.vaccination_data === 'string' ? JSON.parse(row.vaccination_data || '{}') : row.vaccination_data || {};
    const data = {
      ...old,
      vaccineName: text(old.vaccineName, 255).length < 2 ? 'Livestock Vaccine' : old.vaccineName,
      vaccineDate: readDate(old.vaccineDate) || (readDate(old.nextDueDate) ? null : row.created_at.toISOString()),
      nextDueDate: readDate(old.nextDueDate)
    };
    if (data.vaccineDate && data.nextDueDate && data.nextDueDate <= data.vaccineDate) data.nextDueDate = null;
    try {
      await saveFromMessage(pool, { messageId: row.id, farmerId: row.farmer_id, vetId: row.sender_id, data });
    } catch (err) {
      console.error(`Vaccination message ${row.id} could not be added to the list:`, err.message);
    }
  }
};

const animalText = ({ animal_type: type, animal_tag: tag }) => {
  const id = tag ? ` ${tag}` : '';
  return { en: `your ${(type || 'Cattle').toLowerCase()}${id}`, ur: `${YOUR_ANIMAL_URDU[type] || YOUR_ANIMAL_URDU.Cattle}${id}` };
};

const REMINDERS = {
  [STAGE.soon]: {
    title_en: 'Vaccination Coming Up',
    title_ur: 'ویکسین کا وقت قریب ہے',
    message_en: (vaccine, animal, days) => `${vaccine} for ${animal} is due in ${days} ${days === 1 ? 'day' : 'days'}.`,
    message_ur: (vaccine, animal, days) => `${animal} کی ${vaccine} ویکسین میں ${days} دن باقی ہیں۔`
  },
  [STAGE.today]: {
    title_en: 'Vaccination Due Today',
    title_ur: 'آج ویکسین کا دن ہے',
    message_en: (vaccine, animal) => `${vaccine} for ${animal} is due today. Tap to mark it as given.`,
    message_ur: (vaccine, animal) => `آج ${animal} کو ${vaccine} ویکسین لگوانی ہے۔ لگوانے کے بعد یہاں درج کریں۔`
  },
  [STAGE.missed]: {
    title_en: 'Vaccination Missed',
    title_ur: 'ویکسین رہ گئی ہے',
    message_en: (vaccine, animal) => `${vaccine} for ${animal} is overdue. Please arrange it soon or mark it as given.`,
    message_ur: (vaccine, animal) => `${animal} کی ${vaccine} ویکسین کی تاریخ گزر گئی ہے۔ جلد لگوائیں، یا لگ چکی ہو تو یہاں درج کریں۔`
  }
};

/** Reminds farmers of doses that are due within three days, today, or were missed in the last week. */
const sendVaccinationReminders = async (pool, io) => {
  const { rows } = await pool.query(
    `WITH due AS (
       SELECT id, next_due_date - $1::date AS days,
              CASE WHEN next_due_date < $1::date THEN ${STAGE.missed} WHEN next_due_date = $1::date THEN ${STAGE.today} ELSE ${STAGE.soon} END AS stage
       FROM farmer_vaccinations
       WHERE status IS DISTINCT FROM 'Completed' AND NOT hidden_by_farmer
         AND next_due_date BETWEEN $1::date - 7 AND $1::date + 3
     )
     UPDATE farmer_vaccinations v SET reminder_stage = due.stage
     FROM due WHERE v.id = due.id AND v.reminder_stage < due.stage
     RETURNING v.id, v.farmer_id, v.vaccine_name, v.animal_type, v.animal_tag, due.stage, due.days`,
    [pakistanToday()]
  );
  for (const row of rows) {
    const texts = REMINDERS[row.stage];
    const animal = animalText(row);
    try {
      await sendNotification({
        pool, io, userId: row.farmer_id, type: 'vaccination',
        title_en: texts.title_en,
        title_ur: texts.title_ur,
        message_en: texts.message_en(row.vaccine_name, animal.en, row.days),
        message_ur: texts.message_ur(VACCINES_URDU[row.vaccine_name] || row.vaccine_name, animal.ur, row.days),
        data: { vaccinationId: row.id, targetScreen: 'Vaccination' }
      });
    } catch (err) {
      console.error('Vaccination reminder error:', err.message);
    }
  }
  return rows.length;
};

const FIRST_REMINDER_HOUR = 8;

const startVaccinationReminders = (pool, io) => {
  const run = async () => {
    try {
      await importFromChat(pool);
      const hour = new Date(Date.now() + 5 * 60 * 60 * 1000).getUTCHours(); // In Pakistan
      if (hour >= FIRST_REMINDER_HOUR) await sendVaccinationReminders(pool, io);
    } catch (err) {
      console.error('Vaccination reminders failed:', err.message);
    }
  };
  // The first run waits until the startup migrations are done
  setTimeout(run, 60 * 1000).unref();
  setInterval(run, 30 * 60 * 1000).unref();
};

/** What the farmer is told when a vet sends a vaccination. */
const vaccinationMessage = (vetName, data) => {
  const animal = animalText({ animal_type: data.animalType, animal_tag: data.animalTag });
  const vet = doctorName(vetName);
  return {
    title_en: 'Vaccination Advice',
    title_ur: 'ویکسین کا مشورہ',
    message_en: `${vet} advised ${data.vaccineName} for ${animal.en}. Tap to see it.`,
    message_ur: `${vet} نے ${animal.ur} کے لیے ${VACCINES_URDU[data.vaccineName] || data.vaccineName} ویکسین کا مشورہ دیا ہے۔ دیکھنے کے لیے ٹیپ کریں۔`
  };
};

module.exports = {
  VaccinationError,
  readVaccination,
  listVaccinations,
  addVaccination,
  completeVaccination,
  removeVaccination,
  listAnimals,
  saveFromMessage,
  importFromChat,
  sendVaccinationReminders,
  startVaccinationReminders,
  vaccinationMessage
};
