const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const mongoSanitize = require('express-mongo-sanitize');
const pinoHttp = require('pino-http');

const apiRateLimiter = require('./middleware/rateLimit');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const v1Router = require('./routes/v1');

const app = express();

// Trust first reverse proxy (Render/Vercel/Nginx) so rate-limiting uses real client IP
app.set('trust proxy', 1);

// Security, sanitization & performance middleware
app.use(helmet());
app.use(compression());
app.use(express.json());
app.use(mongoSanitize());

if (process.env.NODE_ENV !== 'test') {
  app.use(pinoHttp({ level: process.env.LOG_LEVEL || 'info' }));
}

// CORS with CORS_ORIGIN allow-list
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000,http://127.0.0.1:3000')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const isLocalDevOrigin = (origin) =>
  process.env.NODE_ENV !== 'production' &&
  !process.env.CORS_ORIGIN &&
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

app.use(
  cors({
    origin(origin, callback) {
      if (
        !origin ||
        allowedOrigins.includes('*') ||
        allowedOrigins.includes(origin) ||
        isLocalDevOrigin(origin)
      ) {
        return callback(null, true);
      }
      return callback(new Error(`CORS policy: origin ${origin} not allowed`));
    },
    credentials: true
  })
);

// Rate limiting on /api
app.use('/api', apiRateLimiter);

// API v1
app.use('/api/v1', v1Router);

// Legacy /api routes preserved against live bus_routes collection
app.get('/api/health', (req, res) => {
  const dbConnected = Boolean(app.locals.routesCollection);
  res.status(200).json({
    status: 'ok',
    service: 'manzil-api',
    db: dbConnected ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString()
  });
});

app.get('/api/routes', async (req, res, next) => {
  try {
    const col = app.locals.routesCollection;
    if (!col) return res.status(503).json({ error: 'Database not connected' });
    const routes = await col.find({}).toArray();
    res.json({ count: routes.length, routes });
  } catch (err) {
    next(err);
  }
});

app.get('/api/routes/:slug', async (req, res, next) => {
  try {
    const col = app.locals.routesCollection;
    if (!col) return res.status(503).json({ error: 'Database not connected' });
    const route = await col.findOne({ slug: req.params.slug });
    if (!route) return res.status(404).json({ error: 'Route not found' });
    res.json(route);
  } catch (err) {
    next(err);
  }
});

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
