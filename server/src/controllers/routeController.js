const { z } = require('zod');
const Route = require('../models/Route');
const { createError } = require('../middleware/errorHandler');

const listRoutesSchema = z.object({
  category: z.string().optional(),
  minFare: z.coerce.number().min(0).optional(),
  maxFare: z.coerce.number().min(0).optional(),
  womenOnly: z.enum(['true', 'false']).optional(),
  sort: z.enum(['code', 'fare', 'stops']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

async function listRoutes(req, res, next) {
  try {
    const parsed = listRoutesSchema.safeParse(req.query);
    if (!parsed.success) {
      return next(createError(400, 'VALIDATION_ERROR', 'Invalid query parameters', parsed.error.flatten()));
    }

    const { category, minFare, maxFare, womenOnly, sort, page, limit } = parsed.data;
    const filter = { isActive: true };

    if (category) filter.category = category;
    if (womenOnly === 'true') filter.womenOnly = true;
    if (womenOnly === 'false') filter.womenOnly = false;
    if (minFare !== undefined) filter['fare.min'] = { $gte: minFare };
    if (maxFare !== undefined) filter['fare.max'] = { $lte: maxFare };

    let sortObj = { code: 1 };
    if (sort === 'fare') sortObj = { 'fare.min': 1, code: 1 };
    else if (sort === 'stops') sortObj = { stopCount: 1, code: 1 };

    const skip = (page - 1) * limit;
    const [total, routes] = await Promise.all([
      Route.countDocuments(filter),
      Route.find(filter).sort(sortObj).skip(skip).limit(limit).lean()
    ]);

    res.json({
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      routes
    });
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
