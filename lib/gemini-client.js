const { GoogleGenerativeAI } = require("@google/generative-ai");

const apiKey = process.env.GEMINI_API_KEY;
const genAI = apiKey ? new GoogleGenerativeAI(apiKey) : null;

/**
 * Generates content with exponential backoff for 429 Rate Limit errors.
 * Logic based on Gemini 3 Flash / Continue recommendations.
 * 
 * @param {string} modelName - e.g., "gemini-1.5-flash"
 * @param {string} prompt - The combined system and user prompt
 * @param {number} maxRetries - Number of retry attempts
 * @returns {Promise<string>} - The AI generated text
 */
async function generateWithRetry(modelName, prompt, maxRetries = 3) {
  if (!genAI) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  module.exports = { generateWithRetry };

  let delay = 35000; // 35 seconds initial delay for 429s
  const model = genAI.getGenerativeModel({ model: modelName });

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const result = await model.generateContent(prompt);
      const response = await result.response;
      const text = response.text();
      
      if (!text) {
        throw new Error("Empty response from Gemini");
      }
      
      return text;
    } catch (error) {
      const errorMsg = error.message || "";
      const isRateLimit = error.status === 429 || 
                          errorMsg.includes('429') || 
                          errorMsg.includes('RESOURCES_EXHAUSTED') ||
                          errorMsg.includes('rate limit');

      if (isRateLimit && attempt < maxRetries - 1) {
        console.warn(`Gemini Rate Limit (429) hit. Attempt ${attempt + 1}: Waiting ${delay/1000}s before retry...`);
        await new Promise(resolve => setTimeout(resolve, delay));
        delay *= 2; // Exponential backoff: 35s -> 70s -> 140s
        continue;
      }
      
      console.error(`Gemini API Error (Attempt ${attempt + 1}):`, errorMsg);
      throw error; 
    }
  }
}
