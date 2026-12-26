/**
 * Creates the `route_reports` collection and required indexes for
 * Community-Verified Routes. Dry-run by default; pass `--apply` to execute.
 *
 * Uses admin MONGO_URI from server/.env. Prints only the MongoDB host, never credentials.
 * IMPORTANT: The UNIQUE index on `clientDayKey` MUST exist before production writes are enabled.
 *
 * Usage:
 *   node server/scripts/ensure-route-reports-index.js          # dry-run preview
 *   node server/scripts/ensure-route-reports-index.js --apply  # create collection + indexes
 */
const path = require('path');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = process.env.ROUTE_REPORTS_DB_NAME || process.env.DB_NAME || 'manzil_db';
const COLLECTION_NAME = process.env.ROUTE_REPORTS_COLLECTION || 'route_reports';

function safeHostFromUri(uri) {
  try {
    const parsed = new URL(uri);
    return parsed.host || '(unknown host)';
  } catch {
    return '(invalid URI)';
  }
}

async function main() {
  const apply = process.argv.includes('--apply');

  if (!MONGO_URI) {
    console.error('ERROR: MONGO_URI is not set in server/.env');
    process.exit(1);
  }

  console.log(`Target MongoDB host: ${safeHostFromUri(MONGO_URI)}`);
  console.log(`Database: ${DB_NAME}`);
  console.log(`Collection: ${COLLECTION_NAME}`);
  console.log(`Mode: ${apply ? 'APPLY' : 'DRY-RUN (no changes will be made)'}`);
  console.log('\nPlanned operations:');
  console.log(`  1. Create collection "${COLLECTION_NAME}" if missing.`);
  console.log('  2. Create UNIQUE index: { clientDayKey: 1 }  (name: uniq_client_day_key)');
  console.log(
    '  3. Create index: { routeSlug: 1, status: 1, type: 1, createdAt: -1 }  (name: idx_route_status_type_created)'
  );
  console.log('  4. Create index: { status: 1, createdAt: -1 }  (name: idx_status_created)');

  if (!apply) {
    console.log('\nDry-run complete. Re-run with --apply to execute these operations.');
    return;
  }

  const client = new MongoClient(MONGO_URI, {
    serverSelectionTimeoutMS: 10000,
    appName: 'manzil-route-reports-admin'
  });

  try {
    await client.connect();
    const db = client.db(DB_NAME);

    const existing = await db.listCollections({ name: COLLECTION_NAME }).toArray();
    if (existing.length === 0) {
      await db.createCollection(COLLECTION_NAME);
      console.log(`Created collection "${COLLECTION_NAME}".`);
    } else {
      console.log(`Collection "${COLLECTION_NAME}" already exists.`);
    }

    const col = db.collection(COLLECTION_NAME);
    await col.createIndex(
      { clientDayKey: 1 },
      { unique: true, name: 'uniq_client_day_key' }
    );
    await col.createIndex(
      { routeSlug: 1, status: 1, type: 1, createdAt: -1 },
      { name: 'idx_route_status_type_created' }
    );
    await col.createIndex(
      { status: 1, createdAt: -1 },
      { name: 'idx_status_created' }
    );

    console.log('All route_reports indexes created successfully.');
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error('Failed:', err.name || 'Error', err.code ?? '');
  process.exit(1);
});
