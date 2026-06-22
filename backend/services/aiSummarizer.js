const axios = require('axios');

/**
 * Generates an AI summary for a specific threat using Gemini REST API.
 * @param {Object} threatData The threat object containing title, description, severity, source, etc.
 * @param {String} apiKey The Gemini API Key.
 * @returns {Promise<Object>} An object containing the summary and recommended actions.
 */
async function summarizeThreat(threatData, apiKey) {
  if (!apiKey) {
    throw new Error('Gemini API Key is missing. Please configure it in the Settings.');
  }

  const prompt = `
You are an expert Cyber Threat Intelligence analyst. Analyze the following threat data and provide a concise, professional executive summary of its impact and risk context, along with 3-5 specific, actionable recommended mitigation techniques.

Threat Data:
${JSON.stringify(threatData, null, 2)}

Return your response strictly as a JSON object with two fields:
- "executiveSummary": A string containing a 2-3 sentence overview of the threat, why it matters, and potential impact.
- "topTechniques": An array of strings, each being a clear, actionable mitigation recommendation.
  `;

  try {
    const response = await axios.post(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent',
      {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json" }
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'X-goog-api-key': apiKey
        }
      }
    );

    const text = response.data.candidates[0].content.parts[0].text;
    return JSON.parse(text);
  } catch (err) {
    const apiError = err.response?.data?.error;
    if (apiError) {
      console.error('Gemini AI Summarization failed:', apiError);
      throw new Error(`AI Service Error: ${apiError.message || apiError.status}`);
    }
    console.error('Gemini AI Summarization failed:', err.message);
    throw new Error('Failed to generate AI summary. Ensure your API key is valid.');
  }
}

module.exports = {
  summarizeThreat
};
