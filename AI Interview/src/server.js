import 'dotenv/config';
import { createInterviewEvaluator } from './gemini.js';
import { createApp } from './app.js';

const { evaluateAnswer } = createInterviewEvaluator();
const app = createApp({ evaluateAnswer });

const port = Number(process.env.PORT) || 3000;

app.listen(port, () => {
  console.log(`AI Interview server listening on port ${port}`);
});
