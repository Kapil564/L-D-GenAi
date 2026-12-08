import 'dotenv/config';
import { createGeminiClient } from './gemini.js';
import { createApp } from './app.js';

const { generateReply } = createGeminiClient();
const app = createApp({ generateReply });

const port = Number(process.env.PORT) || 3000;

app.listen(port, () => {
  console.log(`Customer support server listening on port ${port}`);
});
