const path = require('path');
const mongoose = require('mongoose');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const app = require('./app');

const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017';
const DB_NAME = process.env.DB_NAME || 'manzil_db';
const COLLECTION_NAME = process.env.COLLECTION_NAME || 'bus_routes';

async function startServer() {
  try {
    await mongoose.connect(MONGO_URI, { dbName: DB_NAME, serverSelectionTimeoutMS: 5000 });

    const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    await client.connect();
    const db = client.db(DB_NAME);
    app.locals.db = db;
    app.locals.routesCollection = db.collection(COLLECTION_NAME);

    console.log(`Connected to MongoDB: ${DB_NAME} (v1: ${process.env.ROUTES_COLLECTION || 'bus_routes_v2'}, legacy: ${COLLECTION_NAME})`);
  } catch (err) {
    console.error('MongoDB connection failed:', err.message);
  }

  app.listen(PORT, () => {
    console.log(`Manzil API server running on http://localhost:${PORT}`);
  });
  const { startKeepAlive } = require('./utils/keepAlive');
  // ...
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`API listening on ${PORT}`);
    startKeepAlive();
  });
}

startServer();
