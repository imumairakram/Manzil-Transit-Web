const path = require('path');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = process.env.WAITLIST_DB_NAME || process.env.DB_NAME || 'manzil_db';
const COLLECTION_NAME = process.env.WAITLIST_COLLECTION || 'launch_subscribers';
const APPLY = process.argv.includes('--apply');

function getSafeMongoHost(uri) {
  if (!uri) return '(not set)';
  try {
    const parsed = new URL(uri);
    return parsed.host || '(unknown host)';
  } catch {
    const match = String(uri).match(/^mongodb(?:\+srv)?:\/\/(?:[^@]+@)?([^/?]+)/i);
    return match && match[1] ? match[1] : '(invalid URI)';
  }
}

async function ensureWaitlistIndex() {
  const safeHost = getSafeMongoHost(MONGO_URI);

  if (!APPLY) {
    console.log('[DRY RUN] No changes will be written to MongoDB.');
    console.log(`Target host:       ${safeHost}`);
    console.log(`Target database:   ${DB_NAME}`);
    console.log(`Target collection: ${COLLECTION_NAME}`);
    console.log('Planned operations:');
    console.log(`  1. Create collection "${COLLECTION_NAME}" if it does not exist.`);
    console.log(
      `  2. Create UNIQUE index { emailNormalized: 1 } (name: "emailNormalized_unique") on "${COLLECTION_NAME}".`
    );
    console.log(
      `  3. Create index { createdAt: 1 } (name: "createdAt_asc") on "${COLLECTION_NAME}".`
    );
    console.log('Re-run with --apply to execute these changes.');
    return;
  }

  if (!MONGO_URI) {
    console.error('ERROR: MONGO_URI is not defined in server/.env');
    process.exit(1);
  }

  const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 10000 });

  try {
    await client.connect();
    console.log(`Connected to MongoDB host: ${safeHost}`);

    const db = client.db(DB_NAME);
    const existing = await db.listCollections({ name: COLLECTION_NAME }).toArray();

    if (existing.length === 0) {
      await db.createCollection(COLLECTION_NAME);
      console.log(`Created collection: ${DB_NAME}.${COLLECTION_NAME}`);
    } else {
      console.log(`Collection already exists: ${DB_NAME}.${COLLECTION_NAME}`);
    }

    const collection = db.collection(COLLECTION_NAME);

    const uniqueIndexName = await collection.createIndex(
      { emailNormalized: 1 },
      { unique: true, name: 'emailNormalized_unique' }
    );
    console.log(`Ensured unique index: ${uniqueIndexName}`);

    const createdAtIndexName = await collection.createIndex(
      { createdAt: 1 },
      { name: 'createdAt_asc' }
    );
    console.log(`Ensured index: ${createdAtIndexName}`);

    console.log('Waitlist collection and indexes are ready.');
  } catch (err) {
    console.error('Failed to ensure waitlist indexes:', err.name || 'Error', err.code ?? '');
    process.exit(1);
  } finally {
    await client.close();
  }
}

ensureWaitlistIndex();
