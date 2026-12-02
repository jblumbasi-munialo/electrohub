const { Pool } = require('pg');
const crypto = require('crypto');
const { generateWithRetry } = require('../lib/gemini-client');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!process.env.DATABASE_URL) {
    return res.status(500).json({ error: 'DATABASE_URL is not configured.' });
  }

  const { productName, category, priceKES, description, sellerToken } = req.body || {};
  if (typeof sellerToken !== 'string' || !sellerToken.trim()) {
    return res.status(401).json({ error: 'Seller access token required.' });
  }
  if (typeof productName !== 'string' || !productName.trim() ||
      typeof category !== 'string' || !category.trim()) {
    return res.status(400).json({ error: 'Product name and category are required.' });
  }
  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({ error: 'GEMINI_API_KEY is not configured.' });
  }

  try {
    const sellerTokenHash = crypto.createHash('sha256').update(sellerToken.trim()).digest('hex');
    const sellerResult = await pool.query(
      'SELECT id FROM sellers WHERE access_token_hash = $1 AND status = $2',
      [sellerTokenHash, 'approved']
    );
    if (!sellerResult.rows.length) {
      return res.status(403).json({ error: 'Seller token is invalid or the account is not approved.' });
    }

    const prompt = `
You are an expert e-commerce copywriter for ElectroHub, an electronics marketplace in Kenya.
Write a concise, professional product description of 1000 characters or fewer.
Target Kenyan consumers and use KES for prices.
Return only the description text.

Product name: ${productName.trim().slice(0, 255)}
Category: ${category.trim().slice(0, 100)}
Price: KES ${String(priceKES || 'Not specified').slice(0, 40)}
Existing description: ${String(description || 'No description provided').slice(0, 1000)}
`.trim();

    const optimizedDescription = await generateWithRetry('gemini-1.5-flash', prompt);
    if (!optimizedDescription?.trim()) {
      return res.status(502).json({ error: 'The AI service returned an empty description.' });
    }
    return res.status(200).json({ optimizedDescription: optimizedDescription.trim().slice(0, 1000) });
  } catch (error) {
    console.error('AI listing optimizer failed:', error);
    return res.status(502).json({ error: 'Failed to optimize description with AI.' });
  }
};
