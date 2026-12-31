const express = require('express');
const router = express.Router();
const { sendNotification } = require('../services/notificationService');
const { requireSelf, requireVet } = require('../middleware/auth');
const { IS_VET } = require('../utils/accountSides');
const { isEnglishName, ENGLISH_NAME_ERROR, doctorName } = require('../utils/personName');
const { listConsultations, decideConsultation, sendConsultationError } = require('../services/consultationService');

module.exports = (pool, io) => {
  // Vet Directory
  router.get('/api/vets', async (req, res) => {
    try {
      const { district, ownerName } = req.query;
      let targetDistrict = district ? district.trim() : null;

      if (!targetDistrict && ownerName && req.user.district) {
        targetDistrict = req.user.district.trim();
      }

      const baseQuery = `
        SELECT id, full_name, district, specialization, experience_years, status, consultation_mode,
               avg_rating::float AS rating, COALESCE(total_reviews, 0) AS total_reviews
        FROM users u
        WHERE ${IS_VET('u')} AND id <> $1
      `; // Nobody consults themselves

      if (targetDistrict) {
        const districtRes = await pool.query(
          `${baseQuery} AND district ILIKE $2 ORDER BY full_name ASC`,
          [req.user.id, targetDistrict]
        );
        if (districtRes.rows.length > 0) {
          return res.status(200).json(districtRes.rows);
        }
      }

      const allRes = await pool.query(`${baseQuery} ORDER BY full_name ASC`, [req.user.id]);
      res.status(200).json(allRes.rows);
    } catch (err) {
      console.error('Error fetching vets:', err.message);
      res.status(500).json({ error: 'Failed to fetch veterinarians' });
    }
  });

  // GET Vet Profile
  router.get('/api/vet/profile', async (req, res) => {
    try {
      const vetId = req.user.id;
      const result = await pool.query(
        `SELECT id, full_name, email, phone_number, district, role, status,
                specialization, experience_years, pvmc_number, license_document_url,
                availability_schedule, consultation_mode, avg_rating::float AS rating
         FROM users WHERE id = $1`,
        [vetId]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Vet profile not found.' });
      }

      const vet = result.rows[0];

      // Dynamic stats
      const casesRes = await pool.query(
        `SELECT COUNT(*) FROM consultations WHERE vet_id = $1`,
        [vetId]
      );
      const casesCount = Number.parseInt(casesRes.rows[0].count) || 0;

      const prescriptionsRes = await pool.query(
        `SELECT COUNT(*) FROM messages m
         JOIN conversations c ON m.conversation_id = c.id
         WHERE c.vet_id = $1 AND m.is_prescription = true`,
        [vetId]
      );
      const prescriptionsCount = Number.parseInt(prescriptionsRes.rows[0].count) || 0;

      res.status(200).json({
        id: vet.id,
        fullName: vet.full_name,
        email: vet.email,
        phoneNumber: vet.phone_number,
        district: vet.district,
        specialization: vet.specialization || '',
        experienceYears: vet.experience_years || 0,
        pvmcNumber: vet.pvmc_number || '',
        licenseDocumentUrl: vet.license_document_url || '',
        availabilitySchedule: vet.availability_schedule || '',
        consultationMode: vet.consultation_mode || 'Chat + Video',
        status: vet.status,
        stats: {
          cases: casesCount,
          prescriptions: prescriptionsCount,
          rating: vet.rating
        }
      });
    } catch (err) {
      console.error('Error fetching vet profile:', err.message);
      res.status(500).json({ error: 'Failed to fetch vet profile.' });
    }
  });

  // UPDATE Vet Profile
  router.put('/api/vet/profile', async (req, res) => {
    try {
      const { email, phoneNumber, district, specialization,
              experienceYears, pvmcNumber, availabilitySchedule, consultationMode } = req.body;
      const fullName = String(req.body.fullName ?? '').trim();

      // The app sends the name with every setting, so an older Urdu name must not block the others
      if (fullName && !isEnglishName(fullName)) {
        const { rows: [saved] } = await pool.query('SELECT full_name FROM users WHERE id = $1', [req.user.id]);
        if (saved?.full_name !== fullName) return res.status(400).json({ error: ENGLISH_NAME_ERROR });
      }

      const result = await pool.query(
        `UPDATE users SET
          full_name = COALESCE($1, full_name),
          email = COALESCE($2, email),
          phone_number = COALESCE($3, phone_number),
          district = COALESCE($4, district),
          specialization = COALESCE($5, specialization),
          experience_years = COALESCE($6, experience_years),
          pvmc_number = COALESCE($7, pvmc_number),
          availability_schedule = $8,
          consultation_mode = $9
        WHERE id = $10
        RETURNING id, full_name, email, phone_number, district, specialization,
                  experience_years, pvmc_number, availability_schedule, consultation_mode, status`,
        [
          fullName || null, email || null, phoneNumber || null, district || null,
          specialization || null, experienceYears ? Number.parseInt(experienceYears) : null,
          pvmcNumber || null, availabilitySchedule || null,
          consultationMode || 'Chat + Video', req.user.id
        ]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Vet not found.' });
      }

      const vet = result.rows[0];
      res.status(200).json({
        message: 'Profile updated successfully!',
        profile: {
          id: vet.id,
          fullName: vet.full_name,
          email: vet.email,
          phoneNumber: vet.phone_number,
          district: vet.district,
          specialization: vet.specialization || '',
          experienceYears: vet.experience_years || 0,
          pvmcNumber: vet.pvmc_number || '',
          availabilitySchedule: vet.availability_schedule || '',
          consultationMode: vet.consultation_mode || 'Chat + Video',
          status: vet.status
        }
      });
    } catch (err) {
      console.error('Error updating vet profile:', err.message);
      res.status(500).json({ error: 'Failed to update vet profile.' });
    }
  });

  // Get Vet Consultations
  router.get('/api/consultations/vet/:id', requireSelf('id'), async (req, res) => {
    try {
      res.json({ success: true, consultations: await listConsultations(pool, 'vet', req.user.id) });
    } catch (err) {
      sendConsultationError(res, err, 'Failed to fetch consultations');
    }
  });

  // Accept or decline a consultation request
  router.put('/api/consultations/:id/status', requireVet, async (req, res) => {
    try {
      const consultation = await decideConsultation({
        pool, io, vet: req.user, id: Number.parseInt(req.params.id, 10) || 0, status: req.body?.status
      });
      res.status(200).json({ success: true, consultation });
    } catch (err) {
      sendConsultationError(res, err, 'Failed to update consultation status');
    }
  });

  // Get Vet Prescriptions
  router.get('/api/vet/prescriptions', async (req, res) => {
    try {
      let query = `
        SELECT m.*, u.full_name as farmer_name
        FROM messages m
        JOIN conversations c ON m.conversation_id = c.id
        JOIN users u ON c.farmer_id = u.id
        WHERE m.is_prescription = true AND c.vet_id = $1
      `;
      query += ` ORDER BY m.created_at DESC`;
      const result = await pool.query(query, [req.user.id]);
      res.status(200).json(result.rows);
    } catch (err) {
      res.status(500).json({ error: 'Server error fetching prescriptions' });
    }
  });

  // Search Farmers for Prescription Form
  router.get('/api/vet/farmers', async (req, res) => {
    try {
      const normalizedSearch = String(req.query.search || '').trim();
      if (normalizedSearch.length < 2) {
        return res.json({ farmers: [] });
      }

      const result = await pool.query(
        `SELECT id, full_name, phone_number, district
         FROM users
         WHERE full_name ILIKE $1
           AND (
             EXISTS (
               SELECT 1
               FROM conversations c
               WHERE c.farmer_id = users.id AND c.vet_id = $2
             )
             OR EXISTS (
               SELECT 1
               FROM consultations consultation
               WHERE consultation.farmer_id = users.id AND consultation.vet_id = $2
             )
           )
         ORDER BY full_name ASC
         LIMIT 10`,
        [`%${normalizedSearch}%`, req.user.id]
      );
      res.json({ farmers: result.rows });
    } catch (err) {
      console.error('Error fetching farmers for prescription form:', err);
      res.status(500).json({ error: 'Failed to fetch farmers' });
    }
  });

  // Create Vet Prescription
  router.post('/api/vet/prescriptions', async (req, res) => {
    try {
      const { farmerId, farmerName, animal, diagnosis, diagnosisUrdu, medicines, notes } = req.body;
      if ((!farmerId && !farmerName) || !diagnosis || typeof diagnosis !== 'string' || diagnosis.trim().length < 2) {
        return res.status(400).json({ error: 'A valid farmer and clinical diagnosis (minimum 2 characters) are required.' });
      }

      if (!medicines || !Array.isArray(medicines) || medicines.length === 0) {
        return res.status(400).json({ error: 'At least one medicine must be added to the prescription.' });
      }

      const validMedicines = medicines.filter(m => m && typeof m.name === 'string' && m.name.trim().length > 0);
      if (validMedicines.length === 0) {
        return res.status(400).json({ error: 'Please enter a valid medicine name.' });
      }

      const resolvedVetId = req.user.id;

      // Someone who registered as a vet only counts as a farmer when they have a case with this vet
      const canBePatient = `id <> $2 AND (role = 'farmer' OR EXISTS (
        SELECT 1 FROM conversations c WHERE c.farmer_id = users.id AND c.vet_id = $2))`;
      const farmerRes = farmerId
        ? await pool.query(`SELECT id, full_name FROM users WHERE id = $1 AND ${canBePatient}`, [farmerId, resolvedVetId])
        : await pool.query(`SELECT id, full_name FROM users WHERE full_name ILIKE $1 AND ${canBePatient}`, [farmerName.trim(), resolvedVetId]);
      if (farmerRes.rows.length === 0) {
        return res.status(404).json({ error: 'Farmer not found. Select a registered farmer and try again.' });
      }
      const resolvedFarmerId = farmerRes.rows[0].id;

      let convRes = await pool.query(
        // The open case first, so a new prescription does not land in a closed one
        `SELECT conv.* FROM conversations conv LEFT JOIN consultations c ON c.id = conv.consultation_id
         WHERE conv.farmer_id = $1 AND conv.vet_id = $2
         ORDER BY (c.status = 'approved') DESC NULLS LAST, conv.id DESC LIMIT 1`,
        [resolvedFarmerId, resolvedVetId]
      );
      if (convRes.rows.length === 0) {
        convRes = await pool.query(
          "INSERT INTO conversations (farmer_id, vet_id, status) VALUES ($1, $2, 'active') RETURNING *",
          [resolvedFarmerId, resolvedVetId]
        );
      }
      const conversationId = convRes.rows[0].id;

      const prescriptionData = {
        diagnosis: diagnosis,
        diagnosisUrdu: diagnosisUrdu || '',
        animal: animal || '',
        medicines: (medicines || []).map(m => ({
          name: m.name,
          dosage: m.dose || m.dosage || '',
          frequency: m.frequency || '',
          duration: m.days ? `${m.days} days` : (m.duration || '')
        })),
        notes: notes || '',
        createdAt: new Date().toISOString()
      };

      const result = await pool.query(
        `INSERT INTO messages (conversation_id, sender_id, message, is_prescription, prescription_data)
         VALUES ($1, $2, $3, true, $4) RETURNING *`,
        [
          conversationId,
          resolvedVetId,
          `Prescription: ${diagnosis}`,
          JSON.stringify(prescriptionData)
        ]
      );
      const createdPrescription = result.rows[0];

      // Notify farmer of new prescription
      try {
        const convRes = await pool.query('SELECT farmer_id FROM conversations WHERE id = $1', [conversationId]);
        if (convRes.rows.length > 0 && convRes.rows[0].farmer_id) {
          const farmerId = convRes.rows[0].farmer_id;
          const vetRes = await pool.query('SELECT full_name FROM users WHERE id = $1', [resolvedVetId]);
          const vetName = vetRes.rows[0]?.full_name || 'Veterinarian';

          await sendNotification({
            pool,
            io,
            userId: farmerId,
            type: 'prescription',
            title_en: 'New Prescription Issued',
            title_ur: 'نیا نسخہ جاری کیا گیا',
            message_en: `${doctorName(vetName)} issued a new prescription for your animal.`,
            message_ur: `${doctorName(vetName)} نے آپ کے جانور کے لیے دوا تجویز کی ہے۔`,
            data: {
              conversationId,
              prescriptionId: createdPrescription.id,
              targetScreen: 'Chat'
            }
          });
        }
      } catch (notifErr) {
        console.error('Failed to notify farmer of prescription:', notifErr.message);
      }

      res.status(201).json({ success: true, prescription: createdPrescription });
    } catch (err) {
      console.error('Error creating prescription:', err);
      res.status(500).json({ error: 'Failed to create prescription' });
    }
  });

  // Delete Prescription
  router.delete('/api/vet/prescriptions/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const result = await pool.query(
        `UPDATE messages SET is_prescription = false
         WHERE id = $1 AND conversation_id IN (SELECT id FROM conversations WHERE vet_id = $2)
         RETURNING *`,
        [id, req.user.id]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Prescription not found' });
      }
      res.status(200).json({ success: true, message: 'Prescription deleted successfully' });
    } catch (err) {
      console.error('Error deleting prescription:', err);
      res.status(500).json({ error: 'Failed to delete prescription' });
    }
  });

  return router;
};
