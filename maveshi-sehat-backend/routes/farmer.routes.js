const express = require('express');
const router = express.Router();
const multer = require('multer');
const { randomInt } = require('crypto');
const path = require('path');
const { ScanUnavailableError, scanPhoto } = require('../services/diseaseScanService');
const { cleanTag, findAnimal, isSameSpecies, newScanId } = require('../services/animalIds');
const { persistUploadedFile, MAX_UPLOAD_BYTES } = require('../utils/fileStore');
const {
  listConsultations, getConsultation, removeConsultation, sendConsultationError
} = require('../services/consultationService');

const scanStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + randomInt(1e9);
    cb(null, 'scan-' + uniqueSuffix + path.extname(file.originalname));
  }
});
const scanUpload = multer({ storage: scanStorage, limits: { fileSize: MAX_UPLOAD_BYTES } });

function getTimeAgo(date) {
  const seconds = Math.floor((new Date() - new Date(date)) / 1000);
  let interval = Math.floor(seconds / 31536000);

  if (interval >= 1) return interval === 1 ? '1 year ago' : `${interval} years ago`;
  interval = Math.floor(seconds / 2592000);
  if (interval >= 1) return interval === 1 ? '1 month ago' : `${interval} months ago`;
  interval = Math.floor(seconds / 604800);
  if (interval >= 1) return interval === 1 ? '1 week ago' : `${interval} weeks ago`;
  interval = Math.floor(seconds / 86400);
  if (interval >= 1) return interval === 1 ? '1 day ago' : `${interval} days ago`;
  interval = Math.floor(seconds / 3600);
  if (interval >= 1) return interval === 1 ? '1 hour ago' : `${interval} hours ago`;
  interval = Math.floor(seconds / 60);
  if (interval >= 1) return interval === 1 ? '1 minute ago' : `${interval} minutes ago`;
  return 'just now';
}

const { saveBase64Image } = require('../utils/routeHelpers');
const { sendNotification } = require('../services/notificationService');
const { requireSelf, isAdminRole } = require('../middleware/auth');
const { IS_VET } = require('../utils/accountSides');
const { checkForOutbreak, getConfidenceThreshold } = require('../services/adminAlerts');
const { normalizePhoneNumber } = require('../utils/phone');
const { isEnglishName, ENGLISH_NAME_ERROR } = require('../utils/personName');

module.exports = (pool, io) => {
  // Update the farmer's own profile. The email stays fixed because it receives login and reset codes.
  router.put('/api/farmer/profile', async (req, res) => {
    if (isAdminRole(req.user.role)) return res.status(403).json({ error: 'Access denied.' });
    try {
      const fullName = String(req.body.fullName ?? '').trim();
      const phone = normalizePhoneNumber(req.body.phoneNumber);
      const district = String(req.body.district ?? '').trim();

      if (fullName.length < 3 || fullName.length > 100) {
        return res.status(400).json({ error: 'Name must be between 3 and 100 characters long.' });
      }
      if (!isEnglishName(fullName)) return res.status(400).json({ error: ENGLISH_NAME_ERROR });
      if (!/^03\d{9}$/.test(phone)) {
        return res.status(400).json({ error: 'Please enter a valid Pakistani mobile number (e.g. 03001234567).' });
      }
      if (district.length > 50) {
        return res.status(400).json({ error: 'District must be at most 50 characters long.' });
      }

      const taken = await pool.query(
        'SELECT 1 FROM users WHERE phone_number IN ($1, $2) AND id <> $3',
        [phone, `+92${phone.slice(1)}`, req.user.id]
      );
      if (taken.rows.length > 0) {
        return res.status(409).json({ error: 'This phone number is already used by another account.' });
      }

      const { rows: [user] } = await pool.query(
        'UPDATE users SET full_name = $1, phone_number = $2, district = $3 WHERE id = $4 RETURNING id, full_name, email, phone_number, district',
        [fullName, phone, district || null, req.user.id]
      );
      res.status(200).json({
        message: 'Profile updated successfully!',
        profile: { id: user.id, fullName: user.full_name, email: user.email, phoneNumber: user.phone_number, district: user.district || '' }
      });
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'This phone number is already used by another account.' });
      console.error('Error updating farmer profile:', err.message);
      res.status(500).json({ error: 'Failed to update profile.' });
    }
  });

  // Farmer Dashboard Stats
  router.get('/api/dashboard-stats', async (req, res) => {
    try {
      const totalScansRes = await pool.query(
        'SELECT COUNT(*) FROM detections WHERE owner_id = $1',
        [req.user.id]
      );
      const aiScans = Number.parseInt(totalScansRes.rows[0].count) || 0;

      const healthyScansRes = await pool.query(
        "SELECT COUNT(*) FROM detections WHERE owner_id = $1 AND (disease LIKE 'Healthy%' OR disease = 'BCS Normal')",
        [req.user.id]
      );
      const healthyCount = Number.parseInt(healthyScansRes.rows[0].count) || 0;

      const healthyPercentage = aiScans > 0 ? Math.round((healthyCount / aiScans) * 100) : 0;

      const distinctAnimalsRes = await pool.query(
        'SELECT COUNT(DISTINCT animal_type) FROM detections WHERE owner_id = $1',
        [req.user.id]
      );
      const livestock = Number.parseInt(distinctAnimalsRes.rows[0].count) || 0;

      const recentScansRes = await pool.query(
        'SELECT * FROM detections WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 5',
        [req.user.id]
      );

      const recentScans = recentScansRes.rows.map((row) => {
        let severity = 'Low';
        let icon = 'check-circle';
        let color = '#4CB85C';
        let bg = '#E8F8EA';

        if (row.risk_level === 'High') {
          severity = 'High';
          icon = 'alert-circle';
          color = '#FF4D4D';
          bg = '#FFEBEB';
        } else if (row.risk_level === 'Medium') {
          severity = 'Medium';
          icon = 'alert-triangle';
          color = '#FFB020';
          bg = '#FFF5E5';
        }

        let displayTitle = row.disease;
        if (row.disease === 'LSD') displayTitle = 'Lumpy Skin Disease';
        else if (row.disease === 'FMD') displayTitle = 'Foot & Mouth Disease';
        else if (row.disease === 'BCS Normal') displayTitle = 'Healthy (BCS Normal)';

        const timeDiff = getTimeAgo(row.created_at);

        return {
          id: row.id,
          title: displayTitle,
          time: timeDiff,
          percentage: Math.round(row.confidence),
          severity,
          icon,
          color,
          bg
        };
      });

      res.status(200).json({
        stats: {
          livestock,
          aiScans,
          healthy: healthyPercentage
        },
        recentScans
      });
    } catch (err) {
      console.error('Error fetching dashboard stats:', err.message);
      res.status(500).json({ error: 'Server error fetching dashboard stats' });
    }
  });

  // Get Detections by Owner
  router.get('/api/detections', async (req, res) => {
    try {
      const result = await pool.query(
        'SELECT * FROM detections WHERE owner_id = $1 ORDER BY created_at DESC',
        [req.user.id]
      );

      const records = result.rows.map(row => {
        const isHealthy = row.disease.startsWith('Healthy') || row.disease === 'BCS Normal';
        let severityColor = '#4CB85C';
        let severityBg = '#E8F8EA';
        if (row.risk_level === 'High') {
          severityColor = '#FF4D4D';
          severityBg = '#FFEBEB';
        } else if (row.risk_level === 'Medium') {
          severityColor = '#FFB020';
          severityBg = '#FFF5E5';
        }

        const createdAtDate = row.created_at ? new Date(row.created_at) : new Date();
        const formattedDate = createdAtDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ', ' + createdAtDate.toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' });

        let imageFullUrl = row.image_url;
        if (imageFullUrl && !imageFullUrl.startsWith('http')) {
          imageFullUrl = `https://maveshi-sehat-api.onrender.com${imageFullUrl.startsWith('/') ? '' : '/'}${imageFullUrl}`;
        }

        return {
          id: row.id,
          animalId: row.animal_tag || row.id,
          animalType: row.animal_type,
          disease: row.disease,
          diseaseUrdu: row.disease_urdu || (isHealthy ? 'صحت مند' : row.disease),
          confidence: row.confidence ? `${Number.parseFloat(row.confidence).toFixed(1)}%` : '0%',
          timeAgo: formattedDate,
          date: formattedDate,
          risk: row.risk_level === 'High' ? 'High Risk' : (row.risk_level === 'Medium' ? 'Medium Risk' : 'Low Risk'),
          status: row.status || (isHealthy ? 'Healthy' : 'Active'),
          icon: isHealthy ? 'check-circle' : (row.risk_level === 'High' ? 'alert-circle' : 'trending-up'),
          color: severityColor,
          bg: severityBg,
          uri: imageFullUrl,
          imageUrl: imageFullUrl,
          description: row.description || '',
          needsVetReview: row.needs_vet_review === true,
          descriptionUrdu: row.description_urdu,
          breed: row.breed,
          details: row.details,
          firstAid: row.first_aid || [],
          firstAidUrdu: row.first_aid_urdu || []
        };
      });

      res.status(200).json(records);
    } catch (err) {
      console.error('Error fetching detections:', err.message);
      res.status(500).json({ error: 'Server error fetching detections' });
    }
  });

  // Save Animal Detection
  router.post('/api/detections', async (req, res) => {
    try {
      const {
        id, animalType, disease, diseaseUrdu, confidence,
        riskLevel, imageUrl, description, firstAid, province
      } = req.body;
      const ownerName = req.user.full_name;

      if (!id || !animalType || !disease) {
        return res.status(400).json({ error: 'Missing required parameters (id, animalType, disease)' });
      }

      const existing = await pool.query('SELECT * FROM detections WHERE id = $1', [id]);
      if (existing.rows.length > 0) {
        if (existing.rows[0].owner_id !== req.user.id) {
          return res.status(409).json({ error: 'This animal ID is already in use. Please choose another.' });
        }
        return res.status(200).json({ message: 'Record already exists', record: existing.rows[0] });
      }

      const result = await pool.query(
        `INSERT INTO detections (
          id, owner_name, animal_type, disease, confidence, risk_level, 
          image_url, description, first_aid, disease_urdu, province, status, owner_id, needs_vet_review, animal_tag
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING *`,
        [
          id,
          ownerName,
          animalType,
          disease,
          confidence || 0,
          riskLevel || 'Low',
          imageUrl || null,
          description || null,
          firstAid || [],
          diseaseUrdu || null,
          province || null,
          disease === 'Healthy' ? 'Healthy' : 'Active',
          req.user.id,
          false,
          id
        ]
      );

      res.status(201).json(result.rows[0]);
    } catch (err) {
      console.error('Error saving detection:', err.message);
      res.status(500).json({ error: 'Server error saving detection' });
    }
  });

  // AI disease scan
  router.post('/api/ai/scan-disease', scanUpload.single('image'), async (req, res) => {
    try {
      const { province, animalId, sameAnimal } = req.body;
      const ownerName = req.user.full_name;

      // 1. Check User Subscription & Free Scan Allowance (Max 10 Free Scans)
      const effectiveUserId = req.user.id;
      let userSubData = null;
      if (effectiveUserId) {
        try {
          const uRes = await pool.query(
            'SELECT id, scans_used, subscription_status, subscription_expires_at FROM users WHERE id = $1',
            [effectiveUserId]
          );
          if (uRes.rows.length > 0) {
            userSubData = uRes.rows[0];
            let status = userSubData.subscription_status || 'free';
            const scansUsed = Number.parseInt(userSubData.scans_used, 10) || 0;

            if (status === 'active' && userSubData.subscription_expires_at && new Date(userSubData.subscription_expires_at) < new Date()) {
              status = 'expired';
              await pool.query('UPDATE users SET subscription_status = $1 WHERE id = $2', ['expired', effectiveUserId]);
            }

            if (status === 'pending_approval' && scansUsed >= 10) {
              return res.status(403).json({
                error: 'Your payment proof is currently under review by Admin. Access will be unlocked as soon as verified.',
                limitReached: true,
                pendingApproval: true,
                scansUsed,
                maxFreeScans: 10
              });
            }

            if ((status === 'free' || status === 'expired') && scansUsed >= 10) {
              return res.status(403).json({
                error: 'You have exhausted your 10 free AI scans. Please subscribe for unlimited scans.',
                limitReached: true,
                requiresSubscription: true,
                scansUsed,
                maxFreeScans: 10
              });
            }
          }
        } catch (subErr) {
          console.warn('Subscription check warning in scan:', subErr.message);
        }
      }

      // The app says whether the farmer confirmed that this is the animal already saved under the ID.
      // Older versions do not, and are not asked.
      const tag = cleanTag(animalId);
      const savedAnimal = tag && sameAnimal ? await findAnimal(pool, req.user.id, tag) : undefined;
      if (savedAnimal && sameAnimal !== 'yes') {
        return res.status(409).json({ code: 'ANIMAL_ID_USED', error: 'This animal ID is already saved.', animal: { id: tag, ...savedAnimal } });
      }

      let imageFilePath = null;
      let publicImageUrl = null;

      const host = req.get('host');
      const protocol = req.protocol === 'https' || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
      const baseUrl = `${protocol}://${host}`;

      if (req.file) {
        imageFilePath = req.file.path;
        publicImageUrl = `${baseUrl}/uploads/${req.file.filename}`;
        await persistUploadedFile(pool, req.file.filename, imageFilePath, req.file.mimetype);
      } else if (req.body.imageBase64) {
        ({ url: publicImageUrl, filePath: imageFilePath } = await saveBase64Image(pool, req, req.body.imageBase64, 'scan-b64'));
      } else {
        return res.status(400).json({ error: 'Please provide an image file or base64 image data.' });
      }

      const diagnosis = await scanPhoto(imageFilePath);
      const fullPublicImageUrl = publicImageUrl && !publicImageUrl.startsWith('http')
        ? `https://maveshi-sehat-api.onrender.com${publicImageUrl.startsWith('/') ? '' : '/'}${publicImageUrl}`
        : publicImageUrl;

      // No animal, or too unclear to judge: not saved and not counted
      if (!diagnosis.isCattle) {
        return res.status(200).json({ success: true, diagnosis: { ...diagnosis, imageUrl: fullPublicImageUrl } });
      }

      const finalSpecies = diagnosis.animalType;

      if (savedAnimal && !isSameSpecies(savedAnimal.type, finalSpecies)) {
        return res.status(409).json({ code: 'ANIMAL_TYPE_DIFFERS', error: 'This ID belongs to another kind of animal. Please use a different ID.' });
      }

      const assignedAnimalId = tag || `${finalSpecies.toUpperCase()}-${randomInt(100, 1000)}`;
      const recordId = newScanId();

      // Insert record directly into database
      const insertQuery = `
        INSERT INTO detections (
          id, owner_name, animal_type, disease, confidence, risk_level,
          image_url, description, first_aid, disease_urdu, province, status, owner_id, needs_vet_review, animal_tag,
          description_urdu, first_aid_urdu, breed, details
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
        RETURNING *;
      `;

      const confNumber = Number.parseFloat(diagnosis.confidence.replace('%', '')) || 0;
      const needsVetReview = diagnosis.isDisputed || confNumber < await getConfidenceThreshold(pool);
      const statusValue = diagnosis.detected ? 'Active' : 'Healthy';

      const dbRes = await pool.query(insertQuery, [
        recordId,
        ownerName,
        finalSpecies,
        diagnosis.status,
        confNumber,
        diagnosis.riskLevel,
        publicImageUrl,
        diagnosis.description,
        diagnosis.firstAid,
        diagnosis.urdu,
        province,
        statusValue,
        req.user.id,
        needsVetReview,
        assignedAnimalId,
        diagnosis.descriptionUrdu,
        diagnosis.firstAidUrdu,
        diagnosis.breed?.slice(0, 100),
        JSON.stringify(diagnosis.details)
      ]);

      if (diagnosis.detected) {
        void checkForOutbreak(pool, { disease: diagnosis.status, district: req.user.district });
      }

      // Increment scans_used for user upon valid livestock diagnosis
      let currentScansUsed = (userSubData?.scans_used || 0);
      if (effectiveUserId) {
        try {
          const updateRes = await pool.query(
            'UPDATE users SET scans_used = COALESCE(scans_used, 0) + 1 WHERE id = $1 RETURNING scans_used',
            [effectiveUserId]
          );
          if (updateRes.rows.length > 0) {
            currentScansUsed = updateRes.rows[0].scans_used;
          }
        } catch (incErr) {
          console.warn('Could not increment scans_used:', incErr.message);
        }
      }

      // Emit realtime websocket event if IO is present
      if (io) {
        io.to(`user_${req.user.id}`).emit('new_detection', dbRes.rows[0]);
      }

      res.status(200).json({
        success: true,
        record: dbRes.rows[0],
        scansUsed: currentScansUsed,
        maxFreeScans: 10,
        scansRemaining: Math.max(0, 10 - currentScansUsed),
        isUnlimited: userSubData?.subscription_status === 'active' || userSubData?.subscription_status === 'lifetime',
        diagnosis: {
          ...diagnosis,
          needsVetReview,
          animalId: assignedAnimalId,
          recordId: recordId,
          imageUrl: fullPublicImageUrl
        }
      });
    } catch (err) {
      if (err instanceof ScanUnavailableError) {
        console.error('❌ Scan not possible:', err.message);
        return res.status(503).json({ error: 'The photo could not be checked. Please try again.' });
      }
      console.error('Scan Disease API Error:', err);
      res.status(500).json({ error: err.message || 'Error processing AI disease scan' });
    }
  });

  // Helper validator & normalizer for ISO / standard date strings
  function normalizeAppointmentDate(dateStr) {
    if (!dateStr || typeof dateStr !== 'string') return null;
    const trimmed = dateStr.trim();
    // Match YYYY-MM-DD or YYYY-DD-MM with optional time
    const regex = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/;
    const match = trimmed.match(regex);
    if (!match) {
      const parsed = new Date(trimmed);
      return !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : null;
    }

    let y = Number.parseInt(match[1], 10);
    let m = Number.parseInt(match[2], 10);
    let d = Number.parseInt(match[3], 10);
    let hh = match[4] !== undefined ? Number.parseInt(match[4], 10) : 14;
    let mm = match[5] !== undefined ? Number.parseInt(match[5], 10) : 30;
    let ss = match[6] !== undefined ? Number.parseInt(match[6], 10) : 0;

    // Smart auto-correction: if user swapped month and day (e.g. 2026-30-12)
    if (m > 12 && d <= 12) {
      const temp = m;
      m = d;
      d = temp;
    }

    // Auto-advance past years (e.g. user typed 2024 instead of 2026)
    const currentYear = new Date().getFullYear();
    if (y < currentYear) {
      y = currentYear;
    }

    // Format single-digit afternoon hour (e.g. "2:30" => 14:30)
    if (hh >= 1 && hh <= 6) {
      hh += 12;
    }

    if (m < 1 || m > 12 || d < 1 || d > 31) return null;

    const pad = (n) => String(n).padStart(2, '0');
    return `${y}-${pad(m)}-${pad(d)} ${pad(hh)}:${pad(mm)}:${pad(ss)}`;
  }

  // Create Consultation Request
  router.post('/api/consultations', async (req, res) => {
    try {
      const {
        vet_id,
        vetId,
        type,
        consultType,
        ai_record_data,
        appointment_date,
        appointmentDate,
        reason
      } = req.body;

      // 1. The consultation always belongs to the caller
      const resolvedFarmerId = req.user.id;

      // 2. The chosen veterinarian must be a verified one
      const { rows: [vet] } = await pool.query(
        `SELECT id FROM users u WHERE id = $1 AND id <> $2 AND ${IS_VET('u')}`,
        [Number.parseInt(vet_id || vetId, 10) || 0, req.user.id]
      );
      if (!vet) {
        return res.status(400).json({
          error: 'Please select a veterinarian for this consultation.',
          errorUrdu: 'برائے مہربانی مشاورت کے لیے ڈاکٹر کا انتخاب کریں۔'
        });
      }
      const resolvedVetId = vet.id;

      // A follow-up continues a closed case with the same vet, and there is only one open at a time
      const followUpOf = Number.parseInt(req.body.follow_up_of, 10) || null;
      let earlierCase = null;
      if (followUpOf) {
        ({ rows: [earlierCase] } = await pool.query(
          "SELECT id, ai_record_data FROM consultations WHERE id = $1 AND farmer_id = $2 AND vet_id = $3 AND status = 'completed'",
          [followUpOf, resolvedFarmerId, resolvedVetId]
        ));
        if (!earlierCase) return res.status(404).json({ error: 'The earlier consultation was not found.' });
        const { rowCount } = await pool.query(
          "SELECT 1 FROM consultations WHERE follow_up_of = $1 AND status IN ('pending', 'approved')", [followUpOf]
        );
        if (rowCount) {
          return res.status(409).json({ error: 'A follow-up for this case is already open.', code: 'FOLLOW_UP_OPEN' });
        }
      }

      // 3. Normalize Consultation Type (handles online_chat, video_consult, physical_appointment, etc.)
      const rawType = (type || consultType || 'chat').toString().toLowerCase().trim();
      let normalizedType = 'chat';
      if (rawType.includes('video')) {
        normalizedType = 'video';
      } else if (rawType.includes('physical') || rawType.includes('clinic') || rawType.includes('in_person') || rawType.includes('appointment')) {
        normalizedType = 'physical';
      } else {
        normalizedType = 'chat';
      }

      // 4. Physical appointment date handling & smart normalizer
      let finalApptDate = null;
      if (normalizedType === 'physical') {
        const rawAppt = appointment_date || appointmentDate;
        if (!rawAppt || !rawAppt.trim()) {
          return res.status(400).json({
            error: 'Physical appointments require a designated appointment date and time.',
            errorUrdu: 'بالمشافہ ملاقات کے لیے تاریخ اور وقت کا انتخاب لازمی ہے۔'
          });
        }

        finalApptDate = normalizeAppointmentDate(rawAppt);
        if (!finalApptDate) {
          return res.status(400).json({
            error: 'Invalid appointment date format. Please choose a valid date and time.',
            errorUrdu: 'ملاقات کی تاریخ درست نہیں۔ برائے مہربانی درست تاریخ اور وقت منتخب کریں۔'
          });
        }

        // The farmer entered Pakistani clock time; the server runs in another time zone
        const apptTimestamp = new Date(`${finalApptDate.replace(' ', 'T')}+05:00`).getTime();
        // Allow up to 2 hours in the past for grace period/time zone differences
        if (apptTimestamp < Date.now() - 2 * 60 * 60 * 1000) {
          return res.status(400).json({
            error: 'Appointment date and time cannot be in the past.',
            errorUrdu: 'ملاقات کا وقت گزر چکا ہے۔ برائے مہربانی موجودہ یا آئندہ کا وقت منتخب کریں۔'
          });
        }
        // Disallow dates more than 6 months ahead
        const maxFuture = Date.now() + 180 * 24 * 60 * 60 * 1000;
        if (apptTimestamp > maxFuture) {
          return res.status(400).json({
            error: 'Appointments cannot be scheduled more than 6 months in advance.',
            errorUrdu: 'ملاقات 6 ماہ سے زیادہ آگے شیڈول نہیں کی جا سکتی۔'
          });
        }
      }

      const finalReason = reason && reason.trim().length >= 3
        ? reason.trim()
        : 'Livestock health consultation requested via mobile application.';

      // Prevent duplicate double-booking from rapid clicks within 15 seconds
      const duplicateCheck = await pool.query(
        `SELECT c.*, conv.id as conversation_id
         FROM consultations c
         LEFT JOIN conversations conv ON conv.consultation_id = c.id
         WHERE c.farmer_id = $1 AND c.vet_id = $2 AND c.type = $3
           AND c.created_at > NOW() - INTERVAL '15 seconds'
         ORDER BY c.id DESC LIMIT 1`,
        [resolvedFarmerId, resolvedVetId, normalizedType]
      );
      if (duplicateCheck.rows.length > 0) {
        return res.status(200).json({
          success: true,
          message: 'Consultation request already placed.',
          consultation: duplicateCheck.rows[0],
          conversation: { id: duplicateCheck.rows[0].conversation_id }
        });
      }

      const record = ai_record_data || earlierCase?.ai_record_data || null;
      const result = await pool.query(
        `INSERT INTO consultations (farmer_id, vet_id, type, ai_record_data, appointment_date, reason, status, follow_up_of)
         VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7)
         RETURNING *`,
        [resolvedFarmerId, resolvedVetId, normalizedType, record ? JSON.stringify(record) : null, finalApptDate, finalReason, followUpOf]
      );

      const createdConsultation = result.rows[0];

      // Auto-create an isolated conversation record for this specific consultation
      let createdConversation = null;
      try {
        const convRes = await pool.query(
          `INSERT INTO conversations (farmer_id, vet_id, consultation_id, status)
           VALUES ($1, $2, $3, 'active')
           RETURNING *`,
          [resolvedFarmerId, resolvedVetId, createdConsultation.id]
        );
        createdConversation = convRes.rows[0];
        createdConsultation.conversation_id = createdConversation.id;
      } catch (convErr) {
        console.warn('Auto conversation create warning:', convErr.message);
      }

      // Realtime websocket emit
      if (io) {
        io.to(`user_${resolvedFarmerId}`).to(`user_${resolvedVetId}`).emit('new_consultation', createdConsultation);
      }

      // Notify Vet in real-time
      try {
        const farmerDisplayName = req.user.full_name;

        await sendNotification({
          pool,
          io,
          userId: resolvedVetId,
          type: 'consultation',
          title_en: 'New Consultation Request',
          title_ur: 'نئی مشاورت کی درخواست',
          message_en: `${farmerDisplayName} requested a ${normalizedType} consultation.`,
          message_ur: `${farmerDisplayName} نے ${normalizedType === 'physical' ? 'فزیکل وزٹ' : (normalizedType === 'video' ? 'ویڈیو' : 'آن لائن چیٹ')} مشاورت کی درخواست کی ہے۔`,
          data: {
            consultationId: createdConsultation.id,
            farmerId: resolvedFarmerId,
            targetScreen: 'VetConsultations'
          }
        });
      } catch (notifErr) {
        console.warn('Consultation notification warning:', notifErr.message);
      }

      return res.status(201).json({
        success: true,
        message: 'Consultation request submitted successfully',
        consultation: createdConsultation,
        conversationId: createdConversation?.id || null
      });
    } catch (err) {
      console.error('Create Consultation Error:', err);
      res.status(500).json({ error: err.message || 'Error creating consultation request' });
    }
  });

  // Get Farmer Consultations
  router.get('/api/consultations/farmer/:id', requireSelf('id'), async (req, res) => {
    try {
      res.json({ success: true, consultations: await listConsultations(pool, 'farmer', req.user.id) });
    } catch (err) {
      sendConsultationError(res, err, 'Failed to fetch consultations');
    }
  });

  // One consultation, for the case details screen
  router.get('/api/consultations/:id', async (req, res) => {
    try {
      const details = await getConsultation(pool, req.user, Number.parseInt(req.params.id, 10) || 0);
      if (!details) return res.status(404).json({ error: 'Consultation not found' });
      res.json(details);
    } catch (err) {
      sendConsultationError(res, err, 'Failed to fetch the consultation');
    }
  });

  // Remove a consultation from the caller's list, or cancel a request that was not answered yet
  router.delete('/api/consultations/:id', async (req, res) => {
    try {
      const consultation = await removeConsultation({ pool, io, user: req.user, id: Number.parseInt(req.params.id, 10) || 0 });
      res.status(200).json({ success: true, consultation });
    } catch (err) {
      sendConsultationError(res, err, 'Failed to remove the consultation');
    }
  });

  // Delete Animal Health Record / Detection
  router.delete('/api/detections/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const result = await pool.query(
        'DELETE FROM detections WHERE id = $1 AND owner_id = $2 RETURNING *',
        [id, req.user.id]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Record not found' });
      }
      res.status(200).json({ success: true, message: 'Animal health record deleted successfully' });
    } catch (err) {
      console.error('Error deleting detection:', err);
      res.status(500).json({ error: 'Failed to delete health record' });
    }
  });

  return router;
};
