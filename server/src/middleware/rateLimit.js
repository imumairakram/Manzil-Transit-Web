const rateLimit = require('express-rate-limit');

const limitPerMin = Number(process.env.RATE_LIMIT_PER_MIN) || 300;

const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: limitPerMin,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests, please try again later.'
      }
    });
  }
});

module.exports = apiRateLimiter;
