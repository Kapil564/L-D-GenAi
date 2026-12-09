import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const REQUIRED_STRING_FIELDS = ['targetRole', 'experienceLevel', 'location'];
const MAX_WEEKS_AVAILABLE = 52;

/**
 * Validate and normalize the incoming /career/analyze payload.
 *
 * @param {unknown} body
 * @returns {{
 *   valid: true,
 *   data: {
 *     targetRole: string,
 *     currentSkills: string[],
 *     experienceLevel: string,
 *     location: string,
 *     weeksAvailable?: number
 *   }
 * } | { valid: false, error: string }}
 */
export function validateCareerRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Request body must be a JSON object.' };
  }

  const normalized = {};

  for (const field of REQUIRED_STRING_FIELDS) {
    const value = body[field];
    if (typeof value !== 'string' || value.trim().length === 0) {
      return { valid: false, error: `${field} must be a non-empty string.` };
    }
    normalized[field] = value.trim();
  }

  if (!Array.isArray(body.currentSkills)) {
    return { valid: false, error: 'currentSkills must be an array of strings.' };
  }

  const normalizedSkills = [];
  for (const skill of body.currentSkills) {
    if (typeof skill !== 'string' || skill.trim().length === 0) {
      return { valid: false, error: 'Each entry in currentSkills must be a non-empty string.' };
    }
    normalizedSkills.push(skill.trim());
  }
  normalized.currentSkills = normalizedSkills;

  if (body.weeksAvailable !== undefined) {
    if (
      typeof body.weeksAvailable !== 'number' ||
      !Number.isInteger(body.weeksAvailable) ||
      body.weeksAvailable < 1 ||
      body.weeksAvailable > MAX_WEEKS_AVAILABLE
    ) {
      return {
        valid: false,
        error: `weeksAvailable must be an integer between 1 and ${MAX_WEEKS_AVAILABLE} when provided.`,
      };
    }
    normalized.weeksAvailable = body.weeksAvailable;
  }

  return { valid: true, data: normalized };
}

/**
 * Create the Express application with an injected career research analyzer.
 *
 * @param {{
 *   analyzeCareer: (input: {
 *     targetRole: string,
 *     currentSkills: string[],
 *     experienceLevel: string,
 *     location: string,
 *     weeksAvailable?: number
 *   }) => Promise<string>
 * }} deps
 * @returns {import('express').Express}
 */
export function createApp({ analyzeCareer }) {
  if (typeof analyzeCareer !== 'function') {
    throw new Error('createApp requires an analyzeCareer function.');
  }

  const app = express();
  app.use(express.json());
  app.use(express.static(PUBLIC_DIR));

  // Return clean JSON 400 when the client sends malformed JSON.
  app.use((err, _req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
    return next(err);
  });

  app.post('/career/analyze', async (req, res) => {
    const validation = validateCareerRequest(req.body);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    try {
      const analysis = await analyzeCareer(validation.data);
      const text = typeof analysis === 'string' ? analysis.trim() : '';

      if (!text) {
        return res.status(502).json({ error: 'Unable to complete career research at this time.' });
      }

      return res.status(200).json({ response: text });
    } catch (error) {
      console.error('Career research error:', error?.message || 'Unknown error');
      return res.status(502).json({ error: 'Unable to complete career research at this time.' });
    }
  });

  return app;
}
