const { Pool } = require('pg');
const { getFirebaseAdmin } = require('../lib/admin-auth');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && process.env.DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false }
});

async function verifyAuth(req, res) {
  const authorization = req.headers?.authorization || '';
  const [scheme, token] = authorization.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  try {
    const { firebaseAdmin } = getFirebaseAdmin();
    return await firebaseAdmin.auth().verifyIdToken(token);
  } catch (error) {
    res.status(401).json({ error: 'Your session is invalid or expired.' });
    return null;
  }
}

module.exports = async function handler(req, res) {
  if (!process.env.DATABASE_URL) {
    return res.status(500).json({ error: 'DATABASE_URL is not configured.' });
  }
  if (!['GET', 'POST', 'PUT', 'PATCH'].includes(req.method)) {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL,
        display_name TEXT,
        phone TEXT,
        avatar_url TEXT,
        role TEXT NOT NULL DEFAULT 'buyer',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS seller_profiles (
        profile_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
        business_name TEXT,
        location TEXT,
        bio TEXT,
        mpesa_phone TEXT,
        mpesa_till TEXT,
        verified BOOLEAN DEFAULT FALSE,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

        const decoded = await verifyAuth(req, res);
    if (!decoded) return;

    const profileCheck = await pool.query('SELECT role FROM profiles WHERE id = $1', [decoded.uid]);
    if (!profileCheck.rows.length || profileCheck.rows[0].role !== 'seller') {
      return res.status(403).json({ error: 'Access denied. Seller role required.' });
    }

    if (req.method === 'GET') {
      const result = await pool.query(
        'SELECT * FROM seller_profiles WHERE profile_id = $1',
        [decoded.uid]
      );
      return res.status(200).json(result.rows[0] || {});
    }

    const allowed = ['business_name', 'location', 'bio', 'mpesa_phone', 'mpesa_till'];
    const updates = {};
    for (const key of allowed) {
      if (req.body?.[key] !== undefined) {
        updates[key] = req.body[key] === null ? null : String(req.body[key]).trim();
      }
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid fields provided for update.' });
    }

    if (updates.mpesa_phone && !/^\+254[17]\d{8}$/.test(updates.mpesa_phone.replace(/\s+/g, ''))) {
      return res.status(400).json({ error: 'Invalid M-Pesa phone number.' });
    }

    await pool.query(
      `INSERT INTO profiles (id, email, display_name, role)
       VALUES ($1, $2, $3, 'buyer')
       ON CONFLICT (id) DO NOTHING`,
      [decoded.uid, decoded.email || '', decoded.name || decoded.email?.split('@')[0] || 'User']
    );

    const existing = await pool.query('SELECT * FROM seller_profiles WHERE profile_id = $1', [decoded.uid]);
    if (existing.rows.length === 0) {
      const inserted = await pool.query(
        `INSERT INTO seller_profiles (profile_id, business_name, location, bio, mpesa_phone, mpesa_till)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [decoded.uid, updates.business_name || null, updates.location || null, updates.bio || null, updates.mpesa_phone || null, updates.mpesa_till || null]
      );
      return res.status(200).json(inserted.rows[0]);
    }

    const setClauses = [];
    const values = [];
    let index = 1;
    for (const [key, value] of Object.entries(updates)) {
      setClauses.push(`${key} = $${index}`);
      values.push(value);
      index++;
    }
    setClauses.push('updated_at = NOW()');
    values.push(decoded.uid);
    const result = await pool.query(
      `UPDATE seller_profiles SET ${setClauses.join(', ')} WHERE profile_id = $${index} RETURNING *`,
      values
    );
    return res.status(200).json(result.rows[0]);
  } catch (error) {
    console.error('Seller profile API error:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
};
