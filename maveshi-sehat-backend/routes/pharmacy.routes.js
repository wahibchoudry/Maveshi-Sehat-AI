const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { listHandler, notifyAdmin, saveBase64Image } = require('../utils/routeHelpers');
const { withTransaction } = require('../utils/transaction');
const { loginLimits, registerLimit } = require('../utils/rateLimits');
const { cleanPharmacySettings, readPharmacySettings } = require('../utils/pharmacySettings');
const {
  COMMISSION_LIMIT, DELIVERY_CHARGES, OrderError,
  readItems, createOrder, changeOrderStatus, reviewPayment, emailPharmacyAboutOrder
} = require('../services/orderService');
const mailService = require('../config/mail');
const { getResetPasswordEmailHtml } = require('../utils/emailTemplates');
const { issueOtp, checkOtp, clearOtps } = require('../utils/otpStore');
const { signPharmacyToken, requirePharmacy, requireOwnPharmacy, requireUser, requireSelf } = require('../middleware/auth');

// Kept apart from user codes: the same email can belong to both a user and a pharmacy
const otpKey = (pharmacy) => `pharmacy:${pharmacy.id}`;

const maskEmail = (email) => {
  const at = email.lastIndexOf('@');
  return at > 0 ? `${email.slice(0, Math.min(2, at))}***${email.slice(at)}` : email;
};

const readText = (value) => value || null;
const readInteger = (value) => Number.parseInt(value, 10);

// What a pharmacy can change about its medicine: the field it sends, its column and how the value is read
const MEDICINE_COLUMNS = {
  name: { column: 'name', read: (value) => value },
  nameUrdu: { column: 'name_urdu', read: readText },
  manufacturer: { column: 'manufacturer', read: readText },
  dosageForm: { column: 'dosage_form', read: readText },
  strength: { column: 'strength', read: readText },
  category: { column: 'category', read: (value) => value },
  price: { column: 'price', read: Number.parseFloat },
  stock: { column: 'stock', read: readInteger },
  minStock: { column: 'min_stock', read: readInteger },
  maxStock: { column: 'max_stock', read: readInteger },
  batchNumber: { column: 'batch_number', read: readText },
  expiryDate: { column: 'expiry_date', read: readText },
  activeIngredients: { column: 'active_ingredients', read: readText },
  description: { column: 'description', read: readText },
  prescriptionRequired: { column: 'prescription_required', read: (value) => String(value) === 'true' },
  imageUrl: { column: 'image_url', read: readText },
  status: { column: 'status', read: (value) => value }
};

module.exports = (pool) => {
  const sendOrderError = (res, err, action) => {
    if (err instanceof OrderError) return res.status(err.status).json({ error: err.message, ...err.details });
    console.error(`Failed to ${action}:`, err.message);
    res.status(500).json({ error: `Failed to ${action}.` });
  };

  const findPharmacyByLogin = async (emailOrPhone) => {
    const loginId = String(emailOrPhone || '').trim();
    if (!loginId) return null;
    const { rows } = await pool.query(
      'SELECT id, name, owner_name, email FROM pharmacies WHERE LOWER(email) = LOWER($1) OR phone = $1 ORDER BY id LIMIT 1',
      [loginId]
    );
    return rows[0] || null;
  };

  // Pharmacy Registration
  router.post('/api/pharmacy/register', registerLimit, async (req, res) => {
    try {
      const {
        name, nameUrdu, licenseNumber, licenseExpiry, ownerName,
        cnic, phone, whatsapp, email, password, address,
        province, city, businessHours, description,
        licenseDocumentUrl, cnicDocumentUrl
      } = req.body;

      const exists = await pool.query(
        'SELECT * FROM pharmacies WHERE email = $1 OR license_number = $2 OR phone = $3',
        [email, licenseNumber, phone]
      );
      if (exists.rows.length > 0) {
        return res.status(400).json({ error: 'Pharmacy with this email, phone, or license number already exists!' });
      }

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      const result = await pool.query(
        `INSERT INTO pharmacies (
          name, name_urdu, license_number, license_expiry, owner_name,
          cnic, phone, whatsapp, email, password, address,
          province, city, business_hours, description,
          license_document_url, cnic_document_url, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 'pending') RETURNING id, name, email`,
        [
          name, nameUrdu || null, licenseNumber, licenseExpiry || null, ownerName,
          cnic || null, phone, whatsapp || null, email, hashedPassword, address || null,
          province || null, city || null, businessHours || null, description || null,
          licenseDocumentUrl || null, cnicDocumentUrl || null
        ]
      );

      await pool.query(
        `INSERT INTO admin_notifications (type, message_en, message_ur) 
         VALUES ('pharmacy_approval', $1, $2)`,
        [
          `New pharmacy application awaiting CNIC & License verification - ${name} (${ownerName})`,
          `${name} نے فارمیسی رجسٹریشن کے لیے لائسنس اور شناختی کارڈ جمع کرایا ہے — جانچ درکار ہے`
        ]
      );

      res.status(201).json({
        message: 'Registration successful! Your application and verification documents are pending admin review.',
        pharmacy: result.rows[0]
      });
    } catch (err) {
      console.error('Pharmacy Registration Error:', err.message);
      res.status(500).json({ error: 'Server error during pharmacy registration.' });
    }
  });

  // Pharmacy Login
  router.post('/api/pharmacy/login', loginLimits, async (req, res) => {
    try {
      const { emailOrPhone, password } = req.body;

      const result = await pool.query(
        'SELECT * FROM pharmacies WHERE email = $1 OR phone = $1',
        [emailOrPhone]
      );

      if (result.rows.length === 0) {
        return res.status(400).json({ error: 'Invalid email/phone number or pharmacy not registered.' });
      }

      const pharmacy = result.rows[0];

      if (pharmacy.status === 'pending') {
        return res.status(403).json({
          error: 'Your pharmacy portal account is pending admin approval. The administrator is currently reviewing your DRAP License and CNIC documents.'
        });
      }
      if (pharmacy.status === 'rejected') {
        return res.status(403).json({ error: 'Your pharmacy registration request was rejected by admin.' });
      }
      if (pharmacy.status === 'blocked') {
        return res.status(403).json({ error: 'Your pharmacy account has been blocked by administrator. Please contact support.' });
      }

      const isMatch = await bcrypt.compare(password, pharmacy.password);
      if (!isMatch) {
        return res.status(400).json({ error: 'Invalid password.' });
      }

      res.status(200).json({
        message: 'Login successful!',
        token: signPharmacyToken(pharmacy),
        pharmacy: {
          id: pharmacy.id,
          name: pharmacy.name,
          nameUrdu: pharmacy.name_urdu,
          email: pharmacy.email,
          phone: pharmacy.phone,
          status: pharmacy.status
        }
      });
    } catch (err) {
      console.error('Pharmacy Login Error:', err.message);
      res.status(500).json({ error: 'Server error during pharmacy login.' });
    }
  });

  // Get Admin Announcements relevant to pharmacies
  router.post('/api/pharmacy/forgot-password', async (req, res) => {
    try {
      const pharmacy = await findPharmacyByLogin(req.body.emailOrPhone);
      if (!pharmacy) {
        return res.status(404).json({ error: 'No pharmacy found with this email or phone number.' });
      }

      const otp = await issueOtp(pool, otpKey(pharmacy));
      if (!otp) {
        return res.status(429).json({ error: 'Too many codes requested. Please try again in an hour.' });
      }

      try {
        await mailService.sendMail({
          to: pharmacy.email,
          subject: `${otp} is your Maveshi Sehat password reset code`,
          html: getResetPasswordEmailHtml(pharmacy.owner_name || pharmacy.name, otp),
          text: `Your Maveshi Sehat AI pharmacy password reset code is: ${otp}. It will expire in 10 minutes.`
        });
      } catch (mailErr) {
        console.error(`[Pharmacy Password Reset] Mail send error for pharmacy ${pharmacy.id}:`, mailErr.message);
        return res.status(502).json({ error: 'We could not send the email. Please try again shortly.' });
      }

      res.status(200).json({ success: true, email: maskEmail(pharmacy.email) });
    } catch (err) {
      console.error('Pharmacy Forgot Password Error:', err.message);
      res.status(500).json({ error: 'Server error processing password reset request.' });
    }
  });

  router.post('/api/pharmacy/reset-password', async (req, res) => {
    try {
      const { emailOrPhone, otp, newPassword } = req.body;
      if (!emailOrPhone || !otp || !newPassword) {
        return res.status(400).json({ error: 'Email or phone, verification code, and new password are required.' });
      }
      if (String(newPassword).length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      }

      const pharmacy = await findPharmacyByLogin(emailOrPhone);
      if (!pharmacy || !(await checkOtp(pool, otpKey(pharmacy), String(otp).trim()))) {
        return res.status(400).json({ error: 'Invalid or expired verification code. Please check it or request a new one.' });
      }

      const hashedPassword = await bcrypt.hash(String(newPassword), 10);
      await pool.query('UPDATE pharmacies SET password = $1 WHERE id = $2', [hashedPassword, pharmacy.id]);
      await clearOtps(pool, otpKey(pharmacy));

      res.status(200).json({ success: true, message: 'Password reset successfully! You can now log in.' });
    } catch (err) {
      console.error('Pharmacy Reset Password Error:', err.message);
      res.status(500).json({ error: 'Server error resetting password.' });
    }
  });

  router.get('/api/pharmacy/announcements', requirePharmacy, async (req, res) => {
    try {
      const result = await pool.query(
        "SELECT * FROM announcements WHERE target_audience = 'all' OR target_audience LIKE '%pharmac%' ORDER BY created_at DESC LIMIT 20"
      );
      res.status(200).json(result.rows);
    } catch (err) {
      console.error('Error fetching pharmacy announcements:', err.message);
      res.status(500).json({ error: 'Failed to fetch announcements' });
    }
  });

  // Pharmacy Dashboard Stats
  router.get('/api/pharmacy/dashboard-stats', requirePharmacy, async (req, res) => {
    try {
      const pharmacyId = req.pharmacy.id;

      const pId = Number.parseInt(pharmacyId);

      // All-time revenue / Total Sales GMV (all non-cancelled orders)
      const revRes = await pool.query(
        "SELECT COALESCE(SUM(total_price), 0) FROM orders WHERE pharmacy_id = $1 AND status NOT IN ('cancelled', 'rejected')",
        [pId]
      );
      const totalRevenue = Number.parseFloat(revRes.rows[0].coalesce) || 0.00;

      // Today's revenue (all non-cancelled orders today)
      const todayRevRes = await pool.query(
        "SELECT COALESCE(SUM(total_price), 0) FROM orders WHERE pharmacy_id = $1 AND status NOT IN ('cancelled', 'rejected') AND created_at >= CURRENT_DATE",
        [pId]
      );
      const todayRevenue = Number.parseFloat(todayRevRes.rows[0].coalesce) || 0.00;

      // This Month's revenue (all non-cancelled orders this month)
      const monthRevRes = await pool.query(
        "SELECT COALESCE(SUM(total_price), 0) FROM orders WHERE pharmacy_id = $1 AND status NOT IN ('cancelled', 'rejected') AND created_at >= DATE_TRUNC('month', CURRENT_DATE)",
        [pId]
      );
      const monthRevenue = Number.parseFloat(monthRevRes.rows[0].coalesce) || 0.00;

      const actRes = await pool.query(
        "SELECT COUNT(*) FROM orders WHERE pharmacy_id = $1 AND status NOT IN ('delivered', 'completed', 'cancelled')",
        [pId]
      );
      const activeOrdersCount = Number.parseInt(actRes.rows[0].count) || 0;

      const medRes = await pool.query(
        "SELECT COUNT(*) FROM medicines WHERE pharmacy_id = $1 AND deleted_at IS NULL",
        [pId]
      );
      const medicineListingsCount = Number.parseInt(medRes.rows[0].count) || 0;

      const alertRes = await pool.query(
        "SELECT COUNT(*) FROM medicines WHERE pharmacy_id = $1 AND deleted_at IS NULL AND (stock < min_stock OR status = 'out_of_stock')",
        [pId]
      );
      const stockAlertsCount = Number.parseInt(alertRes.rows[0].count) || 0;

      // Orders requiring prescription (Rx)
      let rxOrdersCount = 0;
      try {
        const rxRes = await pool.query(`
          SELECT COUNT(DISTINCT o.id) 
          FROM orders o 
          JOIN order_items oi ON o.id = oi.order_id 
          JOIN medicines m ON oi.medicine_id = m.id 
          WHERE o.pharmacy_id = $1 AND m.prescription_required = TRUE
        `, [pId]);
        rxOrdersCount = Number.parseInt(rxRes.rows[0].count) || 0;
      } catch (e) {
        console.warn('rxRes error:', e.message);
      }

      // Order Pipeline Breakdown
      const pipelineRes = await pool.query(`
        SELECT status, COUNT(*)::int as count 
        FROM orders 
        WHERE pharmacy_id = $1 
        GROUP BY status
      `, [pId]);
      const pipeline = {
        pending: 0,
        confirmed: 0,
        shipped: 0,
        delivered: 0,
        cancelled: 0
      };
      pipelineRes.rows.forEach(r => {
        const s = (r.status || '').toLowerCase();
        if (s === 'pending') {
          pipeline.pending += r.count;
        } else if (s === 'confirmed' || s === 'processing') {
          pipeline.confirmed += r.count;
        } else if (s === 'shipped' || s === 'dispatched') {
          pipeline.shipped += r.count;
        } else if (s === 'delivered' || s === 'completed') {
          pipeline.delivered += r.count;
        } else if (s === 'cancelled' || s === 'rejected') {
          pipeline.cancelled += r.count;
        }
      });

      // Top Selling Medicines
      let topSellingList = [];
      try {
        const topSellRes = await pool.query(`
          SELECT m.name, m.dosage_form, m.strength, COALESCE(SUM(oi.quantity), 0)::int as sold_count, COALESCE(SUM(oi.price * oi.quantity), 0) as total_sales
          FROM order_items oi
          JOIN medicines m ON oi.medicine_id = m.id
          WHERE m.pharmacy_id = $1
          GROUP BY m.id, m.name, m.dosage_form, m.strength
          ORDER BY sold_count DESC
          LIMIT 5
        `, [pId]);
        topSellingList = topSellRes.rows;
      } catch (e) {
        console.warn('topSellRes error:', e.message);
      }

      const recentOrdersRes = await pool.query(
        "SELECT * FROM orders WHERE pharmacy_id = $1 ORDER BY created_at DESC LIMIT 5",
        [pId]
      );

      const stockAlertsRes = await pool.query(
        "SELECT * FROM medicines WHERE pharmacy_id = $1 AND deleted_at IS NULL AND stock < min_stock ORDER BY stock ASC LIMIT 5",
        [pId]
      );

      // Pharmacy account & commission debt lock check
      const pharmInfoRes = await pool.query(
        "SELECT id, is_locked, lock_reason, commission_due FROM pharmacies WHERE id = $1",
        [pId]
      );
      const pharmRow = pharmInfoRes.rows[0] || {};
      const commissionDue = Number.parseFloat(pharmRow.commission_due) || 0.00;
      const isLocked = pharmRow.is_locked || commissionDue >= 2000.00;

      res.status(200).json({
        stats: {
          totalRevenue,
          todayRevenue,
          monthRevenue,
          activeOrders: activeOrdersCount,
          medicineListings: medicineListingsCount,
          stockAlerts: stockAlertsCount,
          rxOrdersCount,
          pipeline,
          commissionDue,
          isLocked,
          lockReason: pharmRow.lock_reason,
          creditLimit: 2000.00,
          minSettlement: 1000.00
        },
        recentOrders: recentOrdersRes.rows,
        stockAlertsList: stockAlertsRes.rows,
        topSellingMedicines: topSellingList
      });
    } catch (err) {
      console.error('Pharmacy Stats Error:', err.message);
      res.status(500).json({ error: 'Failed to fetch pharmacy dashboard stats.' });
    }
  });

  // GET Pharmacy Medicines
  router.get('/api/pharmacy/medicines', requirePharmacy, listHandler(pool, "SELECT * FROM medicines WHERE pharmacy_id = $1 AND deleted_at IS NULL ORDER BY id ASC", 'Failed to fetch medicines.', (req) => [req.pharmacy.id]));

  // ADD Pharmacy Medicine
  router.post('/api/pharmacy/medicines', requirePharmacy, async (req, res) => {
    try {
      const {
        name, nameUrdu, manufacturer, dosageForm, strength, category,
        price, stock, minStock, maxStock, batchNumber, expiryDate,
        activeIngredients, description, prescriptionRequired, imageUrl
      } = req.body;

      const pharmacyId = req.pharmacy.id;
      let mStock = Number.parseInt(minStock);
      if (Number.isNaN(mStock)) {
        const { rows } = await pool.query('SELECT settings FROM pharmacies WHERE id = $1', [pharmacyId]);
        mStock = readPharmacySettings(rows[0]?.settings).stockThreshold;
      }
      const mxStock = maxStock !== undefined ? Number.parseInt(maxStock) : 100;
      const curStock = Number.parseInt(stock);
      const status = curStock === 0 ? 'out_of_stock' : (curStock < mStock ? 'low_stock' : 'active');
      const rxReq = prescriptionRequired === true || prescriptionRequired === 'true';

      const result = await pool.query(
        `INSERT INTO medicines (
          name, name_urdu, manufacturer, dosage_form, strength, category, 
          pharmacy_id, price, stock, min_stock, max_stock, batch_number, 
          expiry_date, active_ingredients, description, prescription_required, image_url, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18) RETURNING *`,
        [
          name, nameUrdu || null, manufacturer || null, dosageForm || null, strength || null, category,
          pharmacyId, Number.parseFloat(price), curStock, mStock, mxStock, batchNumber || null,
          expiryDate || null, activeIngredients || null, description || null, rxReq, imageUrl || null, status
        ]
      );
      res.status(201).json(result.rows[0]);
    } catch (err) {
      console.error('Error adding medicine:', err.message);
      res.status(500).json({ error: 'Failed to add medicine.' });
    }
  });

  // Changes only the fields that are sent
  router.put('/api/pharmacy/medicines/:id', requirePharmacy, async (req, res) => {
    try {
      const sent = Object.keys(MEDICINE_COLUMNS).filter((field) => req.body[field] !== undefined);
      if (sent.length === 0) return res.status(400).json({ error: 'Nothing to update.' });
      const values = sent.map((field) => MEDICINE_COLUMNS[field].read(req.body[field]));
      if (values.some(Number.isNaN)) return res.status(400).json({ error: 'Price and stock must be numbers.' });

      const result = await withTransaction(pool, async (client) => {
        const updated = await client.query(
          `UPDATE medicines SET ${sent.map((field, index) => `${MEDICINE_COLUMNS[field].column} = $${index + 3}`).join(', ')}
           WHERE id = $1 AND pharmacy_id = $2 AND deleted_at IS NULL RETURNING *`,
          [Number.parseInt(req.params.id), req.pharmacy.id, ...values]
        );
        const stockChanged = sent.includes('stock') || sent.includes('minStock');
        if (updated.rows.length === 0 || !stockChanged || sent.includes('status')) return updated;
        // A medicine the pharmacy has hidden stays hidden
        return client.query(
          `UPDATE medicines SET last_restocked = CURRENT_TIMESTAMP, status = CASE
             WHEN status = 'inactive' THEN status
             WHEN stock = 0 THEN 'out_of_stock'
             WHEN stock < min_stock THEN 'low_stock'
             ELSE 'active' END
           WHERE id = $1 RETURNING *`,
          [updated.rows[0].id]
        );
      });
      if (result.rows.length === 0) return res.status(404).json({ error: 'Medicine not found.' });
      res.status(200).json(result.rows[0]);
    } catch (err) {
      console.error('Error updating medicine:', err.message);
      res.status(500).json({ error: 'Failed to update medicine.' });
    }
  });

  // DELETE Pharmacy Medicine
  router.delete('/api/pharmacy/medicines/:id', requirePharmacy, async (req, res) => {
    try {
      const { id } = req.params;
      const result = await pool.query(
        `UPDATE medicines SET deleted_at = CURRENT_TIMESTAMP, status = 'inactive'
         WHERE id = $1 AND pharmacy_id = $2 AND deleted_at IS NULL RETURNING id`,
        [Number.parseInt(id), req.pharmacy.id]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: 'Medicine not found.' });
      res.status(200).json({ message: 'Medicine deleted successfully.' });
    } catch (err) {
      res.status(500).json({ error: 'Failed to delete medicine.' });
    }
  });

  // Pharmacy Analytics
  router.get('/api/pharmacy/analytics', requirePharmacy, async (req, res) => {
    try {
      const pharmacyId = req.pharmacy.id;
      const pId = Number.parseInt(pharmacyId);

      const revRes = await pool.query(
        "SELECT COALESCE(SUM(total_price), 0) as sum FROM orders WHERE pharmacy_id = $1 AND status NOT IN ('cancelled', 'rejected')",
        [pId]
      );
      const totalRevenue = Number.parseFloat(revRes.rows[0].sum) || 0.00;

      const ordRes = await pool.query(
        "SELECT COUNT(*) FROM orders WHERE pharmacy_id = $1",
        [pId]
      );
      const totalOrders = Number.parseInt(ordRes.rows[0].count) || 0;

      const custRes = await pool.query(
        "SELECT COUNT(DISTINCT buyer_name) FROM orders WHERE pharmacy_id = $1",
        [pId]
      );
      const activeCustomers = Number.parseInt(custRes.rows[0].count) || 0;

      const avgRes = await pool.query(
        "SELECT COALESCE(AVG(total_price), 0) as avg FROM orders WHERE pharmacy_id = $1 AND status NOT IN ('cancelled', 'rejected')",
        [pId]
      );
      const avgOrderValue = Number.parseFloat(avgRes.rows[0].avg) || 0.00;

      const monthlyRes = await pool.query(
        `SELECT 
           TO_CHAR(created_at, 'Mon') as month_name,
           SUM(total_price)::float as revenue,
           COUNT(*)::int as order_count,
           DATE_TRUNC('month', created_at) as month_date
         FROM orders 
         WHERE pharmacy_id = $1 AND status NOT IN ('cancelled', 'rejected') AND created_at >= NOW() - INTERVAL '6 months'
         GROUP BY TO_CHAR(created_at, 'Mon'), DATE_TRUNC('month', created_at)
         ORDER BY month_date ASC`,
        [pId]
      );

      let monthlyData = monthlyRes.rows.map(row => ({
        name: row.month_name,
        Revenue: row.revenue,
        Orders: row.order_count
      }));

      if (monthlyData.length === 0) {
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
        monthlyData = months.map(m => ({ name: m, Revenue: 0, Orders: 0 }));
      }

      const topMedsRes = await pool.query(
        `SELECT 
           m.id,
           m.name,
           m.name_urdu,
           COUNT(oi.id)::int as order_count,
           SUM(oi.quantity * oi.price)::float as total_sales
         FROM order_items oi
         JOIN medicines m ON oi.medicine_id = m.id
         WHERE m.pharmacy_id = $1
         GROUP BY m.id, m.name, m.name_urdu
         ORDER BY order_count DESC, total_sales DESC
         LIMIT 5`,
        [pId]
      );

      const topMedicines = topMedsRes.rows.map(row => ({
        name: row.name,
        nameUrdu: row.name_urdu || '',
        orders: row.order_count,
        sales: row.total_sales
      }));

      const distRes = await pool.query(
        `SELECT status, COUNT(*)::int as count FROM orders WHERE pharmacy_id = $1 GROUP BY status`,
        [pId]
      );

      let completedCount = 0;
      let processingCount = 0;
      let cancelledCount = 0;
      let totalDist = 0;

      distRes.rows.forEach(r => {
        const cnt = r.count;
        totalDist += cnt;
        if (r.status.toLowerCase() === 'completed' || r.status.toLowerCase() === 'delivered') {
          completedCount += cnt;
        } else if (r.status.toLowerCase() === 'processing' || r.status.toLowerCase() === 'pending' || r.status.toLowerCase() === 'dispatched') {
          processingCount += cnt;
        } else if (r.status.toLowerCase() === 'cancelled') {
          cancelledCount += cnt;
        }
      });

      const distribution = {
        completed: totalDist > 0 ? Math.round((completedCount / totalDist) * 100) : 0,
        processing: totalDist > 0 ? Math.round((processingCount / totalDist) * 100) : 0,
        cancelled: totalDist > 0 ? Math.round((cancelledCount / totalDist) * 100) : 0
      };

      const repeatBuyersRes = await pool.query(
        `WITH buyer_counts AS (
           SELECT buyer_name, COUNT(*) as ord_cnt FROM orders WHERE pharmacy_id = $1 GROUP BY buyer_name
         )
         SELECT 
           COUNT(*)::float as total_buyers,
           SUM(CASE WHEN ord_cnt > 1 THEN 1 ELSE 0 END)::float as repeat_buyers
         FROM buyer_counts`,
        [pId]
      );

      const totalBuyers = Number.parseFloat(repeatBuyersRes.rows[0].total_buyers) || 0;
      const repeatBuyers = Number.parseFloat(repeatBuyersRes.rows[0].repeat_buyers) || 0;
      const customerRetention = totalBuyers > 0 ? Math.round((repeatBuyers / totalBuyers) * 100) : 0;

      res.status(200).json({
        kpis: {
          totalRevenue,
          totalOrders,
          activeCustomers,
          avgOrderValue
        },
        revenueOverview: monthlyData,
        topMedicines,
        distribution,
        customerRetention
      });
    } catch (err) {
      console.error('Pharmacy Analytics Error:', err.message);
      res.status(500).json({ error: 'Failed to fetch pharmacy analytics.' });
    }
  });

  // GET Pharmacy Orders
  router.get('/api/pharmacy/orders', requirePharmacy, listHandler(pool, "SELECT * FROM orders WHERE pharmacy_id = $1 ORDER BY created_at DESC", 'Failed to fetch orders.', (req) => [req.pharmacy.id]));

  // UPDATE Order Status
  router.put('/api/pharmacy/orders/:id/status', requirePharmacy, async (req, res) => {
    try {
      const order = await withTransaction(pool, (client) =>
        changeOrderStatus(client, req.params.id, req.pharmacy.id, req.body?.status));
      res.status(200).json(order);
    } catch (err) {
      sendOrderError(res, err, 'update order status');
    }
  });

  // GET Order Items
  router.get('/api/pharmacy/orders/:id/items', requirePharmacy, async (req, res) => {
    try {
      const { id } = req.params;
      const result = await pool.query(
        `SELECT oi.quantity, oi.price, m.name, m.name_urdu 
         FROM order_items oi
         JOIN medicines m ON oi.medicine_id = m.id
         JOIN orders o ON oi.order_id = o.id
         WHERE oi.order_id = $1 AND o.pharmacy_id = $2`,
        [id, req.pharmacy.id]
      );
      res.status(200).json(result.rows);
    } catch (err) {
      console.error('Error fetching order items:', err.message);
      res.status(500).json({ error: 'Failed to fetch order items.' });
    }
  });

  // GET Orders for a specific user / farmer (Order History & Live Condition Tracking)
  router.get('/api/pharmacy/orders/user/:userId', requireSelf('userId'), async (req, res) => {
    try {
      // Older orders have no user_id, so also match the caller's registered phone number
      const params = [req.user.id];
      let whereClause = 'WHERE (o.user_id = $1';
      if (req.user.phone_number) {
        params.push(req.user.phone_number);
        whereClause += ' OR (o.user_id IS NULL AND (o.phone = $2 OR o.sender_phone = $2))';
      }
      whereClause += ')';

      const result = await pool.query(
        `SELECT 
           o.*, 
           p.name as pharmacy_name, 
           p.name_urdu as pharmacy_name_urdu,
           p.phone as pharmacy_phone, 
           p.city as pharmacy_city,
           p.address as pharmacy_address,
           p.whatsapp as pharmacy_whatsapp,
           COALESCE(
             (
               SELECT json_agg(json_build_object(
                 'id', oi.id,
                 'medicine_id', oi.medicine_id,
                 'name', m.name,
                 'name_urdu', m.name_urdu,
                 'quantity', oi.quantity,
                 'price', oi.price,
                 'image_url', m.image_url
               ))
               FROM order_items oi
               LEFT JOIN medicines m ON oi.medicine_id = m.id
               WHERE oi.order_id = o.id
             ), '[]'::json
           ) as items
         FROM orders o
         LEFT JOIN pharmacies p ON o.pharmacy_id = p.id
         ${whereClause}
         ORDER BY o.created_at DESC`,
        params
      );

      res.status(200).json(result.rows);
    } catch (err) {
      console.error('Error fetching user orders history:', err.message);
      res.status(500).json({ error: 'Failed to fetch user order history.' });
    }
  });

  // CREATE Order. The price, payment status and commission sent by the app are never trusted: see orderService.
  router.post('/api/pharmacy/orders', requireUser, async (req, res) => {
    try {
      const {
        buyerName, buyerNameUrdu, pharmacyId, totalPrice, paymentMethod, items,
        deliveryAddress, phone, transactionId, senderPhone, paymentProofBase64, prescriptionBase64
      } = req.body;

      const pId = Number(pharmacyId);
      if (!buyerName || !Number.isInteger(pId) || pId <= 0) {
        return res.status(400).json({ error: 'Missing required parameters or empty items list.' });
      }
      if (!['COD', 'JazzCash', 'EasyPaisa', 'Online'].includes(paymentMethod)) {
        return res.status(400).json({ error: 'Please choose a valid payment method.' });
      }
      const quantities = readItems(items);

      if (!deliveryAddress || typeof deliveryAddress !== 'string' || deliveryAddress.trim().length < 5) {
        return res.status(400).json({ error: 'A complete delivery address (minimum 5 characters) is required.' });
      }

      if (!phone || typeof phone !== 'string' || phone.trim().replace(/\D/g, '').length < 10) {
        return res.status(400).json({ error: 'A valid Pakistani contact phone number (at least 10-11 digits) is required.' });
      }

      const isOnline = paymentMethod !== 'COD';
      if (isOnline && !transactionId && !paymentProofBase64) {
        return res.status(400).json({ error: 'Please add the transaction ID or a photo of your payment receipt.' });
      }

      const saveImage = async (base64, prefix) => {
        if (!base64 || typeof base64 !== 'string') return null;
        return (await saveBase64Image(pool, req, base64, prefix)).url;
      };
      const proofUrl = isOnline ? await saveImage(paymentProofBase64, 'order-proof') : null;
      const prescriptionUrl = await saveImage(prescriptionBase64, 'order-prescription');

      const result = await withTransaction(pool, (client) => createOrder(client, {
        userId: req.user.id, quantities, pharmacyId: pId, shownTotal: totalPrice, paymentMethod, transactionId, proofUrl, prescriptionUrl,
        buyer: { name: buyerName, nameUrdu: buyerNameUrdu, address: deliveryAddress.trim(), phone: phone.trim(), senderPhone }
      }));
      const { order, pharmacy, commissionDue } = result;

      // The order is saved: a failed alert must not make it look like it was not
      try {
        if (commissionDue >= COMMISSION_LIMIT) {
          await notifyAdmin(pool, 'pharmacy_commission_lock',
            `⚠️ Pharmacy '${pharmacy.name}' stock has been blocked. Outstanding commission reached Rs. ${commissionDue.toFixed(2)} (Limit: Rs. 2,000).`,
            `فارمیسی '${pharmacy.name}' کی کمیشن بقایا رقم 2,000 روپے سے زائد ہونے کی وجہ سے سٹاک بلاک کر دیا گیا ہے`);
        }
        if (isOnline) {
          await notifyAdmin(pool, 'order_payment_verification',
            `New ${paymentMethod} receipt for Order #${order.id} (Rs. ${order.total_price}) from ${buyerName} (TID: ${transactionId || 'N/A'})`,
            `آرڈر #${order.id} (رقم: ${order.total_price} روپے) کے لیے ادائیگی کی رسید جمع کرائی گئی ہے — جانچ درکار ہے`);
        }
      } catch (notifErr) {
        console.warn('Admin notification error for order:', notifErr.message);
      }
      void emailPharmacyAboutOrder(result);

      res.status(201).json(order);
    } catch (err) {
      sendOrderError(res, err, 'create order');
    }
  });

  // GET Pharmacy Profile
  router.get('/api/pharmacy/profile', requirePharmacy, async (req, res) => {
    try {
      const pharmacyId = req.pharmacy.id;
      const result = await pool.query(
        `SELECT id, name, name_urdu, license_number, license_expiry, owner_name, cnic, phone, whatsapp, email, 
                address, province, city, business_hours, description, status,
                payment_wallet_type, payment_account_title, payment_account_number,
                commission_rate, commission_due, commission_paid, is_locked, lock_reason 
         FROM pharmacies WHERE id = $1`,
        [Number.parseInt(pharmacyId)]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Pharmacy profile not found.' });
      }
      res.status(200).json(result.rows[0]);
    } catch (err) {
      res.status(500).json({ error: 'Failed to fetch profile.' });
    }
  });

  // UPDATE Pharmacy Profile
  router.put('/api/pharmacy/profile', requirePharmacy, async (req, res) => {
    try {
      const {
        name, nameUrdu, ownerName, phone, whatsapp,
        address, province, city, businessHours, description,
        paymentWalletType, paymentAccountTitle, paymentAccountNumber
      } = req.body;

      const result = await pool.query(
        `UPDATE pharmacies SET 
          name = $1, name_urdu = $2, owner_name = $3, phone = $4, whatsapp = $5,
          address = $6, province = $7, city = $8, business_hours = $9, description = $10,
          payment_wallet_type = COALESCE($11, payment_wallet_type),
          payment_account_title = COALESCE($12, payment_account_title),
          payment_account_number = COALESCE($13, payment_account_number)
        WHERE id = $14 
        RETURNING id, name, name_urdu, owner_name, phone, whatsapp, address, province, city, business_hours, description, status,
                  payment_wallet_type, payment_account_title, payment_account_number,
                  commission_rate, commission_due, commission_paid, is_locked, lock_reason`,
        [
          name, nameUrdu, ownerName, phone, whatsapp,
          address, province, city, businessHours, description,
          paymentWalletType || null, paymentAccountTitle || null, paymentAccountNumber || null,
          req.pharmacy.id
        ]
      );
      res.status(200).json(result.rows[0]);
    } catch (err) {
      res.status(500).json({ error: 'Failed to update profile.' });
    }
  });

  // Store settings: `saved` is false until the pharmacy saves them for the first time
  router.get('/api/pharmacy/settings', requirePharmacy, async (req, res) => {
    try {
      const { rows } = await pool.query('SELECT settings FROM pharmacies WHERE id = $1', [req.pharmacy.id]);
      res.status(200).json({ settings: readPharmacySettings(rows[0]?.settings), saved: Boolean(rows[0]?.settings) });
    } catch (err) {
      console.error('Error fetching pharmacy settings:', err.message);
      res.status(500).json({ error: 'Failed to fetch store settings.' });
    }
  });

  router.put('/api/pharmacy/settings', requirePharmacy, async (req, res) => {
    try {
      const { rows } = await pool.query(
        "UPDATE pharmacies SET settings = COALESCE(settings, '{}'::jsonb) || $1::jsonb WHERE id = $2 RETURNING settings",
        [JSON.stringify(cleanPharmacySettings(req.body)), req.pharmacy.id]
      );
      res.status(200).json({ settings: readPharmacySettings(rows[0]?.settings), saved: true });
    } catch (err) {
      console.error('Error saving pharmacy settings:', err.message);
      res.status(500).json({ error: 'Failed to save store settings.' });
    }
  });

  // Pharmacy Change Password
  router.put('/api/pharmacy/change-password', requirePharmacy, async (req, res) => {
    try {
      const { currentPassword, newPassword } = req.body;
      const pharmacyId = req.pharmacy.id;
      if (!currentPassword || !newPassword) {
        return res.status(400).json({ error: 'All password fields are required.' });
      }
      const result = await pool.query("SELECT * FROM pharmacies WHERE id = $1", [Number.parseInt(pharmacyId)]);
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Pharmacy not found.' });
      }
      const pharmacy = result.rows[0];
      const isMatch = await bcrypt.compare(currentPassword, pharmacy.password);
      if (!isMatch) {
        return res.status(400).json({ error: 'Incorrect current password.' });
      }
      const hashedPassword = await bcrypt.hash(newPassword, 10);
      await pool.query("UPDATE pharmacies SET password = $1 WHERE id = $2", [hashedPassword, Number.parseInt(pharmacyId)]);
      res.status(200).json({ message: 'Password updated successfully.' });
    } catch (err) {
      console.error('Pharmacy change password error:', err.message);
      res.status(500).json({ error: 'Failed to update password.' });
    }
  });

  // Admin: List Orders with Payment Proofs Pending Verification
  router.get('/api/admin/orders/pending-proofs', listHandler(pool, `
        SELECT o.*, p.name as pharmacy_name
        FROM orders o
        LEFT JOIN pharmacies p ON o.pharmacy_id = p.id
        WHERE o.payment_proof_url IS NOT NULL
        ORDER BY o.created_at DESC
      `, 'Failed to fetch order payment proofs.'));

  // Marks an order as paid or rejected. With `ownOrdersOnly`, only the calling pharmacy's orders can be changed.
  const reviewOrderPayment = (approve, ownOrdersOnly, message) => async (req, res) => {
    try {
      const order = await withTransaction(pool, (client) =>
        reviewPayment(client, req.params.id, ownOrdersOnly ? req.pharmacy.id : null, approve));
      res.status(200).json({ success: true, message, order });
    } catch (err) {
      sendOrderError(res, err, `${approve ? 'verify' : 'reject'} order payment`);
    }
  };

  // Pharmacy: Verify / Reject Customer Order Payment
  router.put('/api/pharmacy/orders/:id/verify-payment', requirePharmacy,
    reviewOrderPayment(true, true, 'Customer payment successfully verified by pharmacy and marked as Paid!'));
  router.put('/api/pharmacy/orders/:id/reject-payment', requirePharmacy,
    reviewOrderPayment(false, true, 'Order payment rejected by pharmacy and order marked as Cancelled.'));

  // Admin: Verify / Reject Order Payment (legacy alias)
  router.put('/api/admin/orders/:id/verify-payment',
    reviewOrderPayment(true, false, 'Order payment successfully verified and marked as Paid!'));
  router.put('/api/admin/orders/:id/reject-payment',
    reviewOrderPayment(false, false, 'Order payment rejected and order marked as Cancelled.'));

  // 1. GET Pharmacy Online Payment Credentials (for Mobile Cart Checkout)
  router.get('/api/pharmacy/:id/payment-info', async (req, res) => {
    try {
      const { id } = req.params;
      const result = await pool.query(
        `SELECT id, name, name_urdu, phone, whatsapp, 
                payment_wallet_type, payment_account_title, payment_account_number,
                commission_rate, commission_due, is_locked, lock_reason, status, settings
         FROM pharmacies WHERE id = $1`,
        [Number.parseInt(id)]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Pharmacy not found.' });
      }

      const p = result.rows[0];
      const due = Number.parseFloat(p.commission_due) || 0.00;
      const locked = p.is_locked || due >= COMMISSION_LIMIT;
      const settings = readPharmacySettings(p.settings);

      res.status(200).json({
        pharmacyId: p.id,
        pharmacyName: p.name,
        pharmacyNameUrdu: p.name_urdu,
        phone: p.phone,
        walletType: p.payment_wallet_type || 'JazzCash',
        accountTitle: p.payment_account_title || p.name,
        accountNumber: p.payment_account_number || p.phone,
        commissionRate: Number.parseFloat(p.commission_rate) || 10.00,
        commissionDue: due,
        isLocked: locked,
        lockReason: p.lock_reason,
        canAcceptOrders: !locked && p.status === 'approved' && settings.storeOpen,
        deliveryCharges: DELIVERY_CHARGES,
        minOrderValue: settings.minOrderValue,
        deliveryNote: settings.deliveryNote,
        prescriptionRequired: settings.enforcePrescription
      });
    } catch (err) {
      console.error('Error fetching pharmacy payment info:', err.message);
      res.status(500).json({ error: 'Failed to fetch pharmacy payment info.' });
    }
  });

  // 2. UPDATE Pharmacy Payment Credentials
  router.put('/api/pharmacy/:id/payment-info', requireOwnPharmacy('id'), async (req, res) => {
    try {
      const { id } = req.params;
      const { walletType, accountTitle, accountNumber } = req.body;

      if (!accountNumber || !accountTitle) {
        return res.status(400).json({ error: 'Account title and account number are required.' });
      }

      const result = await pool.query(
        `UPDATE pharmacies 
         SET payment_wallet_type = $1, payment_account_title = $2, payment_account_number = $3
         WHERE id = $4
         RETURNING id, name, payment_wallet_type, payment_account_title, payment_account_number`,
        [walletType || 'JazzCash', accountTitle.trim(), accountNumber.trim(), Number.parseInt(id)]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Pharmacy not found.' });
      }

      res.status(200).json({
        success: true,
        message: 'Payment credentials updated successfully.',
        paymentInfo: result.rows[0]
      });
    } catch (err) {
      console.error('Error updating pharmacy payment info:', err.message);
      res.status(500).json({ error: 'Failed to update payment credentials.' });
    }
  });

  // 3. GET Pharmacy Commission Status & Ledger (for Pharmacy Portal)
  router.get('/api/pharmacy/:id/commission-status', requireOwnPharmacy('id'), async (req, res) => {
    try {
      const { id } = req.params;
      const pId = Number.parseInt(id);

      const pharmRes = await pool.query(
        `SELECT id, name, commission_rate, commission_due, commission_paid, is_locked, lock_reason, status
         FROM pharmacies WHERE id = $1`,
        [pId]
      );

      if (pharmRes.rows.length === 0) {
        return res.status(404).json({ error: 'Pharmacy not found.' });
      }

      const pharm = pharmRes.rows[0];
      const commissionDue = Number.parseFloat(pharm.commission_due) || 0.00;
      const commissionPaid = Number.parseFloat(pharm.commission_paid) || 0.00;
      const threshold = 2000.00;
      const minSettlement = 1000.00;
      const isLocked = pharm.is_locked || commissionDue >= threshold;

      // Fetch sales summary
      const salesRes = await pool.query(
        `SELECT COALESCE(SUM(total_price), 0)::float as total_sales,
                COALESCE(SUM(admin_commission), 0)::float as total_admin_commission,
                COALESCE(SUM(pharmacy_earnings), 0)::float as total_pharmacy_earnings,
                COUNT(*)::int as total_orders
         FROM orders WHERE pharmacy_id = $1`,
        [pId]
      );

      // Fetch settlement history
      const settlementsRes = await pool.query(
        `SELECT * FROM pharmacy_commission_settlements 
         WHERE pharmacy_id = $1 
         ORDER BY created_at DESC LIMIT 20`,
        [pId]
      );

      // Fetch recent orders with commission breakdown
      const recentOrdersRes = await pool.query(
        `SELECT id, total_price, admin_commission, pharmacy_earnings, payment_method, payment_status, status, created_at
         FROM orders 
         WHERE pharmacy_id = $1 
         ORDER BY created_at DESC LIMIT 10`,
        [pId]
      );

      res.status(200).json({
        pharmacyId: pharm.id,
        pharmacyName: pharm.name,
        commissionRate: Number.parseFloat(pharm.commission_rate) || 10.00,
        commissionDue,
        commissionPaid,
        thresholdLimit: threshold,
        minSettlementAmount: minSettlement,
        remainingCredit: Math.max(0, threshold - commissionDue),
        isLocked,
        lockReason: pharm.lock_reason,
        salesSummary: salesRes.rows[0],
        recentOrders: recentOrdersRes.rows,
        settlements: settlementsRes.rows,
        adminJazzCashNumber: '03054758667',
        adminAccountTitle: 'Maveshi Sehat Official'
      });
    } catch (err) {
      console.error('Error fetching commission status:', err.message);
      res.status(500).json({ error: 'Failed to fetch commission status.' });
    }
  });

  // 4. Pharmacy Submits Commission Settlement Proof (to Admin JazzCash)
  router.post('/api/pharmacy/settlements/submit', requirePharmacy, async (req, res) => {
    try {
      const pharmacyId = req.pharmacy.id;
      const {
        amount,
        senderPhone,
        transactionId,
        paymentMethod = 'JazzCash',
        proofBase64
      } = req.body;

      if (!amount || !senderPhone || !transactionId || !proofBase64) {
        return res.status(400).json({
          error: 'Amount, sender phone, transaction ID, and payment proof screenshot are required.'
        });
      }

      const settleAmount = Number.parseFloat(amount);
      if (Number.isNaN(Number(settleAmount)) || settleAmount < 1000.00) {
        return res.status(400).json({
          error: 'The minimum commission settlement transfer amount to Admin is Rs. 1,000.'
        });
      }

      const pId = Number.parseInt(pharmacyId);
      const pharmRes = await pool.query("SELECT id, name FROM pharmacies WHERE id = $1", [pId]);
      if (pharmRes.rows.length === 0) {
        return res.status(404).json({ error: 'Pharmacy not found.' });
      }

      const pharmName = pharmRes.rows[0].name;

      const { url: proofUrl } = await saveBase64Image(pool, req, proofBase64, `settlement-proof-${pId}`);

      // Insert settlement record
      const result = await pool.query(
        `INSERT INTO pharmacy_commission_settlements 
         (pharmacy_id, pharmacy_name, amount, payment_method, account_number, sender_phone, transaction_id, proof_image_url, status)
         VALUES ($1, $2, $3, $4, '03054758667', $5, $6, $7, 'pending')
         RETURNING *`,
        [pId, pharmName, Number.parseFloat(amount), paymentMethod, senderPhone.trim(), transactionId.trim(), proofUrl]
      );

      // Insert Admin notification
      await notifyAdmin(
        pool,
        'pharmacy_commission_settlement',
        `New 10% Commission Settlement Proof of Rs. ${amount} from Pharmacy '${pharmName}' (TID: ${transactionId})`,
        `فارمیسی '${pharmName}' نے کمیشن ادائیگی کی مد میں ${amount} روپے کی رسید جمع کرائی ہے — جانچ درکار ہے`
      );

      res.status(201).json({
        success: true,
        message: 'Commission payment proof submitted successfully. Admin will verify and unlock your store shortly.',
        settlement: result.rows[0]
      });
    } catch (err) {
      console.error('Error submitting commission settlement:', err.message);
      res.status(500).json({ error: 'Failed to submit settlement proof.' });
    }
  });

  // 5. Admin: List All Pharmacy Settlements
  router.get('/api/admin/pharmacy-settlements', listHandler(pool, `
        SELECT s.*, p.commission_due as current_pharmacy_due, p.is_locked as pharmacy_locked, p.phone as pharmacy_phone
        FROM pharmacy_commission_settlements s
        LEFT JOIN pharmacies p ON s.pharmacy_id = p.id
        ORDER BY s.created_at DESC
      `, 'Failed to fetch settlements.'));

  // 6. Admin: Approve Pharmacy Settlement & Unlock Store
  router.put('/api/admin/pharmacy-settlements/:id/approve', async (req, res) => {
    try {
      const { id } = req.params;
      const settleRes = await pool.query(
        "SELECT * FROM pharmacy_commission_settlements WHERE id = $1",
        [Number.parseInt(id)]
      );

      if (settleRes.rows.length === 0) {
        return res.status(404).json({ error: 'Settlement record not found.' });
      }

      const settlement = settleRes.rows[0];
      if (settlement.status === 'approved') {
        return res.status(400).json({ error: 'Settlement has already been approved.' });
      }

      const pId = settlement.pharmacy_id;
      const settleAmount = Number.parseFloat(settlement.amount);

      // Update settlement status
      await pool.query(
        "UPDATE pharmacy_commission_settlements SET status = 'approved', reviewed_at = CURRENT_TIMESTAMP WHERE id = $1",
        [Number.parseInt(id)]
      );

      // Deduct from pharmacy commission_due and add to commission_paid
      const updatePharmRes = await pool.query(
        `UPDATE pharmacies 
         SET commission_due = LEAST(commission_due, GREATEST(0.00, commission_due - $1)),
             commission_paid = commission_paid + $1,
             is_locked = CASE WHEN (commission_due - $1) < 2000.00 THEN FALSE ELSE is_locked END,
             lock_reason = CASE WHEN (commission_due - $1) < 2000.00 THEN NULL ELSE lock_reason END
         WHERE id = $2
         RETURNING id, name, commission_due, commission_paid, is_locked`,
        [settleAmount, pId]
      );

      res.status(200).json({
        success: true,
        message: `Settlement of Rs. ${settleAmount} approved! Pharmacy balance updated and store status refreshed.`,
        pharmacy: updatePharmRes.rows[0]
      });
    } catch (err) {
      console.error('Error approving pharmacy settlement:', err.message);
      res.status(500).json({ error: 'Failed to approve settlement.' });
    }
  });

  // 7. Admin: Reject Pharmacy Settlement
  router.put('/api/admin/pharmacy-settlements/:id/reject', async (req, res) => {
    try {
      const { id } = req.params;
      const { reason } = req.body;

      const result = await pool.query(
        "UPDATE pharmacy_commission_settlements SET status = 'rejected', admin_notes = $1, reviewed_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *",
        [reason || 'Payment could not be verified in JazzCash account', Number.parseInt(id)]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Settlement record not found.' });
      }

      res.status(200).json({
        success: true,
        message: 'Settlement rejected.',
        settlement: result.rows[0]
      });
    } catch (err) {
      console.error('Error rejecting pharmacy settlement:', err.message);
      res.status(500).json({ error: 'Failed to reject settlement.' });
    }
  });

  // 8. Admin: List All Pharmacies with Commissions & Overdue Status
  router.get('/api/admin/pharmacies-commissions', listHandler(pool, `
        SELECT p.id, p.name, p.owner_name, p.phone, p.status,
               p.payment_wallet_type, p.payment_account_title, p.payment_account_number,
               p.commission_rate, p.commission_due, p.commission_paid, p.is_locked, p.lock_reason,
               COALESCE(SUM(o.total_price), 0)::float as total_gross_sales,
               COALESCE(SUM(o.admin_commission), 0)::float as total_admin_commission_earned,
               COUNT(o.id)::int as total_orders
        FROM pharmacies p
        LEFT JOIN orders o ON p.id = o.pharmacy_id
        GROUP BY p.id
        ORDER BY p.commission_due DESC, p.id ASC
      `, 'Failed to fetch pharmacies commission overview.'));

  // 9. Admin: Manually Lock / Unlock Pharmacy
  router.put('/api/admin/pharmacies/:id/toggle-lock', async (req, res) => {
    try {
      const { id } = req.params;
      const { isLocked, reason } = req.body;

      const result = await pool.query(
        "UPDATE pharmacies SET is_locked = $1, lock_reason = $2 WHERE id = $3 RETURNING id, name, is_locked, lock_reason, commission_due",
        [Boolean(isLocked), isLocked ? (reason || 'Manually locked by administrator') : null, Number.parseInt(id)]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Pharmacy not found.' });
      }

      res.status(200).json({
        success: true,
        message: `Pharmacy store ${isLocked ? 'locked' : 'unlocked'} successfully.`,
        pharmacy: result.rows[0]
      });
    } catch (err) {
      console.error('Error toggling pharmacy lock:', err.message);
      res.status(500).json({ error: 'Failed to toggle pharmacy lock status.' });
    }
  });

  return router;
};
