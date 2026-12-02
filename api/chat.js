module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { message, products } = req.body || {};
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    return res.status(500).json({ reply: 'Groq API key is not configured on the server.' });
  }

  if (typeof message !== 'string' || !message.trim() || message.length > 2000) {
    return res.status(400).json({ reply: 'Enter a question of 2,000 characters or fewer.' });
  }
  if (!Array.isArray(products) || products.length > 100) {
    return res.status(400).json({ reply: 'A valid product catalog is required.' });
  }

  try {
    const catalog = products.slice(0, 100).map(product => ({
      name: String(product?.name || '').slice(0, 120),
      category: String(product?.category || '').slice(0, 60),
      priceKES: Number(product?.priceKES) || 0
    }));
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'llama-3.1-8b-instant',
        messages: [
          {
            role: 'system',
            content: `You are a helpful assistant for ElectroHub, an electronics shop in Kenya. Answer in 50 words or fewer. Use Kenyan Shillings (KES). Recommend only from this supplied catalog and never invent products or prices. Catalog: ${JSON.stringify(catalog)}`
          },
          { role: 'user', content: message.trim() }
        ],
        max_tokens: 180,
        temperature: 0.3
      })
    });
    if (!response.ok) {
      console.error('Chat Groq provider returned status:', response.status);
      return res.status(502).json({ reply: 'The assistant is temporarily unavailable. Please try again.' });
    }
    const data = await response.json();
    const reply = data.choices?.[0]?.message?.content;
    if (typeof reply !== 'string' || !reply.trim()) {
      return res.status(502).json({ reply: 'The assistant returned an empty response. Please try again.' });
    }
    return res.status(200).json({ reply: reply.trim() });
  } catch (error) {
    console.error('Chat request failed:', error);
    return res.status(502).json({ reply: 'The assistant is temporarily unavailable. Please try again.' });
  }
};
