// api/profile.js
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
    const decodedToken = await firebaseAdmin.auth().verifyIdToken(token);
    return decodedToken;
  } catch (error) {
    res.status(401).json({ error: 'Your session is invalid or expired. Please sign in again.' });
    return null;
  }
}

module.exports = async function handler(req, res) {
  if (!process.env.DATABASE_URL) {
    return res.status(500).json({ error: 'DATABASE_URL is not configured.' });
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL,
        display_name TEXT,
        phone TEXT,
        avatar_url TEXT,
        role TEXT NOT NULL DEFAULT 'buyer' CHECK (role IN ('buyer','seller','admin')),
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
    const uid = decoded.uid;
    const email = decoded.email || '';

    if (req.method === 'POST') {
      let { display_name, phone } = req.body || {};
      display_name = display_name ? String(display_name).trim() : (decoded.name || (email ? email.split('@')[0] : 'user'));
      phone = phone ? String(phone).trim() : '';

      if (phone && !/^\+254[17]\d{8}$/.test(phone)) {
        return res.status(400).json({ error: 'Invalid Kenyan phone number. Use +254XXXXXXXXX.' });
      }

      await pool.query(
        `INSERT INTO profiles (id, email, display_name, phone, role)
         VALUES ($1, $2, $3, $4, 'buyer')
         ON CONFLICT (id) DO UPDATE SET
           email = EXCLUDED.email,
           display_name = COALESCE(NULLIF(EXCLUDED.display_name, ''), profiles.display_name),
           phone = COALESCE(NULLIF(EXCLUDED.phone, ''), profiles.phone),
           updated_at = NOW()`,
        [uid, email, display_name, phone]
      );

      const result = await pool.query(
        `        SELECT p.*, s.business_name, s.location, s.bio, s.mpesa_phone, s.mpesa_till, s.verified
         FROM profiles p
         LEFT JOIN seller_profiles s ON p.id = s.profile_id
         WHERE p.id = $1`,
        [uid]
      );
      return res.status(200).json(result.rows[0]);
    }

    if (req.method === 'GET') {
      let result = await pool.query(
        `SELECT p.*, s.business_name, s.location, s.bio, s.mpesa_phone, s.mpesa_till, s.verified
         FROM profiles p
         LEFT JOIN seller_profiles s ON p.id = s.profile_id
         WHERE p.id = $1`,
        [uid]
      );

      if (result.rows.length === 0) {
        await pool.query(
          `INSERT INTO profiles (id, email, display_name, role)
           VALUES ($1, $2, $3, 'buyer')
           ON CONFLICT (id) DO NOTHING`,
          [uid, email, decoded.name || (email ? email.split('@')[0] : 'user')]
        );
        result = await pool.query(
          `SELECT p.*, s.business_name, s.location, s.bio, s.mpesa_phone, s.mpesa_till, s.verified
           FROM profiles p
           LEFT JOIN seller_profiles s ON p.id = s.profile_id
           WHERE p.id = $1`,
          [uid]
        );
      }

      return res.status(200).json(result.rows[0]);
    }

    if (req.method === 'PATCH') {
      const ALLOWED = ['display_name', 'phone', 'avatar_url'];
      const updates = {};
      for (const key of ALLOWED) {
        if (req.body[key] !== undefined) {
          updates[key] = req.body[key] === null ? null : String(req.body[key]).trim();
        }
      }

      if (updates.phone !== undefined && updates.phone !== '') {
        if (!/^\+254[17]\d{8}$/.test(updates.phone)) {
          return res.status(400).json({ error: 'Invalid Kenyan phone number format. Use +254XXXXXXXXX.' });
        }
      }

      if (Object.keys(updates).length === 0) {
        return res.status(400).json({ error: 'No valid fields provided for update.' });
      }

      const setClauses = [];
      const values = [];
      let idx = 1;
      for (const [k, v] of Object.entries(updates)) {
        setClauses.push(`${k} = $${idx}`);
        values.push(v);
        idx++;
      }
      setClauses.push('updated_at = NOW()');
      values.push(uid);

      const query = `UPDATE profiles SET ${setClauses.join(', ')} WHERE id = $${idx} RETURNING *`;
      const result = await pool.query(query, values);

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Profile not found.' });
      }

      const profileResult = await pool.query(
        `SELECT p.*, s.business_name, s.location, s.bio, s.mpesa_phone, s.mpesa_till, s.verified
         FROM profiles p
         LEFT JOIN seller_profiles s ON p.id = s.profile_id
         WHERE p.id = $1`,
        [uid]
      );
      return res.status(200).json(profileResult.rows[0]);
    }

    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (error) {
    console.error('Profile API error:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
};
