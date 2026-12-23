const rateLimit = require('express-rate-limit');

const maxPerMin = Number(process.env.PARSE_QUERY_RATE_LIMIT_PER_MIN) || 15;

/**
 * Strict rate limiter dedicated to POST /api/v1/parse-query to protect
 * any configured LLM provider quota and prevent abuse.
 */
const parseQueryRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: maxPerMin,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many natural-language search requests. Please try again in a minute.'
      }
    });
  }
});

module.exports = parseQueryRateLimiter;
