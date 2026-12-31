const express = require('express');
const router = express.Router();
const multer = require('multer');
const { randomInt } = require('crypto');
const path = require('path');
const fs = require('fs');
const { persistUploadedFile, MAX_UPLOAD_BYTES } = require('../utils/fileStore');
const { listHandler, notifyAdmin, saveBase64Image } = require('../utils/routeHelpers');
const { sendNotification } = require('../services/notificationService');
const { requireSelf } = require('../middleware/auth');
const { withTransaction } = require('../utils/transaction');
const { findPlan, renewalDate, buyablePlans, findPurchaseProblem, activateSubscription } = require('../services/subscriptionService');

const proofStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '..', 'uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + randomInt(1e9);
    cb(null, 'payment-proof-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const proofUpload = multer({
  storage: proofStorage,
  limits: { fileSize: MAX_UPLOAD_BYTES }
});

module.exports = (pool, io) => {
  // 1. Get User's Subscription & Scan Allowance Status
  router.get('/api/subscriptions/status/:userId', requireSelf('userId'), async (req, res) => {
    try {
      const { userId } = req.params;

      const userRes = await pool.query(
        'SELECT id, full_name, phone_number, scans_used, subscription_status, subscription_plan, subscription_expires_at FROM users WHERE id = $1',
        [userId]
      );

      if (userRes.rows.length === 0) {
        return res.status(404).json({ error: 'User not found' });
      }

      const user = userRes.rows[0];
      let currentStatus = user.subscription_status || 'free';
      let expiresAt = user.subscription_expires_at;

      // Auto-expire monthly subscription if validity passed
      if (currentStatus === 'active' && expiresAt && new Date(expiresAt) < new Date()) {
        currentStatus = 'expired';
        await pool.query('UPDATE users SET subscription_status = $1 WHERE id = $2', ['expired', userId]);
      }

      // Check for pending request
      const pendingRes = await pool.query(
        'SELECT * FROM subscription_requests WHERE user_id = $1 AND status = $2 ORDER BY created_at DESC LIMIT 1',
        [userId, 'pending']
      );

      const maxFreeScans = 10;
      const scansUsed = Number.parseInt(user.scans_used, 10) || 0;
      const scansRemaining = Math.max(0, maxFreeScans - scansUsed);
      const isUnlimited = currentStatus === 'active' || currentStatus === 'lifetime';

      res.status(200).json({
        userId: user.id,
        userName: user.full_name,
        userPhone: user.phone_number,
        scansUsed,
        maxFreeScans,
        scansRemaining,
        isUnlimited,
        subscriptionStatus: currentStatus,
        subscriptionPlan: user.subscription_plan,
        expiresAt,
        renewFrom: renewalDate(user),
        buyablePlans: buyablePlans(user),
        hasPendingProof: pendingRes.rows.length > 0,
        pendingRequest: pendingRes.rows[0] || null
      });
    } catch (err) {
      console.error('Error fetching subscription status:', err.message);
      res.status(500).json({ error: 'Failed to retrieve subscription status.' });
    }
  });

  // 2. Submit JazzCash Payment Proof for Subscription
  router.post('/api/subscriptions/submit-proof', proofUpload.single('proofImage'), async (req, res) => {
    try {
      const userId = req.user.id;
      const {
        planType,
        senderPhone,
        transactionId
      } = req.body;

      const plan = findPlan(planType);
      if (!plan) return res.status(400).json({ error: 'Please choose a plan.' });
      if (!senderPhone) {
        return res.status(400).json({ error: 'Sender Phone number is required.' });
      }

      const problem = await findPurchaseProblem(pool, userId, plan);
      if (problem) {
        if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
        return res.status(409).json({ error: problem });
      }

      let proofUrl = null;
      const host = req.get('host');
      const protocol = req.protocol === 'https' || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
      const baseUrl = `${protocol}://${host}`;

      if (req.file) {
        proofUrl = `${baseUrl}/uploads/${req.file.filename}`;
        await persistUploadedFile(pool, req.file.filename, req.file.path, req.file.mimetype);
      } else if (req.body.proofImageBase64) {
        ({ url: proofUrl } = await saveBase64Image(pool, req, req.body.proofImageBase64, 'payment-proof'));
      } else {
        return res.status(400).json({ error: 'Payment receipt image or screenshot is required as proof.' });
      }

      // Fetch user info
      const userRes = await pool.query('SELECT full_name, phone_number FROM users WHERE id = $1', [userId]);
      const userName = userRes.rows[0]?.full_name || 'Farmer';
      const userPhone = userRes.rows[0]?.phone_number || senderPhone;

      // Insert subscription request
      const insertRes = await pool.query(
        `INSERT INTO subscription_requests (
          user_id, user_name, user_phone, plan_type, amount,
          payment_method, account_number, sender_phone, transaction_id, proof_image_url, status
        ) VALUES ($1, $2, $3, $4, $5, 'JazzCash', '03054758667', $6, $7, $8, 'pending')
        RETURNING *`,
        [userId, userName, userPhone, plan.id, plan.price, senderPhone, transactionId || null, proofUrl]
      );

      // A plan that is still running stays on while its extension is reviewed
      await pool.query(
        `UPDATE users SET subscription_status = 'pending_approval'
         WHERE id = $1 AND COALESCE(subscription_status, 'free') <> 'lifetime'
           AND NOT (COALESCE(subscription_status, 'free') = 'active' AND COALESCE(subscription_expires_at > LOCALTIMESTAMP, TRUE))`,
        [userId]
      );

      // Insert Admin notification
      await notifyAdmin(
        pool,
        'subscription_payment',
        `New JazzCash Rs. ${plan.price} ${plan.name_en} proof from ${userName} (${senderPhone}) - TID: ${transactionId || 'N/A'}`,
        `${userName} (${senderPhone}) نے ${plan.name_ur} (${plan.price} روپے) کا جاز کیش ثبوت جمع کرایا ہے — جانچ درکار ہے`
      );

      // Realtime notification
      if (io) {
        io.to('admins').emit('new_subscription_request', insertRes.rows[0]);
      }

      res.status(201).json({
        success: true,
        message: 'Payment proof submitted successfully! The administrator will review and grant access shortly.',
        request: insertRes.rows[0]
      });
    } catch (err) {
      console.error('Error submitting subscription proof:', err.message);
      res.status(500).json({ error: 'Server error submitting subscription proof.' });
    }
  });

  // 3. Admin: List All Subscription Requests
  router.get('/api/admin/subscriptions', listHandler(pool, `
        SELECT sr.*, u.email as user_email
        FROM subscription_requests sr
        LEFT JOIN users u ON sr.user_id = u.id
        ORDER BY sr.created_at DESC
      `, 'Failed to fetch subscription requests.'));

  // 4. Admin: Approve Subscription Request
  router.put('/api/admin/subscriptions/:id/approve', async (req, res) => {
    try {
      const { id } = req.params;

      const subRes = await pool.query('SELECT * FROM subscription_requests WHERE id = $1', [id]);
      if (subRes.rows.length === 0) {
        return res.status(404).json({ error: 'Subscription request not found.' });
      }

      const request = subRes.rows[0];
      const isLifetime = request.plan_type === 'lifetime';
      const plan = findPlan(request.plan_type) || findPlan();

      const user = await withTransaction(pool, async (client) => {
        const { rowCount } = await client.query(
          "UPDATE subscription_requests SET status = 'approved', updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND status <> 'approved'",
          [id]
        );
        return rowCount ? activateSubscription(client, request.user_id, request.plan_type) : null;
      });
      if (!user) return res.status(409).json({ error: 'This request is already approved.' });
      const newStatus = user.subscription_status;
      const expiresAt = user.subscription_expires_at;

      await sendNotification({
        pool,
        io,
        userId: request.user_id,
        type: 'subscription_approved',
        title_en: 'Subscription Activated!',
        title_ur: 'رکنیت فعال ہو گئی!',
        message_en: isLifetime
          ? 'Congratulations! Your Lifetime Maveshi Sehat Pro subscription has been approved.'
          : `Your payment of Rs. ${plan.price} for ${plan.name_en} is approved. You now have unlimited disease scans for ${plan.days} days.`,
        message_ur: isLifetime
          ? 'مبارک ہو! آپ کی تاحیات مواشی صحت پرو رکنیت کی تصدیق کر دی گئی ہے۔'
          : `${plan.name_ur} کے لیے آپ کی ${plan.price} روپے کی ادائیگی منظور ہو گئی ہے۔ اب آپ ${plan.days} دن کے لیے لامحدود اسکین کر سکتے ہیں۔`,
        data: { targetScreen: 'Subscription' }
      });

      if (io) {
        io.to(`user_${request.user_id}`).emit('subscription_status_updated', {
          userId: request.user_id,
          status: newStatus,
          expiresAt
        });
      }

      res.status(200).json({
        success: true,
        message: `Subscription successfully approved and activated as ${newStatus}!`
      });
    } catch (err) {
      console.error('Approve Subscription Error:', err.message);
      res.status(500).json({ error: 'Failed to approve subscription.' });
    }
  });

  // 5. Admin: Reject Subscription Request
  router.put('/api/admin/subscriptions/:id/reject', async (req, res) => {
    try {
      const { id } = req.params;
      const { reason = 'Payment verification failed' } = req.body;

      const subRes = await pool.query('SELECT * FROM subscription_requests WHERE id = $1', [id]);
      if (subRes.rows.length === 0) {
        return res.status(404).json({ error: 'Subscription request not found.' });
      }

      const request = subRes.rows[0];

      await pool.query(
        'UPDATE subscription_requests SET status = $1, admin_notes = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3',
        ['rejected', reason, id]
      );

      // Revert user to free
      await pool.query(
        'UPDATE users SET subscription_status = $1 WHERE id = $2 AND subscription_status = $3',
        ['free', request.user_id, 'pending_approval']
      );

      await sendNotification({
        pool,
        io,
        userId: request.user_id,
        type: 'subscription_rejected',
        title_en: 'Subscription Payment Rejected',
        title_ur: 'رکنیت کی ادائیگی مسترد',
        message_en: `Your subscription payment proof could not be verified: ${reason}. Please re-upload with a valid JazzCash receipt.`,
        message_ur: `آپ کے ادائیگی کے ثبوت کی تصدیق نہیں ہو سکی: ${reason}۔ براہ کرم درست جاز کیش رسید کے ساتھ دوبارہ اپ لوڈ کریں۔`,
        data: { targetScreen: 'Subscription' }
      });

      if (io) {
        io.to(`user_${request.user_id}`).emit('subscription_status_updated', {
          userId: request.user_id,
          status: 'free'
        });
      }

      res.status(200).json({
        success: true,
        message: 'Subscription request has been rejected.'
      });
    } catch (err) {
      console.error('Reject Subscription Error:', err.message);
      res.status(500).json({ error: 'Failed to reject subscription.' });
    }
  });

  return router;
};
