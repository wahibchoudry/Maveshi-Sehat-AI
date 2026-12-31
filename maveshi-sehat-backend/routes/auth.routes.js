const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const multer = require('multer');
const { randomInt } = require('crypto');
const path = require('path');
const mailService = require('../config/mail');
const { getOtpEmailHtml, getVetWelcomeEmailHtml, getResetPasswordEmailHtml } = require('../utils/emailTemplates');
const fs = require('fs');
const { persistUploadedFile, detectFileType, MAX_UPLOAD_BYTES } = require('../utils/fileStore');
const { normalizePhoneNumber } = require('../utils/phone');
const { isEnglishName, ENGLISH_NAME_ERROR, doctorName } = require('../utils/personName');
const { loginLimits, registerLimit, guestUploadLimit } = require('../utils/rateLimits');
const { alertAdmin } = require('../services/adminAlerts');
const { issueOtp, checkOtp, clearOtps } = require('../utils/otpStore');
const { findVetDetailsProblem, getSides, openFarmerSide } = require('../services/vetAccess');
const { signUserToken, identifyGuest, isAdminRole, isVetRole } = require('../middleware/auth');

const UNSUPPORTED_FILE = 'Only JPEG, JPG, PNG, and PDF files are allowed!';
const TOO_MANY_CODES = 'Too many codes requested. Please try again in an hour.';

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + randomInt(1e9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    const allowed = /^\.(jpeg|jpg|png|pdf)$/.test(path.extname(file.originalname).toLowerCase())
      && /^(image\/(jpeg|jpg|png)|application\/pdf)$/.test(file.mimetype);
    if (allowed) return cb(null, true);
    cb(Object.assign(new Error(UNSUPPORTED_FILE), { isUnsupportedFile: true }));
  }
});

module.exports = (pool) => {
  // Checks the emailed code in the request. Returns the cleaned email, or answers with a 400 and returns null.
  const verifyEmailCode = async (req, res) => {
    const { email, otp } = req.body;
    if (!email || !otp) {
      res.status(400).json({ error: 'Email and verification code are required.' });
      return null;
    }
    const cleanEmail = String(email).trim().toLowerCase();
    if (!(await checkOtp(pool, cleanEmail, String(otp).trim()))) {
      res.status(400).json({ error: 'Invalid or expired verification code. Please check it or request a new one.' });
      return null;
    }
    return cleanEmail;
  };

  // Upload license, cnic, or document
  router.post('/upload', identifyGuest(pool), guestUploadLimit, upload.any(), async (req, res) => {
    try {
      const file = (req.files && req.files.length > 0) ? req.files[0] : req.file;
      if (!file) {
        return res.status(400).json({ error: 'Please select a file to upload.' });
      }
      const fileType = detectFileType(file.path);
      if (!fileType) {
        fs.unlinkSync(file.path);
        return res.status(400).json({ error: UNSUPPORTED_FILE });
      }
      const host = req.get('host');
      const protocol = (host && host.includes('onrender.com')) || req.protocol === 'https' || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
      const baseUrl = `${protocol}://${host}`;
      const fileUrl = `${baseUrl}/uploads/${file.filename}`;

      await persistUploadedFile(pool, file.filename, file.path, fileType.mime);

      res.status(200).json({
        message: 'File uploaded successfully!',
        fileUrl: fileUrl,
        filename: file.filename
      });
    } catch (err) {
      res.status(500).json({ error: err.message || 'File upload failed.' });
    }
  });

  // User Registration (Farmer or Vet)
  router.post('/register', registerLimit, async (req, res) => {
    try {
      const {
        fullName, phoneNumber, email, district, role, password,
        pvmcNumber, specialization, experienceYears, licenseDocumentUrl,
        cnic, cnicDocumentUrl
      } = req.body;

      if (!fullName || !phoneNumber || !email || !password) {
        return res.status(400).json({ error: 'Please provide all required fields (Name, Phone, Email, Password).' });
      }

      const cleanName = String(fullName).trim();
      if (cleanName.length < 3) {
        return res.status(400).json({ error: 'Full name must be at least 3 characters long.' });
      }
      if (!isEnglishName(cleanName)) return res.status(400).json({ error: ENGLISH_NAME_ERROR });

      const cleanPhone = normalizePhoneNumber(phoneNumber);
      if (!/^03\d{9}$/.test(cleanPhone)) {
        return res.status(400).json({ error: 'Please enter a valid 11-digit Pakistani mobile number (e.g. 03001234567 or +923001234567).' });
      }
      const altPhone = '+92' + cleanPhone.slice(1);

      const cleanEmail = String(email).trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
      if (!emailRegex.test(cleanEmail)) {
        return res.status(400).json({ error: 'Please enter a valid email address (e.g. farmer@example.com).' });
      }

      if (String(password).length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      }

      const validRoles = ['farmer', 'vet'];
      if (!role || !validRoles.includes(role)) {
        return res.status(400).json({ error: 'Role must be either "farmer" or "vet".' });
      }

      if (role === 'vet') {
        const problem = findVetDetailsProblem(req.body);
        if (problem) return res.status(400).json({ error: problem });
      }

      const userExists = await pool.query(
        'SELECT * FROM users WHERE phone_number = $1 OR phone_number = $2 OR LOWER(email) = $3',
        [cleanPhone, altPhone, cleanEmail]
      );

      if (userExists.rows.length > 0) {
        const existing = userExists.rows[0];

        // If the user previously registered but never verified OTP, allow updating credentials and re-sending OTP
        if (existing.status === 'unverified') {
          const salt = await bcrypt.genSalt(10);
          const hashedPassword = await bcrypt.hash(password, salt);

          await pool.query(
            `UPDATE users 
             SET full_name = $1, phone_number = $2, password = $3, district = $4
             WHERE id = $5`,
            [cleanName, cleanPhone, hashedPassword, district || null, existing.id]
          );

          // The match may be by phone, so use the address on the account
          const accountEmail = existing.email.toLowerCase();
          const otp = await issueOtp(pool, accountEmail);
          if (!otp) return res.status(429).json({ error: TOO_MANY_CODES });

          try {
            const mailInfo = await mailService.sendMail({
              to: accountEmail,
              subject: `${otp} is your Maveshi Sehat AI verification code`,
              html: getOtpEmailHtml(cleanName, otp),
              text: `Welcome to Maveshi Sehat AI! Your verification code is: ${otp}`
            });
            console.log(`[OTP] Sent new code to unverified user ${accountEmail}: ${mailInfo.response}`);
          } catch (mailErr) {
            console.error(`[OTP] Mail send error for ${accountEmail}:`, mailErr.message);
          }

          return res.status(200).json({
            message: 'Verification OTP sent to your email.',
            email: existing.email,
            role: 'farmer'
          });
        }

        if (existing.status === 'blocked') {
          return res.status(403).json({ error: 'This account has been blocked by the administrator.' });
        }

        if (existing.role === 'vet' && existing.status === 'pending') {
          return res.status(400).json({ error: 'A veterinarian application has already been submitted with this phone or email.' });
        }

        return res.status(400).json({ error: 'User with this phone or email already exists! Please log in.' });
      }

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      const status = role === 'vet' ? 'pending' : 'unverified';

      const newUser = await pool.query(
        `INSERT INTO users (
          full_name, phone_number, email, district, role, password, status, 
          pvmc_number, specialization, experience_years, license_document_url,
          cnic, cnic_document_url
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id, full_name, email, role`,
        [
          cleanName, cleanPhone, cleanEmail, district || null, role, hashedPassword, status,
          pvmcNumber || null, specialization || null, experienceYears ? Number.parseInt(experienceYears) : null,
          licenseDocumentUrl || null, cnic || null, cnicDocumentUrl || null
        ]
      );

      if (role === 'vet') {
        await alertAdmin(pool, 'vetReq', 'vet_application',
          `New vet application submitted - ${doctorName(cleanName)} (PVMC & CNIC pending verification)`,
          `${doctorName(cleanName)} نے ویٹرنری لائسنس اور شناختی کارڈ جمع کرایا — جانچ درکار ہے`);

        try {
          await mailService.sendMail({
            to: cleanEmail,
            subject: 'Vet Application Received - Maveshi Sehat AI',
            html: getVetWelcomeEmailHtml(cleanName),
            text: `Welcome to Maveshi Sehat AI, Dr. ${cleanName}! We have received your vet application and license details. Our admin team will review it shortly. Once approved, you will be able to log in.`
          });
          console.log(`Vet pending review email sent to ${cleanEmail}`);
        } catch (mailErr) {
          console.error('Vet email send error:', mailErr.message);
        }

        return res.status(201).json({
          message: 'Registration successful! Pending admin approval.',
          email: newUser.rows[0].email,
          role: 'vet'
        });
      } else {
        const otp = await issueOtp(pool, cleanEmail);
        if (!otp) return res.status(429).json({ error: TOO_MANY_CODES });

        try {
          const mailInfo = await mailService.sendMail({
            to: cleanEmail,
            subject: `${otp} is your Maveshi Sehat AI verification code`,
            html: getOtpEmailHtml(cleanName, otp),
            text: `Welcome to Maveshi Sehat AI! Your verification code is: ${otp}`
          });
          console.log(`[OTP] Sent code to new user ${cleanEmail}: ${mailInfo.response}`);
        } catch (mailErr) {
          console.error(`[OTP] Mail send error for ${cleanEmail}:`, mailErr.message);
        }

        return res.status(201).json({
          message: 'User registered successfully! OTP sent to your email.',
          email: newUser.rows[0].email,
          role: 'farmer'
        });
      }
    } catch (err) {
      console.error('Registration Error:', err.message);
      res.status(500).json({ error: 'Server error during registration.' });
    }
  });

  // OTP Verification
  router.post('/verify-otp', async (req, res) => {
    try {
      const cleanEmail = await verifyEmailCode(req, res);
      if (!cleanEmail) return;

      // Only email verification is granted here: vet approval and unblocking belong to the admin
      const activated = await pool.query(
        "UPDATE users SET status = 'approved' WHERE LOWER(email) = $1 AND status = 'unverified' RETURNING full_name, district",
        [cleanEmail]
      );
      if (activated.rows.length === 0) {
        return res.status(400).json({ error: 'This account does not need verification.' });
      }
      await clearOtps(pool, cleanEmail);

      const { full_name: name, district } = activated.rows[0];
      await alertAdmin(pool, 'newUserReg', 'new_user',
        `New farmer registered: ${name}${district ? ` (${district})` : ''}`,
        `نیا کسان رجسٹر ہوا: ${name}${district ? ` (${district})` : ''}`);

      res.status(200).json({ message: 'OTP verified successfully! Account is active.' });
    } catch (err) {
      console.error('Verification Error:', err.message);
      res.status(500).json({ error: 'Server error during verification.' });
    }
  });

  // Resend OTP
  router.post('/resend-otp', async (req, res) => {
    try {
      const { email } = req.body;
      if (!email) {
        return res.status(400).json({ error: 'Email is required.' });
      }

      const cleanEmail = String(email).trim().toLowerCase();
      const userRes = await pool.query('SELECT id, full_name, email, status FROM users WHERE LOWER(email) = $1', [cleanEmail]);

      if (userRes.rows.length === 0) {
        return res.status(404).json({ error: 'No account found with this email.' });
      }

      const user = userRes.rows[0];
      if (user.status !== 'unverified') {
        return res.status(400).json({ error: 'This account does not need verification.' });
      }

      const otp = await issueOtp(pool, cleanEmail);
      if (!otp) return res.status(429).json({ error: TOO_MANY_CODES });

      try {
        const mailInfo = await mailService.sendMail({
          to: cleanEmail,
          subject: `${otp} is your Maveshi Sehat AI verification code`,
          html: getOtpEmailHtml(user.full_name, otp),
          text: `Your Maveshi Sehat verification code is: ${otp}. It expires in 10 minutes.`
        });
        console.log(`[OTP] Resent code to user ${user.id}: ${mailInfo.response}`);
      } catch (mailErr) {
        console.error(`[OTP] Resend mail error for user ${user.id}:`, mailErr.message);
      }

      res.status(200).json({ 
        message: 'A new verification code has been sent to your email.'
      });
    } catch (err) {
      console.error('Resend OTP Error:', err);
      res.status(500).json({ error: 'Server error while resending OTP.' });
    }
  });

  // User Login (Farmer or Vet) - Supports BOTH Email and Phone Number
  router.post(['/login', '/api/auth/user-login'], loginLimits, async (req, res) => {
    try {
      const { identifier, phoneNumber, email, password, role } = req.body;
      const loginId = String(identifier || email || phoneNumber || '').trim();

      if (!loginId || !password) {
        return res.status(400).json({ error: 'Please enter your phone number or email, and password.' });
      }

      const normalizedPhone = normalizePhoneNumber(loginId);
      const altPhone = normalizedPhone.startsWith('0') ? '+92' + normalizedPhone.slice(1) : normalizedPhone;

      const userResult = await pool.query(
        'SELECT * FROM users WHERE LOWER(email) = LOWER($1) OR phone_number = $1 OR phone_number = $2 OR phone_number = $3',
        [loginId, normalizedPhone, altPhone]
      );
      // The app sends the side to open; admins have their own login page
      const knownSide = !role || (['farmer', 'vet'].includes(role) && !isAdminRole(userResult.rows[0]?.role));
      if (userResult.rows.length === 0 || !knownSide) {
        return res.status(400).json({ error: 'Invalid phone number / email or role.' });
      }

      const user = userResult.rows[0];

      if (user.status === 'unverified') {
        return res.status(403).json({ 
          error: 'Please verify your account with the OTP sent to your email.',
          unverified: true,
          email: user.email
        });
      }
      if (user.status === 'pending') {
        return res.status(403).json({ 
          error: 'Your veterinarian account is pending admin approval. The administrator is currently reviewing your PVMC License and CNIC documents.' 
        });
      }
      if (user.status === 'rejected') {
        return res.status(403).json({ error: 'Your vet registration request was rejected by admin.' });
      }
      if (user.status === 'blocked') {
        return res.status(403).json({ error: 'Your account has been blocked by the administrator.' });
      }
      if (user.status === 'info_requested') {
        return res.status(403).json({ error: 'Additional information is requested by the administrator. Please check your email for details.' });
      }

      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) {
        return res.status(400).json({ error: 'Invalid password.' });
      }

      const { isVet, application } = await getSides(pool, user.id);
      if (role === 'vet' && !isVet) {
        return res.status(403).json({
          error: application?.status === 'pending'
            ? 'Your vet application is under review. Until then, log in as a livestock owner.'
            : 'This account has no vet side. Log in as a livestock owner and choose "Become a vet" in your profile.'
        });
      }
      if (role === 'farmer' && isVetRole(user.role)) await openFarmerSide(pool, user.id);

      res.status(200).json({
        message: 'Login successful!',
        token: signUserToken(user),
        user: {
          id: user.id,
          fullName: user.full_name,
          full_name: user.full_name,
          email: user.email,
          phoneNumber: user.phone_number,
          phone: user.phone_number,
          district: user.district,
          role: role || user.role,
          specialization: user.specialization || null,
          experienceYears: user.experience_years || null,
          pvmcNumber: user.pvmc_number || null,
          licenseDocumentUrl: user.license_document_url || null,
          status: user.status
        }
      });
    } catch (err) {
      console.error('Login Error:', err.message);
      res.status(500).json({ error: 'Server error during login.' });
    }
  });

  // Admin Auth Login - Supports BOTH Email and Phone Number
  router.post(['/api/auth/login', '/api/admin/login'], loginLimits, async (req, res) => {
    try {
      const { identifier, email, phoneNumber, password } = req.body;
      const loginId = String(identifier || email || phoneNumber || '').trim();

      if (!loginId || !password) {
        return res.status(400).json({ error: 'Email/phone and password are required.' });
      }

      const userResult = await pool.query(
        'SELECT * FROM users WHERE LOWER(email) = LOWER($1) OR phone_number = $1',
        [loginId]
      );

      if (userResult.rows.length === 0) {
        return res.status(401).json({ error: 'Invalid email/phone or password.' });
      }

      const user = userResult.rows[0];

      if (user.role !== 'admin' && user.role !== 'superadmin' && user.role !== 'super_admin') {
        return res.status(403).json({ error: 'Access denied. You do not have administrator permissions.' });
      }

      if (user.status === 'blocked') {
        return res.status(403).json({ error: 'Your account has been blocked by the administrator.' });
      }

      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) {
        return res.status(401).json({ error: 'Invalid password.' });
      }

      res.status(200).json({
        message: 'Login successful!',
        token: signUserToken(user),
        user: {
          id: user.id,
          fullName: user.full_name,
          full_name: user.full_name,
          email: user.email,
          phoneNumber: user.phone_number,
          role: user.role
        }
      });
    } catch (err) {
      console.error('Admin Auth Login Error:', err.message);
      res.status(500).json({ error: 'Server error during administrator login.' });
    }
  });

  // ==========================================
  // PASSWORD RESET WORKFLOW (ALL PLATFORMS)
  // ==========================================

  // 1. Request Password Reset OTP
  router.post(['/forgot-password', '/api/auth/forgot-password'], async (req, res) => {
    try {
      const { identifier, email, phoneNumber } = req.body;
      const loginId = String(identifier || email || phoneNumber || '').trim();

      if (!loginId) {
        return res.status(400).json({ error: 'Please enter your registered email or phone number.' });
      }

      const normalizedPhone = normalizePhoneNumber(loginId);
      const altPhone = normalizedPhone.startsWith('0') ? '+92' + normalizedPhone.slice(1) : normalizedPhone;

      const userResult = await pool.query(
        'SELECT id, full_name, email, phone_number FROM users WHERE LOWER(email) = LOWER($1) OR phone_number = $1 OR phone_number = $2 OR phone_number = $3 LIMIT 1',
        [loginId, normalizedPhone, altPhone]
      );

      if (userResult.rows.length === 0) {
        return res.status(404).json({ error: 'No account found with this email or phone number.' });
      }

      const user = userResult.rows[0];
      const targetEmail = user.email ? user.email.toLowerCase() : null;

      if (!targetEmail) {
        return res.status(400).json({ error: 'No email address is linked to this account.' });
      }

      const otp = await issueOtp(pool, targetEmail);
      if (!otp) return res.status(429).json({ error: TOO_MANY_CODES });

      try {
        const mailInfo = await mailService.sendMail({
          to: targetEmail,
          subject: `${otp} is your Maveshi Sehat password reset code`,
          html: getResetPasswordEmailHtml(user.full_name, otp),
          text: `Your Maveshi Sehat AI password reset code is: ${otp}. It will expire in 10 minutes.`
        });
        console.log(`[Password Reset] Sent code to ${targetEmail}: ${mailInfo.response}`);
      } catch (mailErr) {
        console.error(`[Password Reset] Mail send error for ${targetEmail}:`, mailErr.message);
      }

      return res.status(200).json({
        success: true,
        message: 'Password reset code has been sent to your email.',
        email: targetEmail
      });
    } catch (err) {
      console.error('Forgot Password Error:', err.message);
      res.status(500).json({ error: 'Server error processing password reset request.' });
    }
  });

  // 2. Verify Password Reset Code
  router.post(['/verify-reset-code', '/api/auth/verify-reset-code'], async (req, res) => {
    try {
      if (!(await verifyEmailCode(req, res))) return;

      res.status(200).json({ success: true, message: 'Verification code confirmed.' });
    } catch (err) {
      console.error('Verify Reset Code Error:', err.message);
      res.status(500).json({ error: 'Server error verifying reset code.' });
    }
  });

  // 3. Complete Password Reset (Sets new password)
  router.post(['/reset-password', '/api/auth/reset-password'], async (req, res) => {
    try {
      const { email, otp, newPassword } = req.body;
      if (!email || !otp || !newPassword) {
        return res.status(400).json({ error: 'Email, verification code, and new password are required.' });
      }

      if (newPassword.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      }

      const cleanEmail = String(email).trim().toLowerCase();
      const cleanOtp = String(otp).trim();

      if (!(await checkOtp(pool, cleanEmail, cleanOtp))) {
        return res.status(400).json({ error: 'Invalid or expired verification code. Please request a new code.' });
      }

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(newPassword, salt);

      await pool.query(
        'UPDATE users SET password = $1 WHERE LOWER(email) = $2',
        [hashedPassword, cleanEmail]
      );
      await clearOtps(pool, cleanEmail);

      console.log(`[Password Reset] Password reset successfully`);
      res.status(200).json({
        success: true,
        message: 'Password reset successfully! You can now log in with your new password.'
      });
    } catch (err) {
      console.error('Reset Password Error:', err.message);
      res.status(500).json({ error: 'Server error resetting password.' });
    }
  });

  return router;
};
