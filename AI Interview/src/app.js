import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const REQUIRED_FIELDS = ['topic', 'difficulty', 'question', 'candidateAnswer'];

/**
 * Validate and normalize the incoming /interview/evaluate payload.
 * Rejects non-object bodies, missing/non-string/whitespace-only required fields,
 * and invalid optional referenceAnswer values.
 *
 * @param {unknown} body
 * @returns {{
 *   valid: true,
 *   data: {
 *     topic: string,
 *     difficulty: string,
 *     question: string,
 *     candidateAnswer: string,
 *     referenceAnswer?: string
 *   }
 * } | { valid: false, error: string }}
 */
export function validateEvaluationRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Request body must be a JSON object.' };
  }

  const normalized = {};

  for (const field of REQUIRED_FIELDS) {
    const value = body[field];
    if (typeof value !== 'string' || value.trim().length === 0) {
      return { valid: false, error: `${field} must be a non-empty string.` };
    }
    normalized[field] = value.trim();
  }

  if (body.referenceAnswer !== undefined) {
    if (typeof body.referenceAnswer !== 'string' || body.referenceAnswer.trim().length === 0) {
      return { valid: false, error: 'referenceAnswer must be a non-empty string when provided.' };
    }
    normalized.referenceAnswer = body.referenceAnswer.trim();
  }

  return { valid: true, data: normalized };
}

/**
 * Create the Express application with an injected interview evaluator.
 *
 * @param {{
 *   evaluateAnswer: (input: {
 *     topic: string,
 *     difficulty: string,
 *     question: string,
 *     candidateAnswer: string,
 *     referenceAnswer?: string
 *   }) => Promise<string>
 * }} deps
 * @returns {import('express').Express}
 */
export function createApp({ evaluateAnswer }) {
  if (typeof evaluateAnswer !== 'function') {
    throw new Error('createApp requires an evaluateAnswer function.');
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

  app.post('/interview/evaluate', async (req, res) => {
    const validation = validateEvaluationRequest(req.body);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    try {
      const evaluation = await evaluateAnswer(validation.data);
      const text = typeof evaluation === 'string' ? evaluation.trim() : '';

      if (!text) {
        return res.status(502).json({ error: 'Unable to evaluate interview answer at this time.' });
      }

      return res.status(200).json({ response: text });
    } catch (error) {
      console.error('Interview evaluation error:', error?.message || 'Unknown error');
      return res.status(502).json({ error: 'Unable to evaluate interview answer at this time.' });
    }
  });

  return app;
}
