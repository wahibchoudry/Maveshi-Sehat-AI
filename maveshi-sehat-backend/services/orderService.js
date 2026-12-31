const { randomInt } = require('crypto');
const mailService = require('../config/mail');
const { readPharmacySettings } = require('../utils/pharmacySettings');

const COMMISSION_LIMIT = 2000;
const DELIVERY_CHARGES = 150;
const COMMISSION_LOCK_REASON = 'Commission due exceeded Rs. 2,000 limit. Store and medicine stock blocked.';

const ORDER_STATUSES = ['pending', 'processing', 'dispatched', 'completed', 'delivered', 'cancelled'];
const FINAL_STATUSES = ['completed', 'delivered', 'cancelled'];

/** A refused order action. `details` is added to the JSON answer. */
class OrderError extends Error {
  constructor(status, message, details = {}) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const toMoney = (value) => Math.round((Number(value) || 0) * 100) / 100;

/** Merges repeated medicines and rejects anything that is not a whole, positive quantity. */
const readItems = (items) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw new OrderError(400, 'Missing required parameters or empty items list.');
  }
  const quantities = new Map();
  items.forEach((item, index) => {
    const id = Number(item?.medicineId);
    const quantity = Number(item?.quantity);
    if (!Number.isInteger(id) || id <= 0 || id > 2147483647 || !Number.isInteger(quantity) || quantity <= 0 || quantity > 100000) {
      throw new OrderError(400, `Invalid item details at position ${index + 1}. Quantity must be a whole number above 0.`);
    }
    quantities.set(id, (quantities.get(id) || 0) + quantity);
  });
  return quantities;
};

const checkPharmacyCanSell = (pharmacy) => {
  if (!pharmacy) throw new OrderError(404, 'Selected pharmacy does not exist.');
  if (pharmacy.status !== 'approved') {
    throw new OrderError(403, 'This pharmacy is not accepting orders.');
  }
  const due = toMoney(pharmacy.commission_due);
  if (pharmacy.is_locked || due >= COMMISSION_LIMIT) {
    throw new OrderError(403, 'This pharmacy is temporarily paused by the platform and cannot take orders right now.', { isLocked: true, commissionDue: due });
  }
  if (!readPharmacySettings(pharmacy.settings).storeOpen) {
    throw new OrderError(403, 'This pharmacy has paused online orders. Please try again later.', { storeClosed: true });
  }
};

const insertOrder = async (client, values) => {
  // Order numbers are random, so try again if one is already taken
  for (let attempt = 0; attempt < 5; attempt++) {
    const { rows } = await client.query(
      `INSERT INTO orders (
         id, buyer_name, buyer_name_urdu, pharmacy_id, items_count, total_price,
         payment_method, status, delivery_address, phone, transaction_id, payment_status,
         sender_phone, payment_proof_url, commission_rate, admin_commission, pharmacy_earnings, user_id, prescription_url, created_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, CURRENT_TIMESTAMP)
       ON CONFLICT (id) DO NOTHING RETURNING *`,
      [`ORD-${randomInt(10000000, 100000000)}`, ...values]
    );
    if (rows.length > 0) return rows[0];
  }
  throw new Error('Could not generate a free order number');
};

/**
 * Creates an order inside a transaction. Prices, delivery, commission and payment status are worked out here;
 * the total the customer saw is only compared, so nobody is charged an amount they did not agree to.
 */
const createOrder = async (client, { userId, quantities, pharmacyId, shownTotal, paymentMethod, transactionId, proofUrl, prescriptionUrl, buyer }) => {
  // Always lock the pharmacy before its medicines, as cancelOrder does, so the two cannot deadlock
  const { rows: [pharmacy] } = await client.query('SELECT * FROM pharmacies WHERE id = $1 FOR UPDATE', [pharmacyId]);
  checkPharmacyCanSell(pharmacy);

  const ids = [...quantities.keys()];
  const { rows: medicines } = await client.query('SELECT * FROM medicines WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE', [ids]);

  if (medicines.some((m) => m.pharmacy_id !== pharmacy.id)) {
    throw new OrderError(400, 'Your cart has medicines from more than one pharmacy. Please order from one pharmacy at a time.', { code: 'MIXED_PHARMACIES' });
  }
  if (medicines.length < ids.length || medicines.some((m) => m.status === 'inactive')) {
    throw new OrderError(409, 'Some medicines in your cart are no longer available. Please remove them and try again.', {
      code: 'UNAVAILABLE',
      unavailableIds: ids.filter((id) => !medicines.some((m) => m.id === id && m.status !== 'inactive'))
    });
  }
  const short = medicines.find((m) => m.stock < quantities.get(m.id));
  if (short) {
    throw new OrderError(409, `Only ${Math.max(0, short.stock)} of "${short.name}" left in stock. Please reduce the quantity.`, {
      code: 'OUT_OF_STOCK', medicineId: short.id, stock: Math.max(0, short.stock)
    });
  }

  const subtotal = toMoney(medicines.reduce((sum, m) => sum + Number(m.price) * quantities.get(m.id), 0));
  const total = toMoney(subtotal + DELIVERY_CHARGES);
  const { minOrderValue } = readPharmacySettings(pharmacy.settings);
  if (subtotal < minOrderValue) {
    throw new OrderError(400, `This pharmacy's minimum order is Rs. ${minOrderValue}. Your items come to Rs. ${subtotal}.`, { code: 'BELOW_MINIMUM', minOrderValue });
  }
  if (shownTotal !== undefined && shownTotal !== null && !(Math.abs(Number(shownTotal) - total) <= 1)) {
    throw new OrderError(409, `Prices have changed. The correct total is Rs. ${total}. Please check your cart and order again.`, {
      code: 'PRICE_CHANGED', totalPrice: total, prices: medicines.map((m) => ({ medicineId: m.id, price: Number(m.price) }))
    });
  }

  const commissionRate = Number.parseFloat(pharmacy.commission_rate) || 10;
  const adminCommission = toMoney((total * commissionRate) / 100);
  const isOnline = paymentMethod !== 'COD';

  const order = await insertOrder(client, [
    buyer.name, buyer.nameUrdu || null, pharmacy.id,
    [...quantities.values()].reduce((sum, q) => sum + q, 0),
    total, paymentMethod, buyer.address, buyer.phone,
    isOnline ? transactionId || null : null,
    isOnline ? 'pending_verification' : 'unpaid',
    buyer.senderPhone || buyer.phone, proofUrl || null,
    commissionRate, adminCommission, toMoney(total - adminCommission), userId, prescriptionUrl || null
  ]);

  const soldItems = [];
  for (const medicine of medicines) {
    const quantity = quantities.get(medicine.id);
    await client.query(
      'INSERT INTO order_items (order_id, medicine_id, quantity, price) VALUES ($1, $2, $3, $4)',
      [order.id, medicine.id, quantity, medicine.price]
    );
    const { rows: [updated] } = await client.query(
      `UPDATE medicines SET
         stock = stock - $1,
         status = CASE WHEN stock - $1 = 0 THEN 'out_of_stock' WHEN stock - $1 < min_stock THEN 'low_stock' ELSE status END
       WHERE id = $2 RETURNING name, stock, min_stock`,
      [quantity, medicine.id]
    );
    soldItems.push({ ...updated, quantity });
  }

  const { rows: [{ commission_due: commissionDue }] } = await client.query(
    `UPDATE pharmacies SET
       commission_due = commission_due + $1,
       is_locked = is_locked OR commission_due + $1 >= $2,
       lock_reason = CASE WHEN commission_due + $1 >= $2 THEN $3 ELSE lock_reason END
     WHERE id = $4 RETURNING commission_due`,
    [adminCommission, COMMISSION_LIMIT, COMMISSION_LOCK_REASON, pharmacy.id]
  );

  return { order, pharmacy, soldItems, commissionDue: Number(commissionDue) };
};

/** Locks and returns the order. With `pharmacyId`, only that pharmacy's orders are found. */
const lockOrder = async (client, orderId, pharmacyId) => {
  const { rows: [order] } = await client.query(
    'SELECT * FROM orders WHERE id = $1 AND ($2::int IS NULL OR pharmacy_id = $2) FOR UPDATE',
    [orderId, pharmacyId ?? null]
  );
  if (!order) throw new OrderError(404, 'Order not found.');
  return order;
};

const isFinal = (order) => FINAL_STATUSES.includes((order.status || '').toLowerCase());

/** Cancels a locked, unfinished order: puts the stock back and takes its commission off the pharmacy's bill. */
const cancelOrder = async (client, order, paymentStatus = order.payment_status) => {
  // A negative balance is credit: the commission on this order had already been settled
  await client.query(
    `UPDATE pharmacies SET
       commission_due = commission_due - $1,
       is_locked = CASE WHEN lock_reason = $2 AND commission_due - $1 < $3 THEN FALSE ELSE is_locked END,
       lock_reason = CASE WHEN lock_reason = $2 AND commission_due - $1 < $3 THEN NULL ELSE lock_reason END
     WHERE id = $4`,
    [toMoney(order.admin_commission), COMMISSION_LOCK_REASON, COMMISSION_LIMIT, order.pharmacy_id]
  );

  const { rows: items } = await client.query(
    'SELECT medicine_id, SUM(quantity)::int AS quantity FROM order_items WHERE order_id = $1 GROUP BY medicine_id ORDER BY medicine_id',
    [order.id]
  );
  for (const { medicine_id: medicineId, quantity } of items) {
    await client.query(
      `UPDATE medicines SET
         stock = stock + $1,
         status = CASE
           WHEN status NOT IN ('out_of_stock', 'low_stock') THEN status
           WHEN stock + $1 < min_stock THEN 'low_stock'
           ELSE 'active'
         END
       WHERE id = $2`,
      [quantity, medicineId]
    );
  }

  const { rows: [cancelled] } = await client.query(
    "UPDATE orders SET status = 'cancelled', payment_status = $1 WHERE id = $2 RETURNING *",
    [paymentStatus, order.id]
  );
  return cancelled;
};

const changeOrderStatus = async (client, orderId, pharmacyId, newStatus) => {
  const status = String(newStatus || '').toLowerCase();
  if (!ORDER_STATUSES.includes(status)) throw new OrderError(400, 'Invalid order status.');

  const order = await lockOrder(client, orderId, pharmacyId);
  if (order.status === status) return order;
  if (isFinal(order)) throw new OrderError(409, `This order is already ${order.status} and cannot be changed.`);
  if (status === 'cancelled') return cancelOrder(client, order);

  if (['dispatched', 'completed', 'delivered'].includes(status) && !order.prescription_url) {
    const { rows } = await client.query(
      `SELECT p.settings, EXISTS (
         SELECT 1 FROM order_items oi JOIN medicines m ON m.id = oi.medicine_id
         WHERE oi.order_id = $1 AND m.prescription_required
       ) AS needs_prescription
       FROM pharmacies p WHERE p.id = $2`,
      [order.id, order.pharmacy_id]
    );
    if (rows[0]?.needs_prescription && readPharmacySettings(rows[0].settings).enforcePrescription) {
      throw new OrderError(409, 'This order has prescription-only medicine but no prescription was uploaded. Your store settings do not allow dispatching it.');
    }
  }

  const { rows } = await client.query('UPDATE orders SET status = $1 WHERE id = $2 RETURNING *', [status, order.id]);
  return rows[0];
};

/** Marks the customer's payment as received, or rejects it and cancels the order. */
const reviewPayment = async (client, orderId, pharmacyId, approve) => {
  const order = await lockOrder(client, orderId, pharmacyId);
  if (order.status === 'cancelled' || (!approve && isFinal(order))) {
    throw new OrderError(409, `This order is already ${order.status} and cannot be changed.`);
  }
  if (!approve) return cancelOrder(client, order, 'rejected');
  const { rows } = await client.query("UPDATE orders SET payment_status = 'paid' WHERE id = $1 RETURNING *", [order.id]);
  return rows[0];
};

/** Emails the pharmacy about a new order and the stock it used up, as chosen in its settings. Never throws. */
const emailPharmacyAboutOrder = async ({ order, pharmacy, soldItems }) => {
  const settings = readPharmacySettings(pharmacy.settings);
  if (!settings.notifEmail || !pharmacy.email) return;

  const lines = [];
  if (settings.notifNewOrder) {
    lines.push(`New order ${order.id} from ${order.buyer_name}: Rs. ${order.total_price} (${order.payment_method}).`);
    soldItems.forEach((item) => lines.push(`- ${item.quantity} x ${item.name}`));
  }
  soldItems.forEach((item) => {
    if (item.stock === 0) {
      if (settings.notifOutOfStock) lines.push(`Out of stock: ${item.name}.`);
    } else if (item.stock < item.min_stock && settings.notifLowStock) {
      lines.push(`Low stock: ${item.name} has ${item.stock} left.`);
    }
  });
  if (lines.length === 0) return;

  try {
    await mailService.sendMail({
      to: pharmacy.email,
      subject: settings.notifNewOrder ? `New order ${order.id} - Maveshi Sehat AI` : 'Stock alert - Maveshi Sehat AI',
      html: lines.map((line) => `<p>${mailService.escapeHtml(line)}</p>`).join(''),
      text: lines.join('\n')
    });
  } catch (err) {
    console.error(`Order email error for pharmacy ${pharmacy.id}:`, err.message);
  }
};

module.exports = {
  COMMISSION_LIMIT, DELIVERY_CHARGES, OrderError,
  readItems, createOrder, changeOrderStatus, reviewPayment, emailPharmacyAboutOrder
};
