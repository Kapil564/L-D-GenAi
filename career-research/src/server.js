import 'dotenv/config';
import { createCareerResearcher } from './agent.js';
import { createApp } from './app.js';

const { analyzeCareer } = createCareerResearcher();
const app = createApp({ analyzeCareer });

const port = Number(process.env.PORT) || 3000;

app.listen(port, () => {
  console.log(`Career Research server listening on port ${port}`);
});
