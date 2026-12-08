import 'dotenv/config';
import { createGeminiClient } from './gemini.js';

const { checkConnectivity } = createGeminiClient();

try {
  const result = await checkConnectivity();
  console.log('Gemini connectivity check passed:', result);
} catch (error) {
  console.error('Gemini connectivity check failed:', error?.message || 'Unknown error');
  process.exit(1);
}
