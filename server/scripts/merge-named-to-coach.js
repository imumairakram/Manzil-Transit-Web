const path = require('path');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = process.env.DB_NAME || 'manzil_db';
const LEGACY_COLLECTION = process.env.COLLECTION_NAME || 'bus_routes';
const V2_COLLECTION = process.env.ROUTES_COLLECTION || 'bus_routes_v2';

async function run() {
  if (!MONGO_URI) {
    console.error('ERROR: MONGO_URI is not defined in server/.env');
    process.exit(1);
  }

  const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 10000 });

  try {
    await client.connect();
    const db = client.db(DB_NAME);

    const v2Col = db.collection(V2_COLLECTION);
    const legacyCol = db.collection(LEGACY_COLLECTION);
    const catCol = db.collection('categories');

    const now = new Date();

    // 1. Merge named_route -> coach in bus_routes_v2
    const v2Res = await v2Col.updateMany(
      { category: 'named_route' },
      {
        $set: {
          category: 'coach',
          categoryName: 'Coach Bus',
          categoryShort: 'Coach',
          updatedAt: now
        }
      }
    );
    console.log(`[${V2_COLLECTION}] Updated named_route -> coach:`, v2Res.modifiedCount);

    // 2. Merge named_route -> coach in legacy bus_routes
    const legacyRes = await legacyCol.updateMany(
      { category: 'named_route' },
      {
        $set: {
          category: 'coach',
          categoryName: 'Coach Bus',
          categoryShort: 'Coach',
          updatedAt: now
        }
      }
    );
    console.log(`[${LEGACY_COLLECTION}] Updated named_route -> coach:`, legacyRes.modifiedCount);

    // 3. Recalculate coach category stats from active v2 routes
    const coachRoutes = await v2Col
      .find({ category: 'coach', isActive: true })
      .project({ fare: 1 })
      .toArray();

    const coachCount = coachRoutes.length;
    const mins = coachRoutes.map((r) => r.fare?.min).filter((n) => typeof n === 'number' && n > 0);
    const maxs = coachRoutes.map((r) => r.fare?.max).filter((n) => typeof n === 'number' && n > 0);
    const minFare = mins.length ? Math.min(...mins) : 30;
    const maxFare = maxs.length ? Math.max(...maxs) : 150;

    await catCol.updateOne(
      { key: 'coach' },
      {
        $set: {
          routeCount: coachCount,
          fareRange: { min: minFare, max: maxFare, currency: 'PKR' },
          updatedAt: now
        }
      }
    );
    console.log(`[categories] Updated coach: routeCount=${coachCount}, fareRange=${minFare}-${maxFare}`);

    // 4. Remove named_route category and adjust sortOrder of 'other'
    const delRes = await catCol.deleteOne({ key: 'named_route' });
    console.log(`[categories] Deleted named_route:`, delRes.deletedCount);

    await catCol.updateOne(
      { key: 'other' },
      { $set: { sortOrder: 8, updatedAt: now } }
    );

    // 5. Final verification summary
    const remainingNamedV2 = await v2Col.countDocuments({ category: 'named_route' });
    const remainingNamedLegacy = await legacyCol.countDocuments({ category: 'named_route' });
    const finalCats = await catCol.find({}).sort({ sortOrder: 1 }).toArray();

    console.log('\n=== VERIFICATION ===');
    console.log(`Remaining named_route in ${V2_COLLECTION}:`, remainingNamedV2);
    console.log(`Remaining named_route in ${LEGACY_COLLECTION}:`, remainingNamedLegacy);
    console.log(`Active categories (${finalCats.length}):`);
    for (const c of finalCats) {
      console.log(`  ${c.sortOrder}. ${c.key} (${c.name}) -> ${c.routeCount} routes | PKR ${c.fareRange?.min}-${c.fareRange?.max}`);
    }
  } finally {
    await client.close();
  }
}

run().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
