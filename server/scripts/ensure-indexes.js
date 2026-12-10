const path = require('path');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = process.env.DB_NAME || 'manzil_db';

const args = process.argv.slice(2);
const colIdx = args.indexOf('--collection');
const TARGET_ROUTES = colIdx !== -1 && args[colIdx + 1] ? args[colIdx + 1] : 'bus_routes_v2';

async function ensureIndexes() {
  if (!MONGO_URI) {
    console.error('ERROR: MONGO_URI is not defined in server/.env');
    process.exit(1);
  }

  const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 10000 });

  try {
    await client.connect();
    const db = client.db(DB_NAME);

    console.log(`Creating indexes on ${DB_NAME} (routes collection: ${TARGET_ROUTES})...`);

    await db.collection('categories').createIndex({ key: 1 }, { unique: true });
    await db.collection('categories').createIndex({ sortOrder: 1 });

    await db.collection('stops').createIndex({ slug: 1 }, { unique: true });
    await db.collection('stops').createIndex({ normalized: 1 }, { unique: true });
    await db.collection('stops').createIndex({ searchTerms: 1 });
    await db.collection('stops').createIndex({ name: 'text', aliases: 'text' });
    await db.collection('stops').createIndex({ location: '2dsphere' }, { sparse: true });

    await db.collection(TARGET_ROUTES).createIndex({ slug: 1 }, { unique: true });
    await db.collection(TARGET_ROUTES).createIndex({ category: 1, code: 1 }, { unique: true });
    await db.collection(TARGET_ROUTES).createIndex({ stopIds: 1 });
    await db.collection(TARGET_ROUTES).createIndex({ category: 1, isActive: 1 });
    await db.collection(TARGET_ROUTES).createIndex({ womenOnly: 1, isActive: 1 });

    console.log('All indexes created successfully.');
  } catch (err) {
    console.error('Index creation failed:', err.message);
    process.exit(1);
  } finally {
    await client.close();
  }
}

ensureIndexes();
