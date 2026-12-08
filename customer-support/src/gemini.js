import { GoogleGenAI } from '@google/genai';
import { buildSupportPrompt } from './prompt.js';

const DEFAULT_MODEL = 'gemini-4-hydrogen';

/**
 * Create a reusable Gemini reply generator backed by a single GoogleGenAI client.
 *
 * @param {object} [options]
 * @param {string} [options.apiKey]
 * @param {string} [options.model]
 * @returns {{ generateReply: Function, checkConnectivity: Function }}
 */
export function createGeminiClient({
  apiKey = process.env.GEMINI_API_KEY,
  model = process.env.GEMINI_MODEL || DEFAULT_MODEL,
} = {}) {
  if (typeof apiKey !== 'string' || apiKey.trim().length === 0) {
    throw new Error('Missing GEMINI_API_KEY in environment configuration.');
  }

  // Single reusable SDK client constructed once outside request handlers.
  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
  const configuredModel = model.trim() || DEFAULT_MODEL;

  /**
   * Generate a policy-grounded support reply for a validated customer request.
   *
   * @param {{ customerName: string, complaint: string, tone: string }} params
   * @returns {Promise<string>}
   */
  async function generateReply({ customerName, complaint, tone }) {
    const { systemInstruction, contents } = buildSupportPrompt({
      customerName,
      complaint,
      tone,
    });

    const response = await ai.models.generateContent({
      model: configuredModel,
      contents,
      config: { systemInstruction },
    });

    const text = typeof response?.text === 'string' ? response.text.trim() : '';
    if (!text) {
      throw new Error('Gemini returned an empty response.');
    }

    return text;
  }

  /**
   * Run a harmless standalone prompt to verify API connectivity.
   *
   * @returns {Promise<string>}
   */
  async function checkConnectivity() {
    const response = await ai.models.generateContent({
      model: configuredModel,
      contents: 'Reply with the single word: OK',
    });

    const text = typeof response?.text === 'string' ? response.text.trim() : '';
    if (!text) {
      throw new Error('Connectivity check returned an empty response.');
    }

    return text;
  }

  return { generateReply, checkConnectivity };
}
