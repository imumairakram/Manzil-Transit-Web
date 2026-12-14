const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { normalize } = require('../src/utils/normalize');

const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = process.env.DB_NAME || 'manzil_db';
const V1_COLLECTION = process.env.COLLECTION_NAME || 'bus_routes';
const V2_COLLECTION = process.env.ROUTES_COLLECTION || 'bus_routes_v2';
const BACKUP_DIR = path.resolve(__dirname, '../backups');
const BACKUP_FILE = path.join(BACKUP_DIR, 'shan_chamra_pre_merge_backup.json');

const CANONICAL_SLUG = 'chamra-chorangi';
const SOURCE_SLUG = 'shan-chorangi';
const REQUIRED_ALIASES = ['Shan Chorangi', 'Shan Chowrangi', 'Chamra Chowrangi'];
const SHAN_STOP_REGEX = /^shan\s+ch(?:o|ow|au)rangi$/i;

function dedupeStrings(arr) {
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const clean = String(item || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

async function mergeShanIntoChamra() {
  if (!MONGO_URI) {
    console.error('ERROR: MONGO_URI is not defined in server/.env');
    process.exit(1);
  }

  const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 10000 });

  try {
    await client.connect();
    const db = client.db(DB_NAME);
    console.log(`Connected to MongoDB: ${DB_NAME}`);

    const stopsCol = db.collection('stops');
    const v2Col = db.collection(V2_COLLECTION);
    const v1Col = db.collection(V1_COLLECTION);

    const canonicalStop = await stopsCol.findOne({ slug: CANONICAL_SLUG });
    if (!canonicalStop) {
      throw new Error(`Canonical stop '${CANONICAL_SLUG}' not found in stops collection`);
    }

    const sourceStop = await stopsCol.findOne({ slug: SOURCE_SLUG });
    const now = new Date();

    // Find affected routes in both collections
    const affectedV2Routes = sourceStop
      ? await v2Col
          .find({
            $or: [
              { stopIds: sourceStop._id },
              { 'stops.stopId': sourceStop._id },
              { 'origin.stopId': sourceStop._id },
              { 'destination.stopId': sourceStop._id }
            ]
          })
          .toArray()
      : [];

    const affectedV1Routes = await v1Col
      .find({
        $or: [
          { stops: SHAN_STOP_REGEX },
          { origin: SHAN_STOP_REGEX },
          { destination: SHAN_STOP_REGEX }
        ]
      })
      .toArray();

    // 1. Pre-merge JSON backup (preserved on subsequent idempotent runs)
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    if (!fs.existsSync(BACKUP_FILE)) {
      const allBackupV2 = await v2Col
        .find({
          stopIds: {
            $in: sourceStop ? [canonicalStop._id, sourceStop._id] : [canonicalStop._id]
          }
        })
        .toArray();
      const backupPayload = {
        exportedAt: now.toISOString(),
        dbName: DB_NAME,
        canonicalStop,
        sourceStop,
        affectedV2Routes: allBackupV2,
        affectedV1Routes
      };
      fs.writeFileSync(BACKUP_FILE, JSON.stringify(backupPayload, null, 2), 'utf8');
      console.log(`Saved pre-merge backup to ${BACKUP_FILE}`);
    } else {
      console.log(`Pre-merge backup already exists at ${BACKUP_FILE} (preserved)`);
    }

    // 2. Migrate bus_routes_v2 references from sourceStop._id -> canonicalStop._id
    const migratedV2Codes = [];
    if (sourceStop) {
      for (const route of affectedV2Routes) {
        const mappedStops = [];
        const seenStopIds = new Set();

        for (const st of route.stops || []) {
          const isSource = String(st.stopId) === String(sourceStop._id);
          const nextStopId = isSource ? canonicalStop._id : st.stopId;
          const nextName = isSource ? canonicalStop.name : st.name;
          const key = String(nextStopId);

          // Avoid duplicate stop if a route somehow already contained both stops
          if (seenStopIds.has(key)) continue;
          seenStopIds.add(key);
          mappedStops.push({
            stopId: nextStopId,
            name: nextName,
            order: mappedStops.length + 1
          });
        }

        const nextStopIds = mappedStops.map((s) => s.stopId);
        const nextOrigin =
          route.origin && String(route.origin.stopId) === String(sourceStop._id)
            ? { stopId: canonicalStop._id, name: canonicalStop.name }
            : route.origin;
        const nextDestination =
          route.destination && String(route.destination.stopId) === String(sourceStop._id)
            ? { stopId: canonicalStop._id, name: canonicalStop.name }
            : route.destination;

        await v2Col.updateOne(
          { _id: route._id },
          {
            $set: {
              stops: mappedStops,
              stopIds: nextStopIds,
              stopCount: mappedStops.length,
              origin: nextOrigin,
              destination: nextDestination,
              updatedAt: now
            }
          }
        );
        migratedV2Codes.push(`${route.code} (${route.slug})`);
      }
    }

    // 3. Migrate legacy bus_routes string arrays
    const migratedV1Codes = [];
    for (const route of affectedV1Routes) {
      const nextStops = [];
      const seenNames = new Set();

      for (const stopName of route.stops || []) {
        const replaced = SHAN_STOP_REGEX.test(String(stopName || '').trim())
          ? canonicalStop.name
          : stopName;
        const key = String(replaced || '').trim().toLowerCase();
        if (seenNames.has(key)) continue;
        seenNames.add(key);
        nextStops.push(replaced);
      }

      const nextOrigin = SHAN_STOP_REGEX.test(String(route.origin || '').trim())
        ? canonicalStop.name
        : route.origin;
      const nextDestination = SHAN_STOP_REGEX.test(String(route.destination || '').trim())
        ? canonicalStop.name
        : route.destination;

      await v1Col.updateOne(
        { _id: route._id },
        {
          $set: {
            stops: nextStops,
            totalStops: nextStops.length,
            origin: nextOrigin,
            destination: nextDestination,
            updatedAt: now
          }
        }
      );
      migratedV1Codes.push(`${route.code} (${route.slug})`);
    }

    // 4. Clean up any relatedStopIds references to sourceStop._id across stops
    let relatedRefsCleaned = 0;
    if (sourceStop) {
      const pullRes = await stopsCol.updateMany(
        { relatedStopIds: sourceStop._id },
        { $pull: { relatedStopIds: sourceStop._id }, $set: { updatedAt: now } }
      );
      relatedRefsCleaned = pullRes.modifiedCount || 0;
    }

    // 5. Recompute canonical stop aliases, searchTerms, routeIds, and routeCount
    const mergedAliases = dedupeStrings([
      ...(canonicalStop.aliases || []),
      ...(sourceStop?.aliases || []),
      ...REQUIRED_ALIASES
    ]).filter((a) => a.toLowerCase() !== canonicalStop.name.toLowerCase());

    const mergedSearchTerms = Array.from(
      new Set(
        [
          normalize(canonicalStop.name),
          ...(canonicalStop.searchTerms || []).map((t) => normalize(t)),
          ...(sourceStop?.searchTerms || []).map((t) => normalize(t)),
          ...mergedAliases.map((a) => normalize(a))
        ].filter(Boolean)
      )
    );

    const activeRoutesForCanonical = await v2Col
      .find({ stopIds: canonicalStop._id })
      .project({ _id: 1, code: 1, slug: 1 })
      .toArray();

    const nextRouteIds = activeRoutesForCanonical.map((r) => r._id);
    const nextRouteCount = nextRouteIds.length;

    const mergedRelatedIdsMap = new Map();
    for (const id of [...(canonicalStop.relatedStopIds || []), ...(sourceStop?.relatedStopIds || [])]) {
      const key = String(id);
      if (key === String(canonicalStop._id)) continue;
      if (sourceStop && key === String(sourceStop._id)) continue;
      mergedRelatedIdsMap.set(key, id);
    }

    const canonicalUpdate = {
      aliases: mergedAliases,
      searchTerms: mergedSearchTerms,
      routeIds: nextRouteIds,
      routeCount: nextRouteCount,
      relatedStopIds: Array.from(mergedRelatedIdsMap.values()),
      isActive: true,
      updatedAt: now
    };

    // Preserve location from sourceStop if canonicalStop lacked coordinates
    if (!canonicalStop.location && sourceStop?.location) {
      canonicalUpdate.location = sourceStop.location;
      if (sourceStop.locationSource) canonicalUpdate.locationSource = sourceStop.locationSource;
      if (sourceStop.locationConfidence) canonicalUpdate.locationConfidence = sourceStop.locationConfidence;
    }

    await stopsCol.updateOne({ _id: canonicalStop._id }, { $set: canonicalUpdate });

    // 6. Hard-delete the duplicate source stop once zero routes reference it
    let deletedSourceStop = false;
    if (sourceStop) {
      const remainingRefs = await v2Col.countDocuments({
        $or: [{ stopIds: sourceStop._id }, { 'stops.stopId': sourceStop._id }]
      });
      if (remainingRefs > 0) {
        throw new Error(`Refusing to delete '${SOURCE_SLUG}': ${remainingRefs} route(s) still reference it`);
      }
      const delRes = await stopsCol.deleteOne({ _id: sourceStop._id });
      deletedSourceStop = delRes.deletedCount === 1;
    }

    console.log('\n=== SHAN / CHAMRA STOP MERGE SUMMARY ===');
    console.log(`  Canonical stop: ${canonicalStop.name} (slug: ${canonicalStop.slug})`);
    console.log(`  Aliases: ${JSON.stringify(mergedAliases)}`);
    console.log(`  Search terms: ${JSON.stringify(mergedSearchTerms)}`);
    console.log(
      `  Routes migrated (${V2_COLLECTION}): ${migratedV2Codes.length}${migratedV2Codes.length ? ' -> ' + migratedV2Codes.join(', ') : ' (already up to date)'}`
    );
    console.log(
      `  Routes migrated (${V1_COLLECTION}): ${migratedV1Codes.length}${migratedV1Codes.length ? ' -> ' + migratedV1Codes.join(', ') : ' (already up to date)'}`
    );
    console.log(`  Related stop references cleaned: ${relatedRefsCleaned}`);
    console.log(
      `  Canonical routeCount: ${canonicalStop.routeCount} -> ${nextRouteCount} (${activeRoutesForCanonical.map((r) => r.code).join(', ')})`
    );
    console.log(
      `  Source stop '${SOURCE_SLUG}': ${deletedSourceStop ? 'DELETED' : sourceStop ? 'NOT DELETED' : 'already removed (idempotent)'}`
    );
  } catch (err) {
    console.error('Stop merge failed:', err.message);
    process.exit(1);
  } finally {
    await client.close();
  }
}

mergeShanIntoChamra();
