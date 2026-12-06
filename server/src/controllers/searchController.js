const { z } = require('zod');
const Stop = require('../models/Stop');
const Route = require('../models/Route');
const Category = require('../models/Category');
const { normalize } = require('../utils/normalize');
const { createError } = require('../middleware/errorHandler');

const searchSchema = z.object({
  q: z.string().trim().min(1, 'q is required'),
  lang: z.enum(['en', 'ur']).optional()
});

async function globalSearch(req, res, next) {
  try {
    const parsed = searchSchema.safeParse(req.query);
    if (!parsed.success) {
      return next(createError(400, 'VALIDATION_ERROR', 'Invalid search query', parsed.error.flatten()));
    }

    const { q, lang } = parsed.data;
    const normQ = normalize(q);
    const escapedRaw = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escapedNorm = normQ.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const [stops, routes, categories] = await Promise.all([
      Stop.find({
        isActive: true,
        $or: [
          { normalized: { $regex: escapedNorm, $options: 'i' } },
          { searchTerms: { $regex: escapedNorm, $options: 'i' } },
          { nameUr: { $regex: escapedRaw, $options: 'i' } }
        ]
      })
        .select('slug name nameUr routeCount')
        .sort({ routeCount: -1 })
        .limit(8)
        .lean(),
      Route.find({
        isActive: true,
        $or: [
          { code: { $regex: escapedRaw, $options: 'i' } },
          { slug: { $regex: escapedRaw, $options: 'i' } }
        ]
      })
        .select('code slug category categoryName fare origin destination stopCount')
        .limit(8)
        .lean(),
      Category.find({
        isActive: true,
        $or: [
          { name: { $regex: escapedRaw, $options: 'i' } },
          { nameUr: { $regex: escapedRaw, $options: 'i' } },
          { key: { $regex: escapedRaw, $options: 'i' } }
        ]
      })
        .select('key name nameUr shortName routeCount')
        .limit(8)
        .lean()
    ]);

    res.json({
      query: q,
      stops: stops.map((s) => ({ ...s, displayName: lang === 'ur' && s.nameUr ? s.nameUr : s.name })),
      routes,
      categories: categories.map((c) => ({ ...c, displayName: lang === 'ur' && c.nameUr ? c.nameUr : c.name }))
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { globalSearch };
