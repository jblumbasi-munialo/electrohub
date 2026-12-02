// api/config.js
module.exports = async function handler(req, res) {
  const config = process.env.FIREBASE_CONFIG;
  if (!config) {
    return res.status(500).json({ error: 'Missing Firebase configuration' });
  }
  try {
    const parsed = JSON.parse(config);
    return res.status(200).json(parsed);
  } catch (e) {
    return res.status(500).json({ error: 'Invalid JSON in FIREBASE_CONFIG' });
  }
};
