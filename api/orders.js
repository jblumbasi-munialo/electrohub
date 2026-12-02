const { getFirebaseAdmin, requireAdmin } = require('../lib/admin-auth');

module.exports = async function handler(req, res) {
  if (req.method !== 'PUT') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    if (!await requireAdmin(req, res)) return;

    const { orderId, type, status } = req.body || {};
    if (!orderId || !status) {
      return res.status(400).json({ error: 'Missing orderId or status' });
    }

    const db = getFirebaseAdmin().firebaseAdmin.firestore();
    if (type === 'guest') {
      await db.collection('guestOrders').doc(orderId).update({ status });
    } else {
      const [userId] = orderId.split('-');
      await db.collection('users').doc(userId).collection('orders').doc(orderId).update({ status });
    }
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Order update error:', error);
    return res.status(500).json({ error: 'Unable to update order status.' });
  }
};
