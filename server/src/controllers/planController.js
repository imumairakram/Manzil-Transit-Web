const { z } = require('zod');
const { planJourney } = require('../services/planner');
const { createError } = require('../middleware/errorHandler');

const planSchema = z.object({
  from: z.string().trim().min(1, 'from is required'),
  to: z.string().trim().min(1, 'to is required'),
  womenOnly: z.enum(['true', 'false']).optional(),
  sort: z.enum(['fare', 'stops']).optional(),
  maxTransfers: z.coerce.number().int().min(0).max(2).optional(),
  includeTransfers: z.enum(['0', '1', 'true', 'false']).optional(),
  openAt: z.string().optional() // accepted and ignored (no hours data)
});

async function planRoute(req, res, next) {
  try {
    const parsed = planSchema.safeParse(req.query);
    if (!parsed.success) {
      return next(createError(400, 'VALIDATION_ERROR', 'Invalid plan parameters', parsed.error.flatten()));
    }

    const { from, to, womenOnly, sort, maxTransfers, includeTransfers } = parsed.data;
    const result = await planJourney({
      from,
      to,
      womenOnly: womenOnly === 'true',
      sort: sort || 'stops',
      maxTransfers: maxTransfers ?? 2,
      includeTransfers: includeTransfers === '1' || includeTransfers === 'true'
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = { planRoute };
