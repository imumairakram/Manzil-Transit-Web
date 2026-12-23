const { z } = require('zod');
const { GoogleGenAI, Type } = require('@google/genai');
const Stop = require('../models/Stop');
const { normalize } = require('../utils/normalize');
const { computeFuzzyDistance, phoneticNormalize } = require('../utils/fuzzy');
const { createError } = require('../middleware/errorHandler');

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_LLM_TIMEOUT_MS = 5000;

const parseQueryBodySchema = z.object({
  query: z
    .string()
    .trim()
    .min(2, 'Query must be at least 2 characters')
    .max(200, 'Query must be 200 characters or fewer'),
  lang: z.enum(['en', 'ur']).optional()
});

// Strict schema for LLM output: strips any extra keys so the LLM can NEVER suggest routes.
const llmResultSchema = z.object({
  from: z.string().trim().max(100).nullable().optional(),
  to: z.string().trim().max(100).nullable().optional()
});

const MAX_CANDIDATES = 3;

const EMPTY_STOP_MATCH = Object.freeze({
  status: 'missing',
  query: null,
  stop: null,
  candidates: []
});

const GEMINI_SYSTEM_INSTRUCTION =
  'Extract ONLY the starting stop ("from") and destination stop ("to") in Karachi from the user query (Roman Urdu, Urdu script, or English). Return JSON {"from": string|null, "to": string|null}. Use null if a stop is not mentioned. If a stop is in Urdu script, write its common English/Roman name when clear (e.g. نیپا -> NIPA, صدر -> Saddar). NEVER suggest bus codes, routes, fares, or travel advice.';

const GEMINI_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    from: { type: Type.STRING, nullable: true },
    to: { type: Type.STRING, nullable: true }
  },
  required: ['from', 'to']
};

function formatStop(s, lang) {
  return {
    _id: s._id,
    slug: s.slug,
    name: s.name,
    nameUr: s.nameUr || null,
    displayName: lang === 'ur' && s.nameUr ? s.nameUr : s.name,
    routeCount: s.routeCount || 0
  };
}

/**
 * Validates a raw stop name extracted by an LLM strictly against the Stop DB.
 * Returns { status: 'missing' | 'matched' | 'ambiguous' | 'unmatched', ... }.
 */
function matchStopInList(rawName, allStops, lang) {
  const cleaned = String(rawName || '').trim();
  if (!cleaned) {
    return { ...EMPTY_STOP_MATCH };
  }

  const normQ = normalize(cleaned);
  const phonQ = phoneticNormalize(cleaned);

  if (normQ.length < 2) {
    return { status: 'unmatched', query: cleaned, stop: null, candidates: [] };
  }

  const sortPriority = (a, b) =>
    (b.routeCount || 0) - (a.routeCount || 0) || a.name.localeCompare(b.name);
  const dedupe = (arr) => {
    const seen = new Set();
    return arr.filter((s) => {
      if (!s || !s.slug || seen.has(s.slug)) return false;
      seen.add(s.slug);
      return true;
    });
  };

  // 1. Exact slug or normalized name
  const exact = dedupe(
    allStops.filter(
      (s) =>
        s.slug === normQ.replace(/\s+/g, '-') ||
        normalize(s.name) === normQ ||
        (s.nameUr && s.nameUr.trim() === cleaned)
    )
  ).sort(sortPriority);

  if (exact.length === 1) {
    return { status: 'matched', query: cleaned, stop: formatStop(exact[0], lang), candidates: [] };
  }
  if (exact.length > 1) {
    return {
      status: 'ambiguous',
      query: cleaned,
      stop: null,
      candidates: exact.slice(0, MAX_CANDIDATES).map((s) => formatStop(s, lang))
    };
  }

  // 2. Alias / phonetic exact match
  const byAliasOrPhonetic = dedupe(
    allStops.filter(
      (s) =>
        phoneticNormalize(s.name) === phonQ ||
        (Array.isArray(s.aliases) &&
          s.aliases.some((a) => normalize(a) === normQ || phoneticNormalize(a) === phonQ)) ||
        (Array.isArray(s.searchTerms) && s.searchTerms.includes(normQ))
    )
  ).sort(sortPriority);

  if (byAliasOrPhonetic.length === 1) {
    return {
      status: 'matched',
      query: cleaned,
      stop: formatStop(byAliasOrPhonetic[0], lang),
      candidates: []
    };
  }
  if (byAliasOrPhonetic.length > 1) {
    return {
      status: 'ambiguous',
      query: cleaned,
      stop: null,
      candidates: byAliasOrPhonetic.slice(0, MAX_CANDIDATES).map((s) => formatStop(s, lang))
    };
  }

  // 3. Fuzzy 1-2 typo fallback
  if (normQ.length >= 3) {
    const scored = [];
    for (const s of allStops) {
      let best = computeFuzzyDistance(cleaned, s.name);
      if (Array.isArray(s.aliases)) {
        for (const a of s.aliases) {
          const ad = computeFuzzyDistance(cleaned, a);
          if (ad !== null && (best === null || ad < best)) best = ad;
        }
      }
      if (best !== null) scored.push({ stop: s, dist: best });
    }
    if (scored.length > 0) {
      scored.sort((a, b) => a.dist - b.dist || sortPriority(a.stop, b.stop));
      const bestDist = scored[0].dist;
      const ties = dedupe(scored.filter((x) => x.dist <= bestDist + 0.15).map((x) => x.stop));
      if (ties.length === 1) {
        return {
          status: 'matched',
          query: cleaned,
          stop: formatStop(ties[0], lang),
          candidates: []
        };
      }
      return {
        status: 'ambiguous',
        query: cleaned,
        stop: null,
        candidates: ties.slice(0, MAX_CANDIDATES).map((s) => formatStop(s, lang))
      };
    }
  }

  return { status: 'unmatched', query: cleaned, stop: null, candidates: [] };
}

let cachedClientKey = null;
let cachedClient = null;

function getDefaultGeminiClient(apiKey) {
  if (cachedClient && cachedClientKey === apiKey) {
    return cachedClient;
  }
  cachedClientKey = apiKey;
  cachedClient = new GoogleGenAI({ apiKey });
  return cachedClient;
}

/**
 * Creates a server-side Google Gemini extractor using the official @google/genai SDK.
 * - Reads model from `LLM_MODEL` (defaults to `gemini-3.5-flash-lite`)
 * - Requests strict JSON `{ from, to }` output
 * - Enforces a 5-second timeout (`AbortController` + timer race)
 * - Falls back cleanly on any error, quota limit (429), timeout, or invalid JSON
 */
function createGeminiExtractor({
  getClient = getDefaultGeminiClient,
  timeoutMs = DEFAULT_LLM_TIMEOUT_MS
} = {}) {
  return async function geminiExtractor(query) {
    const provider = (process.env.LLM_PROVIDER || 'gemini').trim().toLowerCase();
    const apiKey = (process.env.LLM_API_KEY || '').trim();
    const model = (process.env.LLM_MODEL || DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL;

    if (!apiKey || provider !== 'gemini') {
      return { configured: false, data: null };
    }

    const controller = new AbortController();
    let timerId = null;

    try {
      const client = getClient(apiKey);
      const timeoutPromise = new Promise((_, reject) => {
        timerId = setTimeout(() => {
          controller.abort();
          const err = new Error('LLM request timed out');
          err.name = 'TimeoutError';
          reject(err);
        }, timeoutMs);
      });

      const response = await Promise.race([
        client.models.generateContent({
          model,
          contents: query,
          config: {
            systemInstruction: GEMINI_SYSTEM_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: GEMINI_RESPONSE_SCHEMA,
            temperature: 0,
            abortSignal: controller.signal
          }
        }),
        timeoutPromise
      ]);

      const rawText =
        typeof response?.text === 'string'
          ? response.text
          : typeof response?.text === 'function'
            ? response.text()
            : '';

      if (!rawText.trim()) {
        return { configured: true, fallback: true, reason: 'LLM_UNAVAILABLE', data: null };
      }

      const parsedJson = JSON.parse(rawText);
      return { configured: true, data: parsedJson };
    } catch (err) {
      // Never log the raw user query or API key; record only safe error metadata.
      if (process.env.NODE_ENV !== 'test') {
        const status = err?.status || err?.code || 'unknown';
        console.warn('parse-query Gemini fallback:', { name: err?.name || 'Error', status });
      }
      return { configured: true, fallback: true, reason: 'LLM_UNAVAILABLE', data: null };
    } finally {
      if (timerId) clearTimeout(timerId);
    }
  };
}

const defaultGeminiExtractor = createGeminiExtractor();

function createParseQueryHandler({
  llmExtractor = defaultGeminiExtractor,
  loadStops = () =>
    Stop.find({ isActive: true })
      .select('slug name nameUr aliases searchTerms routeCount')
      .lean()
} = {}) {
  return async function parseQuery(req, res, next) {
    try {
      const parsed = parseQueryBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return next(
          createError(400, 'VALIDATION_ERROR', 'Invalid parse-query body', parsed.error.flatten())
        );
      }

      const { query, lang = 'en' } = parsed.data;

      // Never store or log the raw user query text.
      const llmResult = await llmExtractor(query, lang);
      if (!llmResult || !llmResult.configured) {
        return res.status(200).json({
          ok: false,
          reason: 'LLM_NOT_CONFIGURED',
          from: { ...EMPTY_STOP_MATCH },
          to: { ...EMPTY_STOP_MATCH }
        });
      }

      if (llmResult.fallback) {
        return res.status(200).json({
          ok: false,
          reason: llmResult.reason || 'LLM_UNAVAILABLE',
          from: { ...EMPTY_STOP_MATCH },
          to: { ...EMPTY_STOP_MATCH }
        });
      }

      const validatedLlm = llmResultSchema.safeParse(llmResult.data);
      if (!validatedLlm.success) {
        return res.status(200).json({
          ok: false,
          reason: 'INVALID_LLM_OUTPUT',
          from: { ...EMPTY_STOP_MATCH },
          to: { ...EMPTY_STOP_MATCH }
        });
      }

      const allStops = await loadStops();
      const from = matchStopInList(validatedLlm.data.from || null, allStops, lang);
      const to = matchStopInList(validatedLlm.data.to || null, allStops, lang);

      return res.status(200).json({
        ok: true,
        from,
        to
      });
    } catch {
      // On any unexpected fallback failure, respond cleanly so the client keeps rule-based behavior.
      return res.status(200).json({
        ok: false,
        reason: 'LLM_UNAVAILABLE',
        from: { ...EMPTY_STOP_MATCH },
        to: { ...EMPTY_STOP_MATCH }
      });
    }
  };
}

const parseQuery = createParseQueryHandler();

module.exports = {
  parseQuery,
  createParseQueryHandler,
  createGeminiExtractor,
  matchStopInList,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_LLM_TIMEOUT_MS
};
