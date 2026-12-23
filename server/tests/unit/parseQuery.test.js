const {
  createParseQueryHandler,
  createGeminiExtractor,
  DEFAULT_GEMINI_MODEL
} = require('../../src/controllers/parseQueryController');

const MOCK_STOPS = [
  {
    _id: 'stop-1',
    slug: 'nipa',
    name: 'NIPA',
    nameUr: 'نیپا چورنگی',
    aliases: ['nipa chorangi'],
    searchTerms: ['nipa', 'nipa chorangi'],
    routeCount: 8
  },
  {
    _id: 'stop-2',
    slug: 'saddar',
    name: 'Saddar',
    nameUr: 'صدر',
    aliases: ['sadar'],
    searchTerms: ['saddar', 'sadar'],
    routeCount: 15
  },
  {
    _id: 'stop-3',
    slug: 'gulshan-chorangi',
    name: 'Gulshan Chorangi',
    nameUr: null,
    aliases: ['gulshan'],
    searchTerms: ['gulshan', 'gulshan chorangi'],
    routeCount: 9
  },
  {
    _id: 'stop-4',
    slug: 'gulshan-e-hadeed',
    name: 'Gulshan-e-Hadeed',
    nameUr: null,
    aliases: ['gulshan'],
    searchTerms: ['gulshan', 'gulshan e hadeed'],
    routeCount: 3
  },
  {
    _id: 'stop-5',
    slug: 'gulshan-bahar',
    name: 'Gulshan Bahar',
    nameUr: null,
    aliases: ['gulshan'],
    searchTerms: ['gulshan', 'gulshan bahar'],
    routeCount: 2
  },
  {
    _id: 'stop-6',
    slug: 'gulshan-ghazi-mor',
    name: 'Gulshan Ghazi Mor',
    nameUr: null,
    aliases: ['gulshan'],
    searchTerms: ['gulshan', 'gulshan ghazi mor'],
    routeCount: 1
  }
];

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

describe('POST /api/v1/parse-query controller & Gemini extractor', () => {
  const origEnv = {
    LLM_API_KEY: process.env.LLM_API_KEY,
    LLM_PROVIDER: process.env.LLM_PROVIDER,
    LLM_MODEL: process.env.LLM_MODEL
  };

  afterEach(() => {
    for (const [k, v] of Object.entries(origEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  test('rejects queries shorter than 2 chars or longer than 200 chars via Zod', async () => {
    const handler = createParseQueryHandler({ loadStops: async () => MOCK_STOPS });

    const errShort = await new Promise((resolve) => {
      handler({ body: { query: 'a' } }, createMockRes(), (err) => resolve(err));
    });
    expect(errShort.status).toBe(400);
    expect(errShort.code).toBe('VALIDATION_ERROR');

    const errLong = await new Promise((resolve) => {
      handler({ body: { query: 'x'.repeat(201) } }, createMockRes(), (err) => resolve(err));
    });
    expect(errLong.status).toBe(400);
    expect(errLong.code).toBe('VALIDATION_ERROR');
  });

  test('returns graceful LLM_NOT_CONFIGURED when no LLM key is set', async () => {
    delete process.env.LLM_API_KEY;
    delete process.env.LLM_PROVIDER;

    const handler = createParseQueryHandler({ loadStops: async () => MOCK_STOPS });
    const res = createMockRes();
    const next = jest.fn();
    await handler({ body: { query: 'nipa se saddar jana hai', lang: 'en' } }, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(200);
    expect(res.body.ok).toBe(false);
    expect(res.body.reason).toBe('LLM_NOT_CONFIGURED');
  });

  test('validates LLM {from, to} against Stop DB and strips any extra keys like routes', async () => {
    const handler = createParseQueryHandler({
      loadStops: async () => MOCK_STOPS,
      llmExtractor: async () => ({
        configured: true,
        data: {
          from: 'nipa',
          to: 'sadar',
          routes: ['R-1', 'FAKE-99']
        }
      })
    });

    const res = createMockRes();
    const next = jest.fn();
    await handler({ body: { query: 'take me there from nipa', lang: 'en' } }, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.routes).toBeUndefined();
    expect(res.body.from.status).toBe('matched');
    expect(res.body.from.stop.slug).toBe('nipa');
    expect(res.body.to.status).toBe('matched');
    expect(res.body.to.stop.slug).toBe('saddar');
  });

  test('caps ambiguous stop matches at 3 candidates sorted by routeCount', async () => {
    const handler = createParseQueryHandler({
      loadStops: async () => MOCK_STOPS,
      llmExtractor: async () => ({
        configured: true,
        data: { from: 'gulshan', to: 'saddar' }
      })
    });

    const res = createMockRes();
    await handler({ body: { query: 'gulshan to saddar', lang: 'en' } }, res, jest.fn());

    expect(res.body.ok).toBe(true);
    expect(res.body.from.status).toBe('ambiguous');
    expect(res.body.from.candidates).toHaveLength(3);
    expect(res.body.from.candidates.map((c) => c.slug)).toEqual([
      'gulshan-chorangi',
      'gulshan-e-hadeed',
      'gulshan-bahar'
    ]);
  });

  test('rejects hallucinated stop names returned by Gemini as unmatched', async () => {
    const handler = createParseQueryHandler({
      loadStops: async () => MOCK_STOPS,
      llmExtractor: async () => ({
        configured: true,
        data: { from: 'Atlantis Spaceport', to: 'saddar' }
      })
    });

    const res = createMockRes();
    await handler({ body: { query: 'from mars to saddar', lang: 'en' } }, res, jest.fn());

    expect(res.body.ok).toBe(true);
    expect(res.body.from.status).toBe('unmatched');
    expect(res.body.from.stop).toBeNull();
    expect(res.body.to.status).toBe('matched');
    expect(res.body.to.stop.slug).toBe('saddar');
  });

  test('falls back gracefully (HTTP 200) if LLM returns malformed data', async () => {
    const handler = createParseQueryHandler({
      loadStops: async () => MOCK_STOPS,
      llmExtractor: async () => ({
        configured: true,
        data: { from: 12345, to: { nested: true } }
      })
    });

    const res = createMockRes();
    await handler({ body: { query: 'weird query', lang: 'en' } }, res, jest.fn());

    expect(res.statusCode).toBe(200);
    expect(res.body.ok).toBe(false);
    expect(res.body.reason).toBe('INVALID_LLM_OUTPUT');
  });

  test('createGeminiExtractor reads LLM_MODEL, requests JSON schema, and parses {from, to}', async () => {
    process.env.LLM_PROVIDER = 'gemini';
    process.env.LLM_API_KEY = 'fake-test-key';
    process.env.LLM_MODEL = 'gemini-3.5-flash-lite';

    const generateContent = jest.fn().mockResolvedValue({
      text: '{"from":"NIPA","to":"Sadar"}'
    });
    const extractor = createGeminiExtractor({
      getClient: () => ({ models: { generateContent } }),
      timeoutMs: 5000
    });

    const handler = createParseQueryHandler({
      loadStops: async () => MOCK_STOPS,
      llmExtractor: extractor
    });
    const res = createMockRes();
    await handler({ body: { query: 'mujhe urgent nipa se sadar bhejo', lang: 'en' } }, res, jest.fn());

    expect(generateContent).toHaveBeenCalledTimes(1);
    const callArg = generateContent.mock.calls[0][0];
    expect(callArg.model).toBe(DEFAULT_GEMINI_MODEL);
    expect(callArg.config.responseMimeType).toBe('application/json');
    expect(callArg.config.responseSchema.required).toEqual(['from', 'to']);
    expect(callArg.config.abortSignal).toBeDefined();

    expect(res.statusCode).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.from.stop.slug).toBe('nipa');
    expect(res.body.to.stop.slug).toBe('saddar');
  });

  test('createGeminiExtractor falls back cleanly on quota error (429) without leaking secrets', async () => {
    process.env.LLM_PROVIDER = 'gemini';
    process.env.LLM_API_KEY = 'super-secret-key';
    process.env.LLM_MODEL = 'gemini-3.5-flash-lite';

    const quotaErr = new Error('Quota exceeded for super-secret-key');
    quotaErr.status = 429;
    const extractor = createGeminiExtractor({
      getClient: () => ({
        models: { generateContent: jest.fn().mockRejectedValue(quotaErr) }
      })
    });

    const handler = createParseQueryHandler({
      loadStops: async () => MOCK_STOPS,
      llmExtractor: extractor
    });
    const res = createMockRes();
    await handler({ body: { query: 'hard query', lang: 'en' } }, res, jest.fn());

    expect(res.statusCode).toBe(200);
    expect(res.body.ok).toBe(false);
    expect(res.body.reason).toBe('LLM_UNAVAILABLE');
    expect(JSON.stringify(res.body)).not.toContain('super-secret-key');
  });

  test('createGeminiExtractor enforces timeout and falls back cleanly', async () => {
    process.env.LLM_PROVIDER = 'gemini';
    process.env.LLM_API_KEY = 'fake-test-key';

    const extractor = createGeminiExtractor({
      timeoutMs: 30,
      getClient: () => ({
        models: {
          generateContent: () => new Promise(() => {}) // never resolves
        }
      })
    });

    const handler = createParseQueryHandler({
      loadStops: async () => MOCK_STOPS,
      llmExtractor: extractor
    });
    const res = createMockRes();
    await handler({ body: { query: 'slow query', lang: 'en' } }, res, jest.fn());

    expect(res.statusCode).toBe(200);
    expect(res.body.ok).toBe(false);
    expect(res.body.reason).toBe('LLM_UNAVAILABLE');
  });
});
