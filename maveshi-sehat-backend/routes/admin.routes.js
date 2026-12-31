const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const mailService = require('../config/mail');
const { broadcastNotification } = require('../services/notificationService');
const { COMMISSION_LIMIT } = require('../services/orderService');
const { isAdminRole } = require('../middleware/auth');
const { VetAccessError, isVetDecision, decideVetSide } = require('../services/vetAccess');
const { IS_VET, IS_FARMER } = require('../utils/accountSides');

// Registered as a vet, or a farmer who applied to be one too
const WAITING_VET = "((role = 'vet' AND status = 'pending') OR (vet_status = 'pending' AND status <> 'blocked'))";

module.exports = (pool, io) => {
  // Deletes a user and everything that belongs to them. Returns the user, or answers with an error and returns null.
  const deleteUser = async (targetId, res) => {
    const { rows: [user] } = await pool.query('SELECT id, full_name, email, role FROM users WHERE id = $1', [targetId]);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return null;
    }
    if (user.role === 'admin') {
      res.status(403).json({ error: 'Admin account cannot be deleted.' });
      return null;
    }

    await pool.query('DELETE FROM otps WHERE LOWER(email) = LOWER($1)', [user.email]);
    await pool.query('DELETE FROM messages WHERE sender_id = $1', [targetId]);
    await pool.query('DELETE FROM conversations WHERE farmer_id = $1 OR vet_id = $1', [targetId]);
    await pool.query('DELETE FROM consultations WHERE farmer_id = $1 OR vet_id = $1', [targetId]);
    await pool.query('DELETE FROM user_notifications WHERE user_id = $1', [targetId]);
    await pool.query('DELETE FROM user_push_tokens WHERE user_id = $1', [targetId]);
    await pool.query('DELETE FROM user_notification_preferences WHERE user_id = $1', [targetId]);
    await pool.query('DELETE FROM forum_comments WHERE user_id = $1', [targetId]);
    await pool.query('DELETE FROM forum_posts WHERE user_id = $1', [targetId]);
    await pool.query('DELETE FROM farmer_vaccinations WHERE farmer_id = $1', [targetId]);
    await pool.query('UPDATE detections SET vet_id = NULL WHERE vet_id = $1', [targetId]);
    await pool.query('DELETE FROM users WHERE id = $1', [targetId]);
    if (io) io.in(`user_${targetId}`).disconnectSockets(true);
    return user;
  };

  // Ensure admin_settings table exists
  pool.query(`
    CREATE TABLE IF NOT EXISTS admin_settings (
      id SERIAL PRIMARY KEY,
      setting_key VARCHAR(100) UNIQUE NOT NULL,
      setting_value JSONB NOT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `).catch(err => console.error('admin_settings table check error:', err.message));

  // Ensure system_settings table exists
  pool.query(`
    CREATE TABLE IF NOT EXISTS system_settings (
      key VARCHAR(50) PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `).catch(err => console.error('Error creating system_settings table:', err.message));

  // Admin Dashboard Stats
  router.get('/api/admin/dashboard-stats', async (req, res) => {
    try {
      const totalUsersRes = await pool.query("SELECT COUNT(*) FROM users WHERE role != 'admin'");
      const totalFarmersRes = await pool.query(`SELECT COUNT(*) FROM users u WHERE ${IS_FARMER('u')}`);
      const activeVetsRes = await pool.query(`SELECT COUNT(*) FROM users u WHERE ${IS_VET('u')}`);
      const pendingVetsRes = await pool.query(`SELECT COUNT(*) FROM users WHERE ${WAITING_VET}`);
      
      const approvedPharmaciesRes = await pool.query("SELECT COUNT(*) FROM pharmacies WHERE status = 'approved'");
      const pendingPharmaciesRes = await pool.query("SELECT COUNT(*) FROM pharmacies WHERE status = 'pending'");
      const blockedPharmaciesRes = await pool.query("SELECT COUNT(*) FROM pharmacies WHERE status = 'blocked'");

      const scansRes = await pool.query("SELECT COUNT(*) FROM detections");
      const highRiskScansRes = await pool.query("SELECT COUNT(*) FROM detections WHERE risk_level = 'High'");
      const avgConfidenceRes = await pool.query("SELECT ROUND(AVG(confidence)::numeric, 1) as avg_conf FROM detections");

      const totalConsultationsRes = await pool.query("SELECT COUNT(*) FROM consultations");
      const urgentConsultationsRes = await pool.query("SELECT COUNT(*) FROM consultations WHERE status = 'pending' OR reason ILIKE '%urgent%'");
      const completedConsultationsRes = await pool.query("SELECT COUNT(*) FROM consultations WHERE status IN ('resolved', 'completed')");

      const totalRevenueRes = await pool.query("SELECT COALESCE(SUM(total_price), 0) FROM orders WHERE status != 'cancelled'");
      const activeOrdersRes = await pool.query("SELECT COUNT(*) FROM orders WHERE status NOT IN ('delivered', 'completed', 'cancelled')");
      const totalOrdersRes = await pool.query("SELECT COUNT(*) FROM orders");

      const totalMedicinesRes = await pool.query("SELECT COUNT(*) FROM medicines WHERE deleted_at IS NULL");
      const lowStockMedsRes = await pool.query("SELECT COUNT(*) FROM medicines WHERE deleted_at IS NULL AND stock < min_stock");
      
      const totalVaccinationsRes = await pool.query("SELECT COUNT(*) FROM farmer_vaccinations");
      const totalForumPostsRes = await pool.query("SELECT COUNT(*) FROM forum_posts");

      let pendingSubscriptionsCount = 0;
      let adminSubscriptionsEarned = 0.00;
      let approvedSubscriptionsCount = 0;
      try {
        const pendingSubsRes = await pool.query("SELECT COUNT(*) FROM subscription_requests WHERE status = 'pending'");
        pendingSubscriptionsCount = Number.parseInt(pendingSubsRes.rows[0].count) || 0;

        const subEarnRes = await pool.query("SELECT COALESCE(SUM(amount), 0) as total, COUNT(*) as count FROM subscription_requests WHERE status = 'approved'");
        adminSubscriptionsEarned = Number.parseFloat(subEarnRes.rows[0]?.total) || 0.00;
        approvedSubscriptionsCount = Number.parseInt(subEarnRes.rows[0]?.count) || 0;
      } catch (_) {}

      // Admin 10% Pharmacy Commissions & Settlements
      let adminCommissionEarned = 0.00;
      try {
        const commRes = await pool.query("SELECT COALESCE(SUM(admin_commission), 0) FROM orders WHERE status != 'cancelled'");
        adminCommissionEarned = Number.parseFloat(commRes.rows[0]?.coalesce) || 0.00;
      } catch (_) {}

      let adminCommissionPaid = 0.00;
      try {
        const paidRes = await pool.query("SELECT COALESCE(SUM(amount), 0) FROM pharmacy_commission_settlements WHERE status = 'approved'");
        adminCommissionPaid = Number.parseFloat(paidRes.rows[0]?.coalesce) || 0.00;
      } catch (_) {}

      let adminCommissionDue = 0.00;
      try {
        const dueRes = await pool.query("SELECT COALESCE(SUM(commission_due), 0) FROM pharmacies");
        adminCommissionDue = Number.parseFloat(dueRes.rows[0]?.coalesce) || 0.00;
      } catch (_) {}

      const adminTotalEarnings = adminCommissionEarned + adminSubscriptionsEarned;

      const unreadNotifsRes = await pool.query("SELECT COUNT(*) FROM admin_notifications WHERE read = FALSE");
      const unreadNotificationsCount = Number.parseInt(unreadNotifsRes.rows[0].count) || 0;

      const recentDetectionsRes = await pool.query(`
        SELECT d.*, u.full_name as vet_name 
        FROM detections d 
        LEFT JOIN users u ON d.vet_id = u.id 
        ORDER BY d.created_at DESC LIMIT 5
      `);

      const pendingVetsList = await pool.query(`SELECT id, full_name, pvmc_number, 'pending' AS status, 'vet' AS role FROM users WHERE ${WAITING_VET} LIMIT 3`);
      const pendingPharmaciesList = await pool.query("SELECT id, name, license_number, status FROM pharmacies WHERE status = 'pending' LIMIT 3");

      // Top disease breakdown
      const diseaseDistributionRes = await pool.query(`
        SELECT disease, COUNT(*)::int as count 
        FROM detections 
        WHERE disease IS NOT NULL AND disease != ''
        GROUP BY disease 
        ORDER BY count DESC 
        LIMIT 5
      `);

      // Top demanded / ordered medicines
      let topMedicines = [];
      try {
        const topMedicinesRes = await pool.query(`
          SELECT m.name, m.manufacturer, m.dosage_form, p.name as pharmacy_name, COUNT(oi.id)::int as order_count, COALESCE(SUM(oi.quantity), 0)::int as units_sold
          FROM order_items oi
          JOIN medicines m ON oi.medicine_id = m.id
          LEFT JOIN pharmacies p ON m.pharmacy_id = p.id
          GROUP BY m.id, m.name, m.manufacturer, m.dosage_form, p.name
          ORDER BY units_sold DESC
          LIMIT 5
        `);
        topMedicines = topMedicinesRes.rows;
      } catch (e) {
        console.warn('topMedicines query note:', e.message);
      }

      const trendRes = await pool.query(`
        SELECT 
          TO_CHAR(created_at, 'DD Mon') as day_name,
          SUM(CASE WHEN disease ILIKE '%LSD%' OR disease ILIKE '%Lumpy%' THEN 1 ELSE 0 END)::int as lsd_count,
          SUM(CASE WHEN disease ILIKE '%FMD%' OR disease ILIKE '%Foot and Mouth%' THEN 1 ELSE 0 END)::int as fmd_count,
          SUM(CASE WHEN disease ILIKE '%Tick%' OR disease ILIKE '%Parasite%' OR disease ILIKE '%Lice%' OR disease ILIKE '%Mites%' THEN 1 ELSE 0 END)::int as tick_count,
          DATE_TRUNC('day', created_at) as day_date
        FROM detections
        GROUP BY TO_CHAR(created_at, 'DD Mon'), DATE_TRUNC('day', created_at)
        ORDER BY day_date DESC
        LIMIT 10
      `);
      const trendData = trendRes.rows.reverse().map(row => ({
        name: row.day_name,
        LSD: row.lsd_count,
        FMD: row.fmd_count,
        Tick: row.tick_count
      }));

      const uptimeSec = Math.floor(process.uptime());
      const uptimeHours = Math.floor(uptimeSec / 3600);
      const uptimeMins = Math.floor((uptimeSec % 3600) / 60);
      const uptimeStr = uptimeHours > 0 ? `${uptimeHours}h ${uptimeMins}m` : `${uptimeMins}m`;

      const aiConfigured = Boolean(process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY);

      const databaseStart = process.hrtime.bigint();
      const { rows: [{ count: storedFiles }] } = await pool.query('SELECT COUNT(*)::int AS count FROM uploaded_files');
      const databaseMs = Number((process.hrtime.bigint() - databaseStart) / 1000000n);

      const systemStatus = [
        { name: 'Backend API', status: 'Operational', uptime: `Up ${uptimeStr}` },
        { name: 'PostgreSQL Database', status: 'Operational', uptime: `${databaseMs} ms response` },
        { name: 'AI Services', status: aiConfigured ? 'Configured' : 'Not configured', uptime: '' },
        { name: 'File Storage', status: 'Operational', uptime: `${storedFiles} files` },
      ];

      res.status(200).json({
        totalUsers: Number.parseInt(totalUsersRes.rows[0].count) || 0,
        totalFarmers: Number.parseInt(totalFarmersRes.rows[0].count) || 0,
        activeVets: Number.parseInt(activeVetsRes.rows[0].count) || 0,
        pendingVetsCount: Number.parseInt(pendingVetsRes.rows[0].count) || 0,
        
        approvedPharmacies: Number.parseInt(approvedPharmaciesRes.rows[0].count) || 0,
        pendingPharmaciesCount: Number.parseInt(pendingPharmaciesRes.rows[0].count) || 0,
        blockedPharmaciesCount: Number.parseInt(blockedPharmaciesRes.rows[0].count) || 0,

        scansCount: Number.parseInt(scansRes.rows[0].count) || 0,
        highRiskScansCount: Number.parseInt(highRiskScansRes.rows[0].count) || 0,
        avgConfidence: Number.parseFloat(avgConfidenceRes.rows[0]?.avg_conf) || 0,

        totalConsultations: Number.parseInt(totalConsultationsRes.rows[0].count) || 0,
        urgentConsultations: Number.parseInt(urgentConsultationsRes.rows[0].count) || 0,
        completedConsultations: Number.parseInt(completedConsultationsRes.rows[0].count) || 0,

        totalRevenue: Number.parseFloat(totalRevenueRes.rows[0]?.coalesce) || 0,
        activeOrders: Number.parseInt(activeOrdersRes.rows[0].count) || 0,
        totalOrders: Number.parseInt(totalOrdersRes.rows[0].count) || 0,

        totalMedicines: Number.parseInt(totalMedicinesRes.rows[0].count) || 0,
        lowStockMedsCount: Number.parseInt(lowStockMedsRes.rows[0].count) || 0,

        totalVaccinations: Number.parseInt(totalVaccinationsRes.rows[0].count) || 0,
        totalForumPosts: Number.parseInt(totalForumPostsRes.rows[0].count) || 0,
        pendingSubscriptionsCount,
        adminEarnings: {
          totalEarnings: adminTotalEarnings,
          subscriptionsRevenue: adminSubscriptionsEarned,
          approvedSubscriptionsCount,
          pharmacyCommissionEarned: adminCommissionEarned,
          pharmacyCommissionSettled: adminCommissionPaid,
          pharmacyCommissionDue: adminCommissionDue
        },

        topDiseases: diseaseDistributionRes.rows,
        topMedicines,

        unreadNotificationsCount,
        recentDetections: recentDetectionsRes.rows,
        pendingActions: {
          vets: pendingVetsList.rows,
          pharmacies: pendingPharmaciesList.rows
        },
        systemStatus,
        trendData
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to fetch dashboard stats' });
    }
  });

  // Admin Users List (Enriched with activity stats for farmers and vets)
  router.get('/api/admin/users', async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT u.id, u.full_name, u.email, u.phone_number, u.district, u.role, u.status, 
               u.pvmc_number, u.specialization, u.experience_years, u.license_document_url,
               u.cnic, u.cnic_document_url, u.created_at, u.vet_status, u.vet_message, u.farmer_since,
               (SELECT COUNT(*)::int FROM consultations WHERE farmer_id = u.id) AS farmer_consultations_count,
               (SELECT COUNT(*)::int FROM consultations WHERE vet_id = u.id) AS vet_consultations_count,
               (SELECT COUNT(*)::int FROM consultations WHERE vet_id = u.id AND status = 'completed') AS vet_completed_consultations,
               (SELECT COUNT(*)::int FROM detections WHERE vet_id = u.id) AS vet_reviewed_cases,
               (SELECT COUNT(*)::int FROM detections WHERE owner_id = u.id) AS farmer_detections_count,
               (SELECT COUNT(*)::int FROM orders WHERE TRIM(LOWER(buyer_name)) = TRIM(LOWER(u.full_name))) AS farmer_orders_count
        FROM users u 
        WHERE u.role != 'admin' 
        ORDER BY u.id ASC
      `);
      res.status(200).json(result.rows);
    } catch (err) {
      console.error('Error fetching admin users:', err);
      res.status(500).json({ error: 'Failed to fetch users' });
    }
  });

  // Admin User Actions (Approve, Reject, Block, Unblock, Request Info, Delete)
  router.post('/api/admin/users/action', async (req, res) => {
    try {
      const { userId, action, message } = req.body;
      const targetId = Number.parseInt(userId);

      if (action === 'delete') {
        const userToDelete = await deleteUser(targetId, res);
        if (!userToDelete) return;

        return res.status(200).json({ message: `User "${userToDelete.full_name}" deleted successfully.` });
      }

      if (isVetDecision(action)) {
        const status = await decideVetSide({ pool, io, userId: targetId, action, message });
        return res.status(200).json({ message: `Vet access is now: ${status}.`, status });
      }

      const targetUserRes = await pool.query("SELECT role FROM users WHERE id = $1", [targetId]);
      const targetRole = targetUserRes.rows[0]?.role;

      let newStatus = 'approved';
      if (action === 'approve') newStatus = targetRole === 'vet' ? 'verified' : 'approved';
      else if (action === 'reject') newStatus = 'rejected';
      else if (action === 'block') newStatus = 'blocked';
      else if (action === 'unblock') newStatus = targetRole === 'vet' ? 'verified' : 'active';
      else if (action === 'request_info') newStatus = 'info_requested';

      await pool.query("UPDATE users SET status = $1 WHERE id = $2", [newStatus, targetId]);
      if (io && !['approved', 'verified', 'active'].includes(newStatus)) {
        io.in(`user_${targetId}`).disconnectSockets(true);
      }

      if (action === 'request_info') {
        const userRes = await pool.query("SELECT full_name, email FROM users WHERE id = $1", [targetId]);
        if (userRes.rows.length > 0) {
          const user = userRes.rows[0];
          try {
            await mailService.sendMail({
              to: user.email,
              subject: 'Additional Information Requested - Maveshi Sehat AI',
              text: `Dear Dr. ${user.full_name},\n\nThe administrator reviewed your registration application and has requested additional information:\n\n"${message}"\n\nPlease check your profile or contact support to update your information.\n\nBest regards,\nMaveshi Sehat AI Team`
            });
            console.log(`Info Request Email sent to ${user.email}`);
          } catch (mailErr) {
            console.error('Failed to send info request email:', mailErr.message);
          }
        }
      }

      res.status(200).json({ message: `User status updated to ${newStatus} successfully.` });
    } catch (err) {
      if (err instanceof VetAccessError) return res.status(err.status).json({ error: err.message });
      console.error('Error updating user status:', err);
      res.status(500).json({ error: 'Failed to update user status' });
    }
  });

  // Admin Delete User endpoint (DELETE /api/admin/users/:id)
  router.delete('/api/admin/users/:id', async (req, res) => {
    try {
      const targetId = Number.parseInt(req.params.id);
      if (Number.isNaN(Number(targetId))) return res.status(400).json({ error: 'Invalid user ID' });

      const userToDelete = await deleteUser(targetId, res);
      if (!userToDelete) return;

      console.log(`[Admin] Deleted user ${userToDelete.full_name} (ID: ${targetId}, Email: ${userToDelete.email})`);
      res.status(200).json({ message: `User "${userToDelete.full_name}" deleted successfully.` });
    } catch (err) {
      console.error('Error deleting user:', err);
      res.status(500).json({ error: 'Failed to delete user: ' + err.message });
    }
  });

  // Admin Pharmacies List
  router.get('/api/admin/pharmacies', async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT p.*, 
          (SELECT COUNT(*)::int FROM medicines WHERE pharmacy_id = p.id AND deleted_at IS NULL) AS medicines_count,
          (SELECT COUNT(*)::int FROM orders WHERE pharmacy_id = p.id) AS orders_count
        FROM pharmacies p 
        ORDER BY p.created_at DESC
      `);
      res.status(200).json(result.rows);
    } catch (err) {
      res.status(500).json({ error: 'Failed to fetch pharmacies' });
    }
  });

  // Admin Pharmacy Approval & Status Action (Approve, Reject, Block, Unblock)
  router.post(['/api/admin/pharmacies/approve', '/api/admin/pharmacies/action'], async (req, res) => {
    try {
      const { pharmacyId, action } = req.body;
      let status = 'approved';
      if (action === 'approve' || action === 'unblock') status = 'approved';
      else if (action === 'reject') status = 'rejected';
      else if (action === 'block') status = 'blocked';

      await pool.query("UPDATE pharmacies SET status = $1 WHERE id = $2", [status, pharmacyId]);
      res.status(200).json({ message: `Pharmacy ${status} successfully.`, status });
    } catch (err) {
      console.error('Error updating pharmacy status:', err);
      res.status(500).json({ error: 'Failed to update pharmacy status' });
    }
  });

  // Medicines List (with optional pharmacyId filter). /api/medicines serves the mobile marketplace.
  router.get(['/api/admin/medicines', '/api/medicines'], async (req, res) => {
    try {
      const { pharmacyId } = req.query;
      let query = `
        SELECT m.*, p.name as pharmacy_name, p.license_number as pharmacy_license 
        FROM medicines m 
        LEFT JOIN pharmacies p ON m.pharmacy_id = p.id 
      `;
      const params = [];
      const conditions = ['m.deleted_at IS NULL'];
      if (pharmacyId) {
        params.push(Number.parseInt(pharmacyId));
        conditions.push('m.pharmacy_id = $1');
      }
      if (!isAdminRole(req.user.role)) {
        // Buyers only see what they can order
        params.push(COMMISSION_LIMIT);
        conditions.push(
          "p.status = 'approved'", 'NOT COALESCE(p.is_locked, FALSE)', `COALESCE(p.commission_due, 0) < $${params.length}`,
          "COALESCE(p.settings->>'storeOpen', 'true') = 'true'", "m.status IS DISTINCT FROM 'inactive'"
        );
      }
      if (conditions.length > 0) query += ` WHERE ${conditions.join(' AND ')} `;
      query += ` ORDER BY m.id ASC `;
      const result = await pool.query(query, params);
      res.status(200).json(result.rows);
    } catch (err) {
      res.status(500).json({ error: 'Failed to fetch medicines' });
    }
  });

  // Admin Add Medicine
  router.post('/api/admin/medicines', async (req, res) => {
    try {
      const { name, category, pharmacyId, price, stock } = req.body;
      const status = stock === 0 ? 'out_of_stock' : (stock < 15 ? 'low_stock' : 'active');
      const result = await pool.query(
        "INSERT INTO medicines (name, category, pharmacy_id, price, stock, status) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *",
        [name, category, pharmacyId || null, price, stock, status]
      );
      res.status(201).json(result.rows[0]);
    } catch (err) {
      res.status(500).json({ error: 'Failed to add medicine' });
    }
  });

  // Admin Delete Medicine
  router.delete('/api/admin/medicines/:id', async (req, res) => {
    try {
      const { id } = req.params;
      await pool.query("UPDATE medicines SET deleted_at = CURRENT_TIMESTAMP, status = 'inactive' WHERE id = $1 AND deleted_at IS NULL", [id]);
      res.status(200).json({ message: 'Medicine deleted successfully.' });
    } catch (err) {
      res.status(500).json({ error: 'Failed to delete medicine' });
    }
  });

  // Admin Orders List
  router.get('/api/admin/orders', async (req, res) => {
    try {
      const result = await pool.query("SELECT * FROM orders ORDER BY created_at DESC");
      res.status(200).json(result.rows);
    } catch (err) {
      res.status(500).json({ error: 'Failed to fetch orders' });
    }
  });

  // Admin Health Records
  router.get('/api/admin/health-records', async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT d.*, u.full_name as vet_name 
        FROM detections d 
        LEFT JOIN users u ON d.vet_id = u.id 
        ORDER BY d.created_at DESC
      `);
      res.status(200).json(result.rows);
    } catch (err) {
      res.status(500).json({ error: 'Failed to fetch health records' });
    }
  });

  // Admin Health Record Status Update
  router.patch('/api/admin/health-records/:id/status', async (req, res) => {
    try {
      const { id } = req.params;
      const { status } = req.body;
      const result = await pool.query(
        'UPDATE detections SET status = $1 WHERE id = $2 RETURNING *',
        [status, id]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Record not found' });
      }
      res.status(200).json(result.rows[0]);
    } catch (err) {
      console.error('Error updating health record status:', err);
      res.status(500).json({ error: 'Failed to update health record status' });
    }
  });

  // Admin Delete Health Record
  router.delete('/api/admin/health-records/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const result = await pool.query('DELETE FROM detections WHERE id = $1 RETURNING *', [id]);
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Record not found' });
      }
      res.status(200).json({ success: true, message: 'Health record deleted successfully' });
    } catch (err) {
      console.error('Error deleting health record:', err);
      res.status(500).json({ error: 'Failed to delete health record' });
    }
  });

  // Admin Notifications (Unifies broadcasts sent by admin and inbound system alerts)
  router.get('/api/admin/notifications', async (req, res) => {
    try {
      // 1. Fetch announcements broadcasted by admin
      const announcementsRes = await pool.query(
        "SELECT id, 'announcement' AS source, target_audience, type, title, message_en, message_ur, created_at FROM announcements ORDER BY created_at DESC"
      );

      // 2. Fetch inbound admin notifications (system alerts)
      const adminNotifsRes = await pool.query(
        "SELECT id, 'system' AS source, 'admin' AS target_audience, type, type AS title, message_en, message_ur, created_at, read FROM admin_notifications ORDER BY created_at DESC"
      );

      // 3. Format and combine into unified chronological list
      const combined = [
        ...announcementsRes.rows.map(a => ({
          id: `announcement_${a.id}`,
          rawId: a.id,
          source: 'announcement',
          target_audience: a.target_audience || 'all',
          type: a.type || 'general',
          title: a.title || 'Broadcast Announcement',
          message_en: a.message_en,
          message_ur: a.message_ur,
          created_at: a.created_at,
          read: true
        })),
        ...adminNotifsRes.rows.map(n => ({
          id: `system_${n.id}`,
          rawId: n.id,
          source: 'system',
          target_audience: 'admin',
          type: n.type,
          title: n.title ? n.title.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : 'System Notification',
          message_en: n.message_en,
          message_ur: n.message_ur,
          created_at: n.created_at,
          read: n.read
        }))
      ];

      // Sort by newest first
      combined.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

      res.status(200).json(combined);
    } catch (err) {
      console.error('Error fetching admin notifications:', err.message);
      res.status(500).json({ error: 'Failed to fetch admin notifications' });
    }
  });

  // Mark all admin notifications as read
  router.put('/api/admin/notifications/mark-read', async (req, res) => {
    try {
      await pool.query('UPDATE admin_notifications SET read = true WHERE read = false');
      res.json({ success: true, message: 'All admin notifications marked as read' });
    } catch (err) {
      console.error('Error marking admin notifications as read:', err.message);
      res.status(500).json({ error: 'Failed to mark notifications as read' });
    }
  });

  // Admin Announcements
  router.post('/api/admin/announcements', async (req, res) => {
    try {
      const { targetAudience, type, title, messageEn, messageUr } = req.body;
      const audience = targetAudience || 'all';

      const result = await pool.query(
        "INSERT INTO announcements (target_audience, type, title, message_en, message_ur) VALUES ($1, $2, $3, $4, $5) RETURNING *",
        [audience, type || 'general', title, messageEn, messageUr || messageEn]
      );

      const announcement = result.rows[0];

      // Broadcast notification to targeted users (Farmers, Vets, Pharmacies)
      try {
        await broadcastNotification({
          pool,
          io,
          targetAudience: audience,
          type: type || 'general',
          title_en: title || 'Admin Announcement',
          title_ur: messageUr || title || 'انتظامیہ کا اعلان',
          message_en: messageEn || '',
          message_ur: messageUr || messageEn || '',
          data: {
            announcementId: announcement.id,
            targetAudience: audience,
            category: type || 'general'
          }
        });
      } catch (broadcastErr) {
        console.error('Failed to broadcast announcement notification:', broadcastErr.message);
      }

      res.status(201).json(announcement);
    } catch (err) {
      console.error('Error posting announcement:', err.message);
      res.status(500).json({ error: 'Failed to post announcement' });
    }
  });

  // GET Admin Profile
  router.get('/api/admin/profile', async (req, res) => {
    try {
      const result = await pool.query("SELECT id, full_name, email, phone_number, role, status FROM users WHERE id = $1", [req.user.id]);
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Admin profile not found' });
      }
      const admin = result.rows[0];
      res.status(200).json({
        id: admin.id,
        fullName: admin.full_name,
        full_name: admin.full_name,
        email: admin.email,
        phoneNumber: admin.phone_number,
        phone_number: admin.phone_number,
        role: admin.role,
        status: admin.status
      });
    } catch (err) {
      console.error('Error fetching admin profile:', err.message);
      res.status(500).json({ error: 'Failed to fetch admin profile' });
    }
  });

  // UPDATE Admin Profile
  router.put('/api/admin/profile', async (req, res) => {
    try {
      const { full_name, phone_number, email } = req.body;
      if (!full_name || !phone_number || !email) {
        return res.status(400).json({ error: 'Full name, phone number, and email are required.' });
      }

      const checkPhone = await pool.query("SELECT id FROM users WHERE phone_number = $1 AND id != $2", [phone_number.trim(), req.user.id]);
      if (checkPhone.rows.length > 0) {
        return res.status(400).json({ error: 'Phone number is already associated with another account.' });
      }

      let result = await pool.query(
        "UPDATE users SET full_name = $1, phone_number = $2, email = $3 WHERE id = $4 RETURNING id, full_name, email, phone_number, role",
        [full_name.trim(), phone_number.trim(), email.trim(), req.user.id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Admin account not found to update.' });
      }

      const updated = result.rows[0];
      res.status(200).json({
        message: 'Profile updated successfully.',
        user: {
          id: updated.id,
          fullName: updated.full_name,
          full_name: updated.full_name,
          email: updated.email,
          phoneNumber: updated.phone_number,
          phone_number: updated.phone_number,
          role: updated.role
        }
      });
    } catch (err) {
      console.error('Error updating admin profile:', err.message);
      res.status(500).json({ error: 'Failed to update profile.' });
    }
  });

  // CHANGE Admin Password
  router.post('/api/admin/change-password', async (req, res) => {
    try {
      const { currentPassword, newPassword } = req.body;
      if (!currentPassword || !newPassword) {
        return res.status(400).json({ error: 'Both current password and new password are required.' });
      }

      if (newPassword.length < 6) {
        return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
      }

      const adminRes = await pool.query("SELECT * FROM users WHERE id = $1", [req.user.id]);
      if (adminRes.rows.length === 0) {
        return res.status(404).json({ error: 'Admin account not found.' });
      }

      const admin = adminRes.rows[0];
      const isMatch = await bcrypt.compare(currentPassword, admin.password);
      if (!isMatch) {
        return res.status(400).json({ error: 'Current password does not match.' });
      }

      const salt = await bcrypt.genSalt(10);
      const newHashed = await bcrypt.hash(newPassword, salt);
      await pool.query("UPDATE users SET password = $1 WHERE id = $2", [newHashed, admin.id]);

      res.status(200).json({ message: 'Password updated successfully.' });
    } catch (err) {
      console.error('Error changing admin password:', err.message);
      res.status(500).json({ error: 'Failed to update password.' });
    }
  });

  // GET Admin Settings
  router.get('/api/admin/settings', async (req, res) => {
    try {
      const rows = await pool.query("SELECT setting_key, setting_value FROM admin_settings");
      const settingsMap = {};
      rows.rows.forEach(r => {
        const val = typeof r.setting_value === 'string' ? JSON.parse(r.setting_value) : r.setting_value;
        settingsMap[r.setting_key] = val;
      });

      const defaultNotifications = {
        emailNotif: true,
        outbreakAlerts: true,
        newUserReg: true,
        vetReq: true
      };

      const defaultSystem = {
        threshold: 85,
        language: 'Both',
        timezone: 'utc-5',
        enforceAdminLanguage: true
      };

      const defaultAiAssistant = {
        enabled: true,
        messageEn: 'Sehat Assistant is temporarily paused for scheduled maintenance by administration. Please consult our registered veterinarians directly.',
        messageUr: 'انتظامیہ کی جانب سے صحت اسسٹنٹ سروس عارضی طور پر روک دی گئی ہے۔ برائے مہربانی رجسٹرڈ ویٹرنری ڈاکٹرز سے براہ راست رابطہ کریں۔'
      };

      res.status(200).json({
        notifications: settingsMap.notifications || defaultNotifications,
        system: settingsMap.system || defaultSystem,
        aiAssistant: settingsMap.ai_assistant || defaultAiAssistant
      });
    } catch (err) {
      console.error('Error fetching admin settings:', err.message);
      res.status(500).json({ error: 'Failed to fetch settings' });
    }
  });

  // SAVE Admin Settings
  router.post('/api/admin/settings', async (req, res) => {
    try {
      const { key, value } = req.body;
      if (!key || value === undefined) {
        return res.status(400).json({ error: 'Setting key and value are required.' });
      }

      await pool.query(`
        INSERT INTO admin_settings (setting_key, setting_value, updated_at)
        VALUES ($1, $2, CURRENT_TIMESTAMP)
        ON CONFLICT (setting_key)
        DO UPDATE SET setting_value = $2, updated_at = CURRENT_TIMESTAMP
      `, [key, JSON.stringify(value)]);

      if (io) {
        io.emit('systemSettingsUpdated', { key, value });
      }

      res.status(200).json({ message: 'Settings saved successfully.', key, value });
    } catch (err) {
      console.error('Error saving admin settings:', err.message);
      res.status(500).json({ error: 'Failed to save settings.' });
    }
  });

  // GET Mobile App Settings
  router.get('/api/app/settings', async (req, res) => {
    try {
      const result = await pool.query("SELECT setting_value FROM admin_settings WHERE setting_key = 'system'");
      if (result.rows.length > 0) {
        const val = typeof result.rows[0].setting_value === 'string' 
          ? JSON.parse(result.rows[0].setting_value) 
          : result.rows[0].setting_value;
        return res.status(200).json(val);
      }
      res.status(200).json({ language: 'Both', enforceAdminLanguage: true, timezone: 'utc-5', threshold: 85 });
    } catch (err) {
      res.status(200).json({ language: 'Both', enforceAdminLanguage: true, timezone: 'utc-5', threshold: 85 });
    }
  });

  return router;
};
