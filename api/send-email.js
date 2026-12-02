// api/send-email.js
const { Resend } = require('resend');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { to, subject, html } = req.body || {};
  if (typeof to !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim()) ||
      typeof subject !== 'string' || !subject.trim() ||
      typeof html !== 'string' || !html.trim()) {
    return res.status(400).json({ error: 'A valid recipient, subject, and email body are required.' });
  }
  if (!process.env.RESEND_API_KEY) {
    return res.status(500).json({ error: 'Email service is not configured.' });
  }

  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const data = await resend.emails.send({
      from: 'ElectroHub <orders@electrohub.co.ke>',  // change once domain verified
      to: [to.trim()],
      subject: subject.trim().slice(0, 200),
      html: html.trim().slice(0, 20000),
    });
    return res.status(200).json({ success: true, id: data.id });
  } catch (error) {
    console.error('Email send error:', error);
    return res.status(502).json({ error: 'The confirmation email could not be sent.' });
  }
};
