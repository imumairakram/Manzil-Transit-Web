const { z } = require('zod');
const Stop = require('../models/Stop');
const Route = require('../models/Route');
const { normalize } = require('../utils/normalize');
const { computeFuzzyDistance } = require('../utils/fuzzy');
const { createError } = require('../middleware/errorHandler');
const { getCached, setCached } = require('../middleware/cache');

const autocompleteSchema = z.object({
  q: z.string().trim().min(2, 'Query must be at least 2 characters'),
  limit: z.coerce.number().int().min(1).max(25).default(8),
  lang: z.enum(['en', 'ur']).optional()
});

async function listStops(req, res, next) {
  try {
    const lang = req.query.lang === 'ur' ? 'ur' : 'en';
    const cacheKey = `stops:all:${lang}`;
    const cached = getCached(cacheKey);
    if (cached) return res.json(cached);

    const docs = await Stop.find({ isActive: true })
      .select('slug name nameUr aliases routeCount')
      .sort({ routeCount: -1, name: 1 })
      .lean();

    const stops = docs.map((s) => ({
      ...s,
      displayName: lang === 'ur' && s.nameUr ? s.nameUr : s.name
    }));

    const payload = { count: stops.length, stops };
    setCached(cacheKey, payload, 60 * 1000);
    res.json(payload);
  } catch (err) {
    next(err);
  }
}

async function autocompleteStops(req, res, next) {
  try {
    const parsed = autocompleteSchema.safeParse(req.query);
    if (!parsed.success) {
      return next(createError(400, 'VALIDATION_ERROR', 'Invalid autocomplete query', parsed.error.flatten()));
    }

    const { q, limit, lang } = parsed.data;
    const normQ = normalize(q);
    const escapedRaw = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escapedNorm = normQ.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const candidates = await Stop.find({
      isActive: true,
      $or: [
        { normalized: { $regex: escapedNorm, $options: 'i' } },
        { searchTerms: { $regex: escapedNorm, $options: 'i' } },
        { nameUr: { $regex: escapedRaw, $options: 'i' } }
      ]
    })
      .select('slug name nameUr aliases normalized searchTerms routeCount')
      .limit(50)
      .lean();

    const scored = candidates.map((s) => {
      let rank = 4; // contains
      if (s.normalized === normQ || (s.nameUr && s.nameUr === q)) {
        rank = 1; // exact
      } else if (s.normalized.startsWith(normQ) || (s.nameUr && s.nameUr.startsWith(q))) {
        rank = 2; // prefix
      } else if ((s.searchTerms || []).some((t) => t === normQ || t.startsWith(normQ))) {
        rank = 3; // alias
      }
      return {
        _id: s._id,
        slug: s.slug,
        name: s.name,
        nameUr: s.nameUr,
        displayName: lang === 'ur' && s.nameUr ? s.nameUr : s.name,
        aliases: s.aliases,
        routeCount: s.routeCount,
        _rank: rank
      };
    });

    scored.sort((a, b) => a._rank - b._rank || b.routeCount - a.routeCount || a.name.localeCompare(b.name));
    let results = scored.slice(0, limit).map(({ _rank, ...rest }) => rest);
    let fuzzy = false;
    let didYouMean = null;

    // Fuzzy 1-2 character typo fallback ("Do you mean: ...") when exact/prefix/alias returns 0
    if (results.length === 0 && normQ.length >= 3) {
      const allCacheKey = 'stops:fuzzy-pool';
      let allStops = getCached(allCacheKey);
      if (!allStops) {
        allStops = await Stop.find({ isActive: true })
          .select('slug name nameUr aliases routeCount')
          .lean();
        setCached(allCacheKey, allStops, 5 * 60 * 1000);
      }

      const fuzzyMatches = [];
      for (const s of allStops) {
        let bestDist = computeFuzzyDistance(q, s.name);
        if (Array.isArray(s.aliases)) {
          for (const alias of s.aliases) {
            const ad = computeFuzzyDistance(q, alias);
            if (ad !== null && (bestDist === null || ad < bestDist)) {
              bestDist = ad;
            }
          }
        }
        if (bestDist !== null) {
          fuzzyMatches.push({
            _id: s._id,
            slug: s.slug,
            name: s.name,
            nameUr: s.nameUr,
            displayName: lang === 'ur' && s.nameUr ? s.nameUr : s.name,
            aliases: s.aliases,
            routeCount: s.routeCount,
            _dist: bestDist
          });
        }
      }

      fuzzyMatches.sort(
        (a, b) => a._dist - b._dist || b.routeCount - a.routeCount || a.name.localeCompare(b.name)
      );
      if (fuzzyMatches.length > 0) {
        results = fuzzyMatches.slice(0, limit).map(({ _dist, ...rest }) => rest);
        fuzzy = true;
        didYouMean = results[0].displayName || results[0].name;
      }
    }

    res.json({ query: q, count: results.length, stops: results, ...(fuzzy ? { fuzzy, didYouMean } : {}) });
  } catch (err) {
    next(err);
  }
}

async function getStopBySlug(req, res, next) {
  try {
    const lang = req.query.lang === 'ur' ? 'ur' : 'en';
    const stop = await Stop.findOne({ slug: req.params.slug, isActive: true }).lean();
    if (!stop) {
      return next(createError(404, 'NOT_FOUND', `Stop '${req.params.slug}' not found`));
    }

    const routes = await Route.find({ _id: { $in: stop.routeIds || [] }, isActive: true })
      .collation({ locale: 'en', numericOrdering: true })
      .select('code slug category categoryName categoryShort fare origin destination stopCount womenOnly')
      .sort({ code: 1 })
      .lean();

    res.json({
      ...stop,
      displayName: lang === 'ur' && stop.nameUr ? stop.nameUr : stop.name,
      routes
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listStops,
  autocompleteStops,
  getStopBySlug
};
