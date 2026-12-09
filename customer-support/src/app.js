import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { ALLOWED_TONES } from './prompt.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

/**
 * Validate and normalize the incoming /support/reply payload.
 * Rejects non-object bodies, non-string/blank fields, and unsupported tones.
 *
 * @param {unknown} body
 * @returns {{ valid: true, data: { customerName: string, complaint: string, tone: string } } | { valid: false, error: string }}
 */
export function validateSupportRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Request body must be a JSON object.' };
  }

  const { customerName, complaint, tone } = body;

  if (typeof customerName !== 'string' || customerName.trim().length === 0) {
    return { valid: false, error: 'customerName must be a non-empty string.' };
  }

  if (typeof complaint !== 'string' || complaint.trim().length === 0) {
    return { valid: false, error: 'complaint must be a non-empty string.' };
  }

  if (typeof tone !== 'string' || tone.trim().length === 0) {
    return { valid: false, error: 'tone must be a non-empty string.' };
  }

  const normalizedTone = tone.trim();
  if (!ALLOWED_TONES.includes(normalizedTone)) {
    return {
      valid: false,
      error: `tone must be one of: ${ALLOWED_TONES.join(', ')}.`,
    };
  }

  return {
    valid: true,
    data: {
      customerName: customerName.trim(),
      complaint: complaint.trim(),
      tone: normalizedTone,
    },
  };
}

/**
 * Create the Express application with injected reply generator.
 *
 * @param {{ generateReply: (input: { customerName: string, complaint: string, tone: string }) => Promise<string> }} deps
 * @returns {import('express').Express}
 */
export function createApp({ generateReply }) {
  if (typeof generateReply !== 'function') {
    throw new Error('createApp requires a generateReply function.');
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

  app.post('/support/reply', async (req, res) => {
    const validation = validateSupportRequest(req.body);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    try {
      const reply = await generateReply(validation.data);
      const text = typeof reply === 'string' ? reply.trim() : '';

      if (!text) {
        return res.status(502).json({ error: 'Unable to generate support reply at this time.' });
      }

      return res.status(200).json({ response: text });
    } catch (error) {
      console.error('Gemini generation error:', error?.message || 'Unknown error');
      return res.status(502).json({ error: 'Unable to generate support reply at this time.' });
    }
  });

  return app;
}
