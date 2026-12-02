// api/mpesa-stk.js
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { phone, amount, orderId, email } = req.body || {};
  const normalizedPhone = String(phone || '').replace(/\s/g, '');
  const numericAmount = Number(amount);
  const customerEmail = String(email || '').trim();
  if (!/^(\+254|0)\d{9}$/.test(normalizedPhone) ||
      !Number.isInteger(numericAmount) || numericAmount <= 0 ||
      typeof orderId !== 'string' || !orderId.trim() || orderId.length > 128 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
    return res.status(400).json({ error: 'A valid Kenyan phone, email, whole-number amount, and order ID are required.' });
  }

  const apiKey = process.env.INTASEND_SECRET_KEY || process.env.MPESA_SECRET_KEY || process.env.MPESA_CONSUMER_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: 'M-Pesa / IntaSend secret key not configured. Add INTASEND_SECRET_KEY or MPESA_SECRET_KEY to your Vercel environment.'
    });
  }

  try {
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
        comment: `ElectroHub order ${orderId}`,
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      console.error('M-Pesa provider request failed:', response.status, data);
      return res.status(502).json({ error: 'The M-Pesa payment prompt could not be started.' });
    }
    return res.status(200).json(data);
  } catch (error) {
    console.error('M-Pesa request failed:', error);
    return res.status(502).json({ error: 'The M-Pesa payment prompt could not be started.' });
  }
};
