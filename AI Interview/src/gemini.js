import { ChatGoogle } from '@langchain/google';
import { buildEvaluationMessages } from './prompt.js';

const DEFAULT_MODEL = 'gemini-4-hydrogen';

/**
 * Extract plain text from a LangChain AIMessage.
 *
 * @param {{ text?: string, content?: string | Array<string | { type?: string, text?: string }> } | null | undefined} message
 * @returns {string}
 */
export function extractMessageText(message) {
  if (!message) {
    return '';
  }

  if (typeof message.content === 'string') {
    return message.content.trim();
  }

  if (Array.isArray(message.content)) {
    return message.content
      .map((part) => {
        if (typeof part === 'string') {
          return part;
        }
        if (part && typeof part === 'object' && part.type === 'text' && typeof part.text === 'string') {
          return part.text;
        }
        return '';
      })
      .join('')
      .trim();
  }

  if (typeof message.text === 'string') {
    return message.text.trim();
  }

  return '';
}

/**
 * Create a reusable LangChain ChatGoogle evaluator initialized once at startup.
 *
 * @param {{ apiKey?: string, model?: string, temperature?: number }} [config]
 * @returns {{ evaluateAnswer: (input: { topic: string, difficulty: string, question: string, candidateAnswer: string, referenceAnswer?: string }) => Promise<string> }}
 */
export function createInterviewEvaluator({
  apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY,
  model = process.env.GEMINI_MODEL || DEFAULT_MODEL,
  temperature = 0.2,
} = {}) {
  const normalizedKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!normalizedKey || normalizedKey === 'your_gemini_api_key_here') {
    throw new Error('Missing GEMINI_API_KEY environment variable.');
  }

  const llm = new ChatGoogle({
    apiKey: normalizedKey,
    model: model.trim() || DEFAULT_MODEL,
    temperature,
  });

  async function evaluateAnswer(input) {
    const messages = buildEvaluationMessages(input);
    const aiMessage = await llm.invoke(messages);
    const text = extractMessageText(aiMessage);

    if (!text) {
      throw new Error('Model returned an empty response.');
    }

    return text;
  }

  return { evaluateAnswer };
}
