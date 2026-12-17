const { z } = require('zod');
const Route = require('../models/Route');
const Stop = require('../models/Stop');
const { normalize } = require('../utils/normalize');
const { createError } = require('../middleware/errorHandler');
const { getCached, setCached } = require('../middleware/cache');

const listRoutesSchema = z.object({
  category: z.string().optional(),
  minFare: z.coerce.number().min(0).optional(),
  maxFare: z.coerce.number().min(0).optional(),
  womenOnly: z.enum(['true', 'false']).optional(),
  sort: z.enum(['code', 'fare', 'stops']).optional(),
  q: z.string().trim().max(100).optional(),
  stop: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function compareRoutesNumericThenAlpha(a, b) {
  const codeA = String(a.code || '').trim();
  const codeB = String(b.code || '').trim();
  const numA = codeA.match(/^(\d+)/);
  const numB = codeB.match(/^(\d+)/);

  // 1. Routes starting with a number always come first
  if (numA && !numB) return -1;
  if (!numA && numB) return 1;

  // 2. If both start with a number, sort by leading number ascending, then natural code order
  if (numA && numB) {
    const diff = Number(numA[1]) - Number(numB[1]);
    if (diff !== 0) return diff;
  }

  // 3. Natural A -> Z alphanumeric sort (e.g., A, Abdullah, C-1, D-1, D-11, EV-1, R-1, R-2, R-10)
  return codeA.localeCompare(codeB, 'en', {
    numeric: true,
    sensitivity: 'base'
  });
}

async function listRoutes(req, res, next) {
  try {
    const parsed = listRoutesSchema.safeParse(req.query);
    if (!parsed.success) {
      return next(
        createError(400, 'VALIDATION_ERROR', 'Invalid query parameters', parsed.error.flatten())
      );
    }

    const { category, minFare, maxFare, womenOnly, sort, q, stop, page, limit } = parsed.data;
    const cacheKey = `routes:${JSON.stringify({
      category,
      minFare,
      maxFare,
      womenOnly,
      sort,
      q: q || '',
      stop: stop || '',
      page,
      limit
    })}`;
    const cached = getCached(cacheKey);
    if (cached) return res.json(cached);

    const filter = { isActive: true };

    if (category) filter.category = category;
    if (womenOnly === 'true') filter.womenOnly = true;
    if (womenOnly === 'false') filter.womenOnly = false;
    if (minFare !== undefined) filter['fare.min'] = { $gte: minFare };
    if (maxFare !== undefined) filter['fare.max'] = { $lte: maxFare };

    // Exact stop slug filter (returns every route passing through that stop)
    if (stop) {
      const stopDoc = await Stop.findOne({ slug: stop.toLowerCase(), isActive: true })
        .select('_id')
        .lean();
      if (!stopDoc) {
        const emptyPayload = { total: 0, page, limit, totalPages: 0, routes: [] };
        setCached(cacheKey, emptyPayload, 60 * 1000);
        return res.json(emptyPayload);
      }
      filter.stopIds = stopDoc._id;
    } else if (q && q.length > 0) {
      // Full stop-aware & alias-aware search across all stops + route metadata
      const normQ = normalize(q);
      const rawRegex = new RegExp(escapeRegex(q), 'i');
      const normRegex = normQ ? new RegExp(escapeRegex(normQ), 'i') : rawRegex;

      const matchedStops = await Stop.find({
        isActive: true,
        $or: [
          { normalized: normRegex },
          { searchTerms: normRegex },
          { name: rawRegex },
          { aliases: rawRegex },
          { nameUr: rawRegex }
        ]
      })
        .select('_id')
        .limit(100)
        .lean();

      const matchedStopIds = matchedStops.map((s) => s._id);
      const orClauses = [
        { code: rawRegex },
        { 'origin.name': rawRegex },
        { 'destination.name': rawRegex },
        { 'stops.name': rawRegex },
        { categoryName: rawRegex }
      ];
      if (matchedStopIds.length > 0) {
        orClauses.unshift({ stopIds: { $in: matchedStopIds } });
      }
      filter.$or = orClauses;
    }

    const skip = (page - 1) * limit;
    let total = 0;
    let routes = [];

    if (!sort || sort === 'code') {
      // Order numeric-leading route codes first (e.g. 4-L, 7 Star, 9-C, 16, 20), then A -> Z naturally
      const allMatched = await Route.find(filter).lean();
      allMatched.sort(compareRoutesNumericThenAlpha);
      total = allMatched.length;
      routes = allMatched.slice(skip, skip + limit);
    } else {
      const sortObj =
        sort === 'fare' ? { 'fare.min': 1, code: 1 } : { stopCount: 1, code: 1 };
      [total, routes] = await Promise.all([
        Route.countDocuments(filter),
        Route.find(filter)
          .collation({ locale: 'en', numericOrdering: true })
          .sort(sortObj)
          .skip(skip)
          .limit(limit)
          .lean()
      ]);
    }

    const payload = {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      routes
    };
    setCached(cacheKey, payload, 60 * 1000);
    res.json(payload);
  } catch (err) {
    next(err);
  }
}

async function getRouteBySlug(req, res, next) {
  try {
    const route = await Route.findOne({ slug: req.params.slug, isActive: true }).lean();
    if (!route) {
      return next(createError(404, 'NOT_FOUND', `Route '${req.params.slug}' not found`));
    }
    res.json(route);
  } catch (err) {
    next(err);
  }
}

module.exports = { listRoutes, getRouteBySlug };
