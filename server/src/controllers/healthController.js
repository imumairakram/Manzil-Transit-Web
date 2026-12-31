const mongoose = require('mongoose');

function getHealth(req, res) {
  const mongooseConnected = mongoose.connection.readyState === 1;
  const legacyConnected = Boolean(req.app.locals.routesCollection);
  res.status(200).json({
    status: 'ok',
    service: 'manzil-api',
    db: mongooseConnected || legacyConnected ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString()
  });
}

module.exports = { getHealth };
