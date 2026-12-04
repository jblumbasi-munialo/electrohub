// api/mpesa-stk.js
const { Pool } = require('pg');
const { getFirebaseAdmin } = require('../lib/admin-auth');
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
  try {
    const { firebaseAdmin } = getFirebaseAdmin();
    return await firebaseAdmin.auth().verifyIdToken(token);
  } catch (err) {
    res.status(401).json({ error: 'Invalid or expired token.' });
    return null;
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const decoded = await verifyAuth(req, res);
  if (!decoded) return;
  const buyerId = decoded.uid;

  const { phone, orderId } = req.body || {};
  const normalizedPhone = String(phone || '').replace(/\s/g, '');
  const parsedOrderId = parseInt(orderId, 10);

  if (!/^(\+254|0)\d{9}$/.test(normalizedPhone) || !Number.isInteger(parsedOrderId) || parsedOrderId <= 0) {
    return res.status(400).json({ error: 'A valid Kenyan phone and numeric order ID are required.' });
  }

  try {
    const orderResult = await pool.query(
      'SELECT id, total_kes, customer_email FROM orders WHERE id = $1 AND buyer_id = $2',
      [parsedOrderId, buyerId]
    );
    if (orderResult.rows.length === 0) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    const order = orderResult.rows[0];
    const numericAmount = order.total_kes;
    const customerEmail = order.customer_email;

    const apiKey = process.env.INTASEND_SECRET_KEY || process.env.MPESA_SECRET_KEY || process.env.MPESA_CONSUMER_KEY;
    if (!apiKey) {
      return res.status(500).json({
        error: 'M-Pesa / IntaSend secret key not configured.'
      });
    }

    const configuredUrl = String(process.env.INTASEND_API_URL || '').trim();
    const sandboxMode = String(process.env.INTASEND_ENV || 'sandbox').trim().toLowerCase();
    const providerUrl = configuredUrl ||
      (sandboxMode === 'production'
        ? 'https://payment.intasend.com/api/v1/checkout'
        : 'https://sandbox.intasend.com/api/v1/checkout');

    const response = await fetch(providerUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        currency: 'KES',
        amount: numericAmount,
        phone_number: normalizedPhone,
        email: customerEmail,
        payment_method: 'MPESA',
        comment: `ElectroHub order ${parsedOrderId}`,
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      console.error('M-Pesa provider request failed:', response.status, data);
      return res.status(502).json({ error: 'The M-Pesa payment prompt could not be started.' });
    }

    if (data.checkout_request_id || data.id) {
      await pool.query(
        'UPDATE orders SET mpesa_checkout_request_id = $1, mpesa_phone = $2 WHERE id = $3',
        [data.checkout_request_id || data.id, normalizedPhone, parsedOrderId]
      );
    }

    return res.status(200).json(data);
  } catch (error) {
    console.error('M-Pesa request failed:', error);
    return res.status(502).json({ error: 'The M-Pesa payment prompt could not be started.' });
  }
};