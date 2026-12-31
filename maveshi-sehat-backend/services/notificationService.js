const { sendPush } = require('./pushService');
const { IS_VET, IS_FARMER } = require('../utils/accountSides');

/**
 * Send an in-app and push notification to a specific user
 */
async function sendNotification({ pool, io, userId, type, title_en, title_ur, message_en, message_ur, data = {} }) {
  if (!userId) return null;

  try {
    // 1. Check user notification preferences
    const prefRes = await pool.query(
      'SELECT * FROM user_notification_preferences WHERE user_id = $1',
      [userId]
    );

    let allowPush = true;
    if (prefRes.rows.length > 0) {
      const prefs = prefRes.rows[0];
      // Critical heat_alert emergencies always bypass non-critical mutes
      if (type !== 'heat_alert') {
        if (prefs.enabled === false) {
          allowPush = false;
        }
        if (type === 'chat' && prefs.messages === false) {
          allowPush = false;
        }
        if (type === 'consultation' && prefs.consultations === false) {
          allowPush = false;
        }
        if (type === 'prescription' && prefs.prescriptions === false) {
          allowPush = false;
        }
        if (type === 'announcement' && prefs.announcements === false) {
          allowPush = false;
        }
      }
    }

    // 2. Insert notification into PostgreSQL
    const sanitizedData = typeof data === 'object' && data !== null ? data : {};
    const insertRes = await pool.query(
      `INSERT INTO user_notifications (user_id, type, title_en, title_ur, message_en, message_ur, data, is_read)
       VALUES ($1, $2, $3, $4, $5, $6, $7, false)
       RETURNING *`,
      [
        userId,
        type || 'system',
        title_en || 'Maveshi Sehat Notification',
        title_ur || title_en || 'مویشی صحت نوٹیفکیشن',
        message_en || '',
        message_ur || message_en || '',
        JSON.stringify(sanitizedData)
      ]
    );

    const notification = insertRes.rows[0];

    // 3. Real-time broadcast via Socket.IO
    if (io) {
      io.to(`user_${userId}`).emit('new_notification', { ...notification, muted: !allowPush });

      // Also push live unread count
      try {
        const countRes = await pool.query(
          'SELECT COUNT(*) FROM user_notifications WHERE user_id = $1 AND is_read = false',
          [userId]
        );
        const unreadCount = Number.parseInt(countRes.rows[0].count, 10) || 0;
        io.to(`user_${userId}`).emit('notification_unread_count', { count: unreadCount });
      } catch (countErr) {
        console.error('Error broadcasting unread count:', countErr.message);
      }
    }

    // 4. Reach the phone when the app is closed or the screen is off
    if (allowPush) await sendPush(pool, userId, notification);
    else console.log(`Push ${notification.id} (${notification.type}): muted by user ${userId}.`);

    return { ...notification, muted: !allowPush };
  } catch (err) {
    console.error('Error sending notification:', err.message);
    return null;
  }
}

/** Changes the text of a notification that was already sent, in the list and on the phones. */
async function replaceNotification({ pool, io, notification, title_en, title_ur, message_en, message_ur }) {
  const { rows } = await pool.query(
    `UPDATE user_notifications SET title_en = $2, title_ur = $3, message_en = $4, message_ur = $5, data = data - 'callId'
     WHERE id = $1 RETURNING *`,
    [notification.id, title_en, title_ur, message_en, message_ur]
  );
  if (!rows[0]) return;
  io.to(`user_${rows[0].user_id}`).emit('new_notification', { ...rows[0], muted: !!notification.muted });
  if (!notification.muted) await sendPush(pool, rows[0].user_id, rows[0]);
}

/**
 * Broadcast notification to a specific group of users
 */
async function broadcastNotification({ pool, io, targetAudience, type, title_en, title_ur, message_en, message_ur, data = {} }) {
  try {
    const audienceStr = String(targetAudience || 'all').toLowerCase();
    const isAll = audienceStr === 'all';
    const includesFarmers = isAll || audienceStr.includes('owner') || audienceStr.includes('farmer');
    const includesVets = isAll || audienceStr.includes('vet');
    const includesPharmacies = isAll || audienceStr.includes('pharmac');

    let totalRecipients = 0;

    // 1. Send notifications to mobile users (Farmers / Vets)
    const audiences = [];
    if (includesFarmers) audiences.push(IS_FARMER('u'));
    if (includesVets) audiences.push(IS_VET('u'));

    if (audiences.length > 0) {
      const usersRes = await pool.query(`SELECT id FROM users u WHERE ${audiences.join(' OR ')}`);
      const users = usersRes.rows;
      totalRecipients += users.length;

      for (const u of users) {
        await sendNotification({
          pool,
          io,
          userId: u.id,
          type: type || 'announcement',
          title_en,
          title_ur,
          message_en,
          message_ur,
          data
        });
      }
    }

    // 2. Broadcast to Pharmacies
    if (includesPharmacies) {
      try {
        const pharmaciesRes = await pool.query("SELECT id, name, email FROM pharmacies WHERE status = 'approved'");
        totalRecipients += pharmaciesRes.rows.length;

        if (io) {
          const payload = {
            type: type || 'announcement',
            title_en,
            title_ur,
            message_en,
            message_ur,
            data,
            created_at: new Date().toISOString()
          };
          io.emit('pharmacy_announcement', payload);
          io.to('pharmacies').emit('announcement', payload);
        }
      } catch (pharmErr) {
        console.error('Error broadcasting to pharmacies:', pharmErr.message);
      }
    }

    return { success: true, count: totalRecipients };
  } catch (err) {
    console.error('Error broadcasting notification:', err.message);
    return { success: false, error: err.message };
  }
}

module.exports = {
  sendNotification,
  replaceNotification,
  broadcastNotification
};
