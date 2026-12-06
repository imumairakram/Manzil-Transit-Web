const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = process.env.DB_NAME || 'manzil_db';
const MERGE_MAP_FILE = path.resolve(__dirname, 'data/stop-merge-map.json');
const APPLY = process.argv.includes('--apply');

async function linkRelatedStops() {
  if (!MONGO_URI) {
    console.error('ERROR: MONGO_URI is not defined in server/.env');
    process.exit(1);
  }
  if (!fs.existsSync(MERGE_MAP_FILE)) {
    console.error(`ERROR: ${MERGE_MAP_FILE} not found.`);
    process.exit(1);
  }

  const mergeMap = JSON.parse(fs.readFileSync(MERGE_MAP_FILE, 'utf8'));
  const mergeGroups = (mergeMap.groups || []).filter((g) => g.suggestion === 'merge');

  const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 10000 });

  try {
    await client.connect();
    const db = client.db(DB_NAME);
    const stopsCol = db.collection('stops');

    let linkedStopsCount = 0;
    let groupsProcessed = 0;

    for (const grp of mergeGroups) {
      const variants = grp.variants || [];
      if (variants.length < 2) continue;

      const docs = await stopsCol.find({ name: { $in: variants } }).toArray();
      if (docs.length < 2) continue;

      groupsProcessed += 1;
      for (const doc of docs) {
        const otherIds = docs
          .filter((d) => String(d._id) !== String(doc._id))
          .map((d) => d._id);

        if (APPLY) {
          await stopsCol.updateOne(
            { _id: doc._id },
            { $set: { relatedStopIds: otherIds, updatedAt: new Date() } }
          );
        }
        linkedStopsCount += 1;
      }
    }

    console.log(
      `link-related-stops (${APPLY ? 'APPLY' : 'DRY-RUN'}): ${groupsProcessed} merge groups, ${linkedStopsCount} stops linked.`
    );
  } catch (err) {
    console.error('link-related-stops failed:', err.message);
    process.exit(1);
  } finally {
    await client.close();
  }
}

linkRelatedStops();
