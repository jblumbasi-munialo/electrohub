// api/orders.js
const { Pool } = require('pg');
const { getFirebaseAdmin, requireAdmin } = require('../lib/admin-auth');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && process.env.DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false }
});

async function verifyAuth(req, res) {
  const authHeader = req.headers?.authorization || '';
  const [scheme, token] = authHeader.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }

  let firebaseAdmin;
  try {
    ({ firebaseAdmin } = getFirebaseAdmin());
  } catch (err) {
    console.error('Firebase Admin initialization failed:', err.message);
    res.status(500).json({ error: 'Authentication service is not configured.' });
    return null;
  }

  try {
    return await firebaseAdmin.auth().verifyIdToken(token);
  } catch (err) {
    console.error('Firebase ID token verification failed:', err.message);
    res.status(401).json({ error: 'Invalid or expired token.' });
    return null;
  }
}

module.exports = async function handler(req, res) {
  if (!process.env.DATABASE_URL) {
    return res.status(500).json({ error: 'DATABASE_URL is not configured.' });
  }
  try {
    const decoded = await verifyAuth(req, res);
    if (!decoded) return;
    const uid = decoded.uid;

    if (req.method === 'GET') {
      const r = await pool.query(
        `SELECT id, items, total_kes, status, payment_status, payment_method,
         created_at, paid_at, shipped_at, delivered_at
         FROM orders
         WHERE buyer_id = $1
         ORDER BY created_at DESC
         LIMIT 100`,
        [uid]
      );
      return res.status(200).json(r.rows);
    }

    if (req.method === 'POST') {
      const body = req.body || {};
      const items = body.items;
      const customer = body.customer;
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'items must be a non-empty array.' });
      }
      if (items.length > 50) {
        return res.status(400).json({ error: 'Too many items (max 50).' });
      }
      if (!customer || typeof customer !== 'object') {
        return res.status(400).json({ error: 'customer information required.' });
      }
      for (const it of items) {
        if (!it || typeof it !== 'object' || !it.id ||
            !Number.isInteger(it.quantity) || it.quantity < 1 || it.quantity > 99) {
          return res.status(400).json({ error: 'Each item needs id and quantity (1-99).' });
        }
      }
      const customerName  = String(customer.name  || decoded.name  || '').trim();
      const customerEmail = String(customer.email || decoded.email || '').trim();
      const customerPhone = String(customer.phone || '').trim();
      if (!customerName) {
        return res.status(400).json({ error: 'customer.name required.' });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
        return res.status(400).json({ error: 'Valid customer.email required.' });
      }
      if (customerPhone && !/^\+254[17]\d{8}$/.test(customerPhone.replace(/\s+/g, ''))) {
        return res.status(400).json({ error: 'customer.phone must be +254XXXXXXXXX or empty.' });
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const lineItems = [];
        let totalKES = 0;
        for (const it of items) {
          const upd = await client.query(
            `UPDATE products
             SET stock = stock - $1
             WHERE id = $2
             AND stock >= $1
             AND (review_status = 'approved' OR review_status IS NULL)
             RETURNING id, name, "priceKES"`,
            [it.quantity, it.id]
          );
          if (upd.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(400).json({
              error: `Out of stock or unavailable: product ${it.id}`
            });
          }
          const p = upd.rows[0];
          const lineTotal = p.priceKES * it.quantity;
          totalKES += lineTotal;
          lineItems.push({
            productId: p.id,
            name: p.name,
            priceKES: p.priceKES,
            quantity: it.quantity,
            lineTotalKES: lineTotal
          });
        }
        if (totalKES <= 0) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'Order total must be greater than zero.' });
        }
        const ins = await client.query(
          `INSERT INTO orders
           (buyer_id, customer_name, customer_email, customer_phone,
            items, total_kes, status, payment_status, payment_method)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'pending', 'unpaid', 'mpesa')
           RETURNING id, total_kes, status, payment_status, created_at`,
          [uid, customerName, customerEmail, customerPhone, JSON.stringify(lineItems), totalKES]
        );
        await client.query('COMMIT');
        return res.status(201).json({
          order: ins.rows[0],
          items: lineItems
        });
      } catch (e) {
        await client.query('ROLLBACK');
        throw e;
      } finally {
        client.release();
      }
    }

    if (req.method === 'PATCH' || req.method === 'PUT') {
      const isAdmin = await requireAdmin(req, res);
      if (!isAdmin) return;
      const body = req.body || {};
      const orderId = body.orderId;
      const status = body.status;
      if (!orderId || !status) {
        return res.status(400).json({ error: 'orderId and status are required.' });
      }
      const allowed = ['pending', 'paid', 'shipped', 'delivered', 'cancelled'];
      if (!allowed.includes(status)) {
        return res.status(400).json({ error: `Invalid status. Use: ${allowed.join(', ')}` });
      }
      const sets = ['status = $1', 'updated_at = NOW()'];
      const values = [status];
      let idx = 2;
      if (status === 'paid')      { sets.push('paid_at = NOW()'); }
      if (status === 'shipped')   { sets.push('shipped_at = NOW()'); }
      if (status === 'delivered') { sets.push('delivered_at = NOW()'); }
      values.push(orderId);
      const r = await pool.query(
        `UPDATE orders SET ${sets.join(', ')} WHERE id = $${idx} RETURNING id, status`,
        values
      );
      if (r.rows.length === 0) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      return res.status(200).json(r.rows[0]);
    }
    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (err) {
    console.error('Orders API error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
};