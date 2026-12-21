const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { normalize, normalizeLoose } = require('../src/utils/normalize');
const slugify = require('../src/utils/slugify');

const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = process.env.DB_NAME || 'manzil_db';
const V1_COLLECTION = process.env.COLLECTION_NAME || 'bus_routes';
const V2_COLLECTION = process.env.ROUTES_COLLECTION || 'bus_routes_v2';
const BACKUP_DIR = path.resolve(__dirname, '../backups');
const MARWAT_BACKUP_FILE = path.join(BACKUP_DIR, 'marwat_pre_patch_backup.json');

// Complete ordered road sequence for Marwat Coach (46 stops, Hawksbay Beach -> Qayyumabad)
// Verified Shahrah-e-Faisal eastbound order:
//   Drigh Road Stop -> Natha Khan Bridge -> Colony Gate -> Star Gate -> Airport -> Malir Halt -> Kala Board -> Malir 15
// Verified Korangi Industrial Area / Qayyumabad corridor:
//   Bilal Chorangi -> Veta Chorangi -> Shan Chorangi -> Brooks Chorangi -> Sadiq Jam Bridge -> KPT Interchange -> Qayyumabad
const MARWAT_STOPS = [
  'Hawksbay Beach',
  'Pakistan Marine Academy Maripur',
  'Truck Adda Maripur',
  'PAF Masroor Base',
  'Gulbai',
  'Agra Taj Colony',
  'ICI Bridge',
  'Tower',
  'Paper Market',
  'Bolton Market',
  'Light House',
  'Civil Hospital',
  'Jama Cloth',
  'Burns Road',
  'Amma Tower',
  'Numaish',
  'Khudad Colony',
  'Noorani Kabab House',
  'Allah Wali Chorangi',
  'Nursery',
  'Habib/Fine House',
  'Baloch Colony Pull',
  'Karsaz Mor',
  'Karsaz Market',
  'Drigh Road Stop',
  'Natha Khan Bridge',
  'Colony Gate',
  'Star Gate',
  'Airport',
  'Malir Halt',
  'Kala Board',
  'Malir 15',
  'Malir Nadi',
  'Quaidabad',
  'Dawood Chorangi',
  'Future Colony',
  'Murtaza Chorangi',
  'Jamia DarulUloom',
  'Indus Chorangi',
  'Bilal Chorangi',
  'Veta Chorangi',
  'Shan Chorangi',
  'Brooks Chorangi',
  'Sadiq Jam Bridge',
  'KPT Interchange',
  'Qayyumabad'
];

async function resolveOrCreateStop(stopsCol, allStops, slugSet, stopName) {
  const norm = normalize(stopName);
  const loose = normalizeLoose(stopName);
  const candidateSlug = slugify(stopName);

  // Match canonical stop by normalized name, slug, loose name, or aliases — never create duplicates
  const existing = allStops.find(
    (s) =>
      s.normalized === norm ||
      s.slug === candidateSlug ||
      normalizeLoose(s.name) === loose ||
      (Array.isArray(s.aliases) && s.aliases.some((a) => normalize(a) === norm))
  );

  if (existing) {
    if (existing.isActive === false) {
      await stopsCol.updateOne({ _id: existing._id }, { $set: { isActive: true, updatedAt: new Date() } });
      existing.isActive = true;
    }
    return { doc: existing, created: false };
  }

  const slug = slugify(stopName, slugSet);
  const now = new Date();
  const newDoc = {
    slug,
    name: stopName,
    nameUr: null,
    aliases: [],
    normalized: norm,
    searchTerms: Array.from(new Set([norm, loose].filter(Boolean))),
    routeIds: [],
    routeCount: 0,
    relatedStopIds: [],
    isActive: true,
    createdAt: now,
    updatedAt: now
  };

  const insertRes = await stopsCol.insertOne(newDoc);
  newDoc._id = insertRes.insertedId;
  allStops.push(newDoc);
  return { doc: newDoc, created: true };
}

async function patchMarwatRoute() {
  if (!MONGO_URI) {
    console.error('ERROR: MONGO_URI is not defined in server/.env');
    process.exit(1);
  }

  const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 10000 });

  try {
    await client.connect();
    const db = client.db(DB_NAME);
    console.log(`Connected to MongoDB: ${DB_NAME}`);

    const v1Col = db.collection(V1_COLLECTION);
    const v2Col = db.collection(V2_COLLECTION);
    const stopsCol = db.collection('stops');

    const marwatV1 = await v1Col.findOne({ code: /^marwat$/i, category: 'coach' });
    const marwatV2 = await v2Col.findOne({ code: /^marwat$/i, category: 'coach' });

    if (!marwatV2) {
      throw new Error(`Marwat coach route not found in ${V2_COLLECTION}`);
    }

    // 1. Save dedicated pre-patch JSON backup (preserve original pre-patch state across idempotent re-runs)
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    if (!fs.existsSync(MARWAT_BACKUP_FILE)) {
      const backupPayload = {
        exportedAt: new Date().toISOString(),
        dbName: DB_NAME,
        v1Collection: V1_COLLECTION,
        v2Collection: V2_COLLECTION,
        marwatV1,
        marwatV2
      };
      fs.writeFileSync(MARWAT_BACKUP_FILE, JSON.stringify(backupPayload, null, 2), 'utf8');
      console.log(`Saved Marwat pre-patch backup to ${MARWAT_BACKUP_FILE}`);
    } else {
      console.log(`Pre-patch backup already exists at ${MARWAT_BACKUP_FILE} (preserved)`);
    }

    const prevV2StopIds = new Set((marwatV2.stopIds || []).map((id) => String(id)));
    const prevStopNames = (marwatV2.stops || []).map((s) => s.name);

    // 2. Resolve every stop in the ordered sequence (reusing canonical stops, creating only if truly absent)
    const allStops = await stopsCol.find({}).toArray();
    const slugSet = new Set(allStops.map((s) => s.slug));

    const resolvedStops = [];
    const createdStops = [];

    for (const rawName of MARWAT_STOPS) {
      const { doc, created } = await resolveOrCreateStop(stopsCol, allStops, slugSet, rawName);
      if (created) createdStops.push(doc.name);
      resolvedStops.push(doc);
    }

    // Deduplicate consecutive identical stopIds defensively (preserves contiguous order)
    const uniqueOrderedDocs = [];
    const seenIds = new Set();
    for (const doc of resolvedStops) {
      const key = String(doc._id);
      if (seenIds.has(key)) continue;
      seenIds.add(key);
      uniqueOrderedDocs.push(doc);
    }

    const nextV2Stops = uniqueOrderedDocs.map((doc, idx) => ({
      stopId: doc._id,
      name: doc.name,
      order: idx + 1
    }));
    const nextV2StopIds = uniqueOrderedDocs.map((doc) => doc._id);
    const nextOrigin = { stopId: uniqueOrderedDocs[0]._id, name: uniqueOrderedDocs[0].name };
    const nextDestination = {
      stopId: uniqueOrderedDocs[uniqueOrderedDocs.length - 1]._id,
      name: uniqueOrderedDocs[uniqueOrderedDocs.length - 1].name
    };
    const nextV1StopNames = uniqueOrderedDocs.map((doc) => doc.name);
    const now = new Date();

    // 3. Update active v2 collection (bus_routes_v2)
    await v2Col.updateOne(
      { _id: marwatV2._id },
      {
        $set: {
          origin: nextOrigin,
          destination: nextDestination,
          stops: nextV2Stops,
          stopIds: nextV2StopIds,
          stopCount: nextV2Stops.length,
          updatedAt: now
        }
      }
    );

    // 4. Keep legacy v1 collection (bus_routes) in sync if Marwat exists there
    if (marwatV1) {
      await v1Col.updateOne(
        { _id: marwatV1._id },
        {
          $set: {
            origin: nextV1StopNames[0],
            destination: nextV1StopNames[nextV1StopNames.length - 1],
            stops: nextV1StopNames,
            totalStops: nextV1StopNames.length,
            updatedAt: now
          }
        }
      );
    }

    // 5. Synchronize reverse-references (routeIds & routeCount) on every affected Stop document
    const affectedStopIds = new Set([...prevV2StopIds, ...nextV2StopIds.map((id) => String(id))]);
    let stopsAddedRef = 0;
    let stopsRemovedRef = 0;

    for (const stopIdStr of affectedStopIds) {
      const stopDoc = allStops.find((s) => String(s._id) === stopIdStr);
      if (!stopDoc) continue;

      const shouldInclude = seenIds.has(stopIdStr);
      const existingRouteIdStrs = new Set((stopDoc.routeIds || []).map((id) => String(id)));
      const hadRef = existingRouteIdStrs.has(String(marwatV2._id));

      if (shouldInclude && !hadRef) {
        await stopsCol.updateOne(
          { _id: stopDoc._id },
          { $addToSet: { routeIds: marwatV2._id }, $set: { updatedAt: now } }
        );
        stopsAddedRef += 1;
      } else if (!shouldInclude && hadRef) {
        await stopsCol.updateOne(
          { _id: stopDoc._id },
          { $pull: { routeIds: marwatV2._id }, $set: { updatedAt: now } }
        );
        stopsRemovedRef += 1;
      }

      // Always recompute exact routeCount from active bus_routes_v2 references for idempotency
      const refreshed = await stopsCol.findOne({ _id: stopDoc._id }, { projection: { routeIds: 1 } });
      const exactCount = Array.isArray(refreshed?.routeIds) ? refreshed.routeIds.length : 0;
      await stopsCol.updateOne({ _id: stopDoc._id }, { $set: { routeCount: exactCount } });
    }

    const newlyAddedNames = nextV1StopNames.filter((n) => !prevStopNames.includes(n));
    const removedNames = prevStopNames.filter((n) => !nextV1StopNames.includes(n));

    console.log('\n=== MARWAT ROUTE PATCH SUMMARY ===');
    console.log(`  Route: ${marwatV2.code} (${marwatV2.slug}, category: ${marwatV2.category})`);
    console.log(`  Origin -> Destination: ${nextOrigin.name} -> ${nextDestination.name}`);
    console.log(`  Stops before -> after: ${prevStopNames.length} -> ${nextV2Stops.length}`);
    console.log(`  New Stop docs created: ${createdStops.length}${createdStops.length ? ' (' + createdStops.join(', ') + ')' : ''}`);
    console.log(`  Stops newly linked to Marwat (${newlyAddedNames.length}): ${newlyAddedNames.join(', ') || 'none (already up to date)'}`);
    console.log(`  Stops removed from Marwat (${removedNames.length}): ${removedNames.join(', ') || 'none'}`);
    console.log(`  Stop reverse-refs added: ${stopsAddedRef}, removed: ${stopsRemovedRef}`);
    console.log(`  Collections updated: ${V2_COLLECTION}${marwatV1 ? ', ' + V1_COLLECTION : ''}, stops`);
  } catch (err) {
    console.error('Marwat patch failed:', err.message);
    process.exit(1);
  } finally {
    await client.close();
  }
}

patchMarwatRoute();
