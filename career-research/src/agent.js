import { ChatGoogle } from '@langchain/google';
import { TavilySearch } from '@langchain/tavily';
import { createAgent } from 'langchain';
import { buildCareerSystemPrompt, buildCareerUserMessage } from './prompt.js';

const DEFAULT_MODEL = 'gemini-4-hydrogen';

/**
 * Extract plain text from a LangChain message object.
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
 * Determine whether a LangChain message is an assistant/AI message rather than
 * a user or intermediate tool message.
 *
 * @param {Record<string, any> | null | undefined} message
 * @returns {boolean}
 */
function isAssistantMessage(message) {
  if (!message || typeof message !== 'object') {
    return false;
  }

  const msgType =
    typeof message._getType === 'function'
      ? message._getType()
      : message.type || message.role;

  return msgType === 'ai' || msgType === 'assistant';
}

/**
 * Extract only the final assistant text from an agent.invoke() result,
 * ignoring intermediate tool request and tool result messages.
 *
 * @param {{ messages?: Array<Record<string, any>> } | null | undefined} result
 * @returns {string}
 */
export function extractFinalAgentText(result) {
  const messages = result?.messages;
  if (!Array.isArray(messages) || messages.length === 0) {
    return '';
  }

  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (!isAssistantMessage(msg)) {
      continue;
    }

    const text = extractMessageText(msg);
    if (text) {
      return text;
    }
  }

  return '';
}

/**
 * Create a reusable career research agent initialized once at startup.
 *
 * @param {{
 *   geminiApiKey?: string,
 *   tavilyApiKey?: string,
 *   model?: string,
 *   temperature?: number,
 *   maxResults?: number,
 *   topic?: 'general' | 'news' | 'finance',
 *   searchDepth?: 'basic' | 'advanced',
 *   agent?: { invoke: (input: { messages: Array<{ role: string, content: string }> }) => Promise<{ messages?: Array<Record<string, any>> }> }
 * }} [config]
 * @returns {{
 *   analyzeCareer: (input: {
 *     targetRole: string,
 *     currentSkills: string[],
 *     experienceLevel: string,
 *     location: string,
 *     weeksAvailable?: number
 *   }) => Promise<string>
 * }}
 */
export function createCareerResearcher({
  geminiApiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY,
  tavilyApiKey = process.env.TAVILY_API_KEY,
  model = process.env.GEMINI_MODEL || DEFAULT_MODEL,
  temperature = 0.2,
  maxResults = 5,
  topic = 'general',
  searchDepth = 'basic',
  agent,
} = {}) {
  let resolvedAgent = agent;

  if (!resolvedAgent) {
    const normalizedGeminiKey = typeof geminiApiKey === 'string' ? geminiApiKey.trim() : '';
    if (!normalizedGeminiKey || normalizedGeminiKey === 'your_gemini_api_key_here') {
      throw new Error('Missing GEMINI_API_KEY environment variable.');
    }

    const normalizedTavilyKey = typeof tavilyApiKey === 'string' ? tavilyApiKey.trim() : '';
    if (!normalizedTavilyKey || normalizedTavilyKey === 'your_tavily_api_key_here') {
      throw new Error('Missing TAVILY_API_KEY environment variable.');
    }

    const llm = new ChatGoogle({
      apiKey: normalizedGeminiKey,
      model: model.trim() || DEFAULT_MODEL,
      temperature,
    });

    const tavilyTool = new TavilySearch({
      tavilyApiKey: normalizedTavilyKey,
      maxResults,
      topic,
      searchDepth,
    });

    resolvedAgent = createAgent({
      model: llm,
      tools: [tavilyTool],
      systemPrompt: buildCareerSystemPrompt(),
    });
  }

  async function analyzeCareer(profile) {
    const userMessage = buildCareerUserMessage(profile);
    const result = await resolvedAgent.invoke({
      messages: [{ role: 'user', content: userMessage }],
    });

    const text = extractFinalAgentText(result);
    if (!text) {
      throw new Error('Agent returned an empty response.');
    }

    return text;
  }

  return { analyzeCareer };
}
