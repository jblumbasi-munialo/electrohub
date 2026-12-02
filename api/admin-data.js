const { getFirebaseAdmin, requireAdmin } = require('../lib/admin-auth');

module.exports = async function handler(req, res) {
  if (!['GET', 'PUT', 'DELETE'].includes(req.method)) {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  try {
    if (!await requireAdmin(req, res)) return;

    const db = getFirebaseAdmin().firebaseAdmin.firestore();
    const body = req.body || {};
    const resource = req.method === 'GET' ? req.query?.resource : body.resource;

    if (req.method === 'GET') {
      if (resource === 'access') {
        return res.status(200).json({ authorized: true });
      }

      if (resource === 'orders') {
        const snapshot = await db.collection('orders').orderBy('timestamp', 'desc').limit(100).get();
        return res.status(200).json(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      }

      if (resource === 'reviews') {
        const snapshot = await db.collection('reviews')
          .where('status', '==', 'pending')
          .orderBy('timestamp', 'desc')
          .get();
        return res.status(200).json(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      }

      return res.status(400).json({ error: 'Unknown admin data resource.' });
    }

    if (req.method === 'PUT' && resource === 'order-status') {
      const { id, status } = body;
      if (typeof id !== 'string' || !id || !['pending', 'confirmed', 'shipped', 'delivered'].includes(status)) {
        return res.status(400).json({ error: 'A valid order ID and status are required.' });
      }
      await db.collection('orders').doc(id).update({
        status,
        fulfillmentUpdatedAt: getFirebaseAdmin().firebaseAdmin.firestore.FieldValue.serverTimestamp()
      });
      return res.status(200).json({ success: true });
    }

    if (req.method === 'PUT' && resource === 'payment-status') {
      const { id, status } = body;
      if (typeof id !== 'string' || !id || !['pending', 'paid', 'failed', 'refunded'].includes(status)) {
        return res.status(400).json({ error: 'A valid order ID and payment status are required.' });
      }
      await db.collection('orders').doc(id).update({
        paymentStatus: status,
        paymentUpdatedAt: getFirebaseAdmin().firebaseAdmin.firestore.FieldValue.serverTimestamp()
      });
      return res.status(200).json({ success: true });
    }

    if (req.method === 'PUT' && resource === 'review-status') {
      const { id, status } = body;
      if (typeof id !== 'string' || !id || status !== 'approved') {
        return res.status(400).json({ error: 'A review ID and approved status are required.' });
      }

      const reviewRef = db.collection('reviews').doc(id);
      const reviewSnapshot = await reviewRef.get();
      if (!reviewSnapshot.exists) return res.status(404).json({ error: 'Review not found.' });
      const review = reviewSnapshot.data();
      await reviewRef.update({ status: 'approved' });

      if (review.productId !== undefined && review.productId !== null) {
        const reviewsSnapshot = await db.collection('reviews')
          .where('productId', '==', review.productId)
          .where('status', '==', 'approved')
          .get();
        const rating = reviewsSnapshot.empty
          ? 0
          : Number((reviewsSnapshot.docs.reduce((total, doc) => total + (Number(doc.data().rating) || 0), 0) / reviewsSnapshot.size).toFixed(1));
        await db.collection('products').doc(String(review.productId)).update({ rating });
      }

      return res.status(200).json({ success: true });
    }

    if (req.method === 'DELETE' && resource === 'review') {
      const { id } = body;
      if (typeof id !== 'string' || !id) {
        return res.status(400).json({ error: 'A review ID is required.' });
      }
      await db.collection('reviews').doc(id).delete();
      return res.status(200).json({ success: true });
    }

    return res.status(400).json({ error: 'Unsupported admin data operation.' });
  } catch (error) {
    console.error('Admin data API error:', error);
    return res.status(500).json({ error: 'Unable to complete the admin request.' });
  }
};
