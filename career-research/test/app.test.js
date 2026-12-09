import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp, validateCareerRequest } from '../src/app.js';
import { buildCareerSystemPrompt, buildCareerUserMessage } from '../src/prompt.js';
import { createCareerResearcher, extractFinalAgentText } from '../src/agent.js';

async function withServer(app, fn) {
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('validateCareerRequest trims and accepts valid payload', () => {
  const result = validateCareerRequest({
    targetRole: ' Backend Developer ',
    currentSkills: [' JavaScript ', ' Node.js ', ' Express ', ' MongoDB '],
    experienceLevel: ' Fresher ',
    location: ' India ',
  });

  assert.equal(result.valid, true);
  assert.deepEqual(result.data, {
    targetRole: 'Backend Developer',
    currentSkills: ['JavaScript', 'Node.js', 'Express', 'MongoDB'],
    experienceLevel: 'Fresher',
    location: 'India',
  });
});

test('validateCareerRequest allows empty currentSkills array and optional weeksAvailable', () => {
  const result = validateCareerRequest({
    targetRole: 'AI Engineer',
    currentSkills: [],
    experienceLevel: 'Fresher',
    location: 'United States',
    weeksAvailable: 6,
  });

  assert.equal(result.valid, true);
  assert.deepEqual(result.data, {
    targetRole: 'AI Engineer',
    currentSkills: [],
    experienceLevel: 'Fresher',
    location: 'United States',
    weeksAvailable: 6,
  });
});

test('validateCareerRequest rejects missing targetRole and invalid fields', () => {
  const missingRole = validateCareerRequest({
    currentSkills: ['React'],
    experienceLevel: 'Fresher',
    location: 'India',
  });
  assert.equal(missingRole.valid, false);
  assert.match(missingRole.error, /targetRole/);

  const nonArraySkills = validateCareerRequest({
    targetRole: 'Frontend Developer',
    currentSkills: 'React',
    experienceLevel: 'Fresher',
    location: 'India',
  });
  assert.equal(nonArraySkills.valid, false);

  const blankSkillEntry = validateCareerRequest({
    targetRole: 'Frontend Developer',
    currentSkills: ['React', '   '],
    experienceLevel: 'Fresher',
    location: 'India',
  });
  assert.equal(blankSkillEntry.valid, false);

  const invalidWeeks = validateCareerRequest({
    targetRole: 'Frontend Developer',
    currentSkills: ['React'],
    experienceLevel: 'Fresher',
    location: 'India',
    weeksAvailable: 0,
  });
  assert.equal(invalidWeeks.valid, false);
  assert.match(invalidWeeks.error, /weeksAvailable/);
});

test('prompt builders include grounding rules, beginner handling, and timeline', () => {
  const systemPrompt = buildCareerSystemPrompt();
  assert.match(systemPrompt, /Tavily/i);
  assert.match(systemPrompt, /Do NOT fabricate/i);

  const defaultMessage = buildCareerUserMessage({
    targetRole: 'AI Engineer',
    currentSkills: [],
    experienceLevel: 'Fresher',
    location: 'Germany',
  });
  assert.match(defaultMessage, /Target Role: AI Engineer/);
  assert.match(defaultMessage, /Target Location: Germany/);
  assert.match(defaultMessage, /None \(beginner/);
  assert.match(defaultMessage, /Roadmap Duration: 4 weeks/);

  const customWeeksMessage = buildCareerUserMessage({
    targetRole: 'Backend Developer',
    currentSkills: ['Node.js'],
    experienceLevel: 'Fresher',
    location: 'India',
    weeksAvailable: 8,
  });
  assert.match(customWeeksMessage, /Roadmap Duration: 8 weeks/);
});

test('extractFinalAgentText skips intermediate tool messages and returns final AI text', () => {
  const text = extractFinalAgentText({
    messages: [
      { role: 'user', content: 'Research Backend Developer in India' },
      { _getType: () => 'ai', content: '' },
      { _getType: () => 'tool', content: '{"results":[{"url":"https://example.com/job"}]}' },
      {
        _getType: () => 'ai',
        content: [{ type: 'text', text: '1. Current Market Requirements\n- Node.js' }],
      },
    ],
  });

  assert.equal(text, '1. Current Market Requirements\n- Node.js');
  assert.equal(extractFinalAgentText({ messages: [] }), '');
});

test('createCareerResearcher validates API keys and invokes injected agent', async () => {
  assert.throws(
    () => createCareerResearcher({ geminiApiKey: '', tavilyApiKey: 'tvly-test' }),
    /GEMINI_API_KEY/,
  );
  assert.throws(
    () => createCareerResearcher({ geminiApiKey: 'gem-test', tavilyApiKey: '' }),
    /TAVILY_API_KEY/,
  );

  const calls = [];
  const { analyzeCareer } = createCareerResearcher({
    agent: {
      async invoke(input) {
        calls.push(input);
        return {
          messages: [
            { role: 'tool', content: 'search payload' },
            { role: 'assistant', content: 'Final grounded roadmap' },
          ],
        };
      },
    },
  });

  const result = await analyzeCareer({
    targetRole: 'Backend Developer',
    currentSkills: ['Node.js'],
    experienceLevel: 'Fresher',
    location: 'India',
  });

  assert.equal(result, 'Final grounded roadmap');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].messages[0].role, 'user');
});

test('POST /career/analyze returns 200 with response string on valid request', async () => {
  let receivedInput = null;
  const app = createApp({
    async analyzeCareer(input) {
      receivedInput = input;
      return '1. Current Market Requirements\n2. Existing Strengths\n...';
    },
  });

  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/career/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        targetRole: 'Backend Developer',
        currentSkills: ['JavaScript', 'Node.js', 'Express', 'MongoDB'],
        experienceLevel: 'Fresher',
        location: 'India',
      }),
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body, {
      response: '1. Current Market Requirements\n2. Existing Strengths\n...',
    });
    assert.equal(receivedInput.targetRole, 'Backend Developer');
  });
});

test('POST /career/analyze returns 400 when targetRole is missing or JSON is malformed', async () => {
  const app = createApp({
    async analyzeCareer() {
      return 'should not run';
    },
  });

  await withServer(app, async (baseUrl) => {
    const missingRes = await fetch(`${baseUrl}/career/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        currentSkills: ['React'],
        experienceLevel: 'Fresher',
        location: 'India',
      }),
    });
    assert.equal(missingRes.status, 400);
    const missingBody = await missingRes.json();
    assert.match(missingBody.error, /targetRole/);

    const badJsonRes = await fetch(`${baseUrl}/career/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{bad json',
    });
    assert.equal(badJsonRes.status, 400);
    const badJsonBody = await badJsonRes.json();
    assert.match(badJsonBody.error, /Invalid JSON/);
  });
});

test('POST /career/analyze returns 502 when upstream search or agent fails', async () => {
  const app = createApp({
    async analyzeCareer() {
      throw new Error('Tavily request failed');
    },
  });

  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/career/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        targetRole: 'AI Engineer',
        currentSkills: [],
        experienceLevel: 'Fresher',
        location: 'India',
      }),
    });

    assert.equal(res.status, 502);
    const body = await res.json();
    assert.match(body.error, /Unable to complete career research/);
  });
});

test('GET / serves the frontend HTML page', async () => {
  const app = createApp({ analyzeCareer: async () => 'ok' });
  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/`);
    const html = await res.text();
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/html/);
    assert.ok(html.includes('Career Research Analyzer'));
  });
});
