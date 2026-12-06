const admin = require('firebase-admin');

function getFirebaseAdmin() {
  const serviceAccountValue = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!serviceAccountValue) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT is not configured.');
  }

  const allowedEmails = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map(email => email.trim().toLowerCase())
    .filter(Boolean);

  if (!admin.apps.length) {
    let serviceAccount;
    try {
      serviceAccount = JSON.parse(serviceAccountValue);
    } catch (error) {
      throw new Error('FIREBASE_SERVICE_ACCOUNT must contain valid JSON.');
    }

    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });
  }

  return { firebaseAdmin: admin, allowedEmails };
}

async function requireAdmin(req, res) {
  const { firebaseAdmin, allowedEmails } = getFirebaseAdmin();
  if (!allowedEmails.length) {
    res.status(500).json({ error: 'ADMIN_EMAILS is not configured.' });
    return false;
  }

  const authorization = req.headers?.authorization || '';
  const [scheme, token] = authorization.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) {
    res.status(401).json({ error: 'Authentication required.' });
    return false;
  }

  let decodedToken;
  try {
    decodedToken = await firebaseAdmin.auth().verifyIdToken(token);
  } catch (error) {
    res.status(401).json({ error: 'Your session is invalid or expired. Please sign in again.' });
    return false;
  }

  if (decodedToken.email_verified !== true) {
    res.status(403).json({ error: 'Verify your email address before accessing the admin dashboard.' });
    return false;
  }

  if (!allowedEmails.includes(String(decodedToken.email || '').toLowerCase())) {
    res.status(403).json({ error: 'This account is not authorized to access the admin dashboard.' });
    return false;
  }

  return true;
}

module.exports = { getFirebaseAdmin, requireAdmin };
