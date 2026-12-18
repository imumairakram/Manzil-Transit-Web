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
const BACKUP_FILE = path.join(BACKUP_DIR, 'd11_pre_patch_backup.json');

// Updated ordered stop sequence for Mini Bus D-11 (37 stops):
// Starts from Brooks Chorangi (instead of Qayyumabad / KPT Interchange) -> Itihad Town
const D11_STOPS = [
  'Brooks Chorangi',
  'Chamra Chorangi',
  'Veta Chorangi',
  'Bilal Chorangi',
  'Sharafi Goth',
  'Mills Area',
  'Mansehra Colony',
  'Dawood Chorangi',
  'Quaidabad',
  'Malir 15',
  'Kala Board',
  'Malir Halt',
  'Airport',
  'Star Gate',
  'Colony Gate',
  'Natha Khan Bridge',
  'Drigh Road Stop',
  'PAF Base Faisal',
  'Laal Kothi',
  'Karsaz',
  'National Stadium',
  'Hasan Square',
  'Ghareebabad',
  'Liaqatabad 10',
  'No.4',
  'Petrol Pump',
  'Nazimabad 2',
  'Habib Bank',
  'Valika',
  'Site Police Station',
  'College Mor',
  'Labour Square',
  'Rasheedabad',
  '19-D',
  'Nayi Abadi 8,9',
  'Khaibar Chowk',
  'Itihad Town'
];

async function resolveOrCreateStop(stopsCol, allStops, slugSet, stopName) {
  const norm = normalize(stopName);
  const loose = normalizeLoose(stopName);
  const candidateSlug = slugify(stopName);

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

async function patchD11Route() {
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

    const d11V1 = await v1Col.findOne({ code: /^d-?11$/i });
    const d11V2 = await v2Col.findOne({ slug: 'd-11' });

    if (!d11V2) {
      throw new Error(`D-11 route not found in ${V2_COLLECTION}`);
    }

    // 1. Pre-patch JSON backup (preserved on idempotent re-runs)
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    if (!fs.existsSync(BACKUP_FILE)) {
      fs.writeFileSync(
        BACKUP_FILE,
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            dbName: DB_NAME,
            v1Collection: V1_COLLECTION,
            v2Collection: V2_COLLECTION,
            d11V1,
            d11V2
          },
          null,
          2
        ),
        'utf8'
      );
      console.log(`Saved D-11 pre-patch backup to ${BACKUP_FILE}`);
    } else {
      console.log(`Pre-patch backup already exists at ${BACKUP_FILE} (preserved)`);
    }

    const prevV2StopIds = new Set((d11V2.stopIds || []).map((id) => String(id)));
    const prevStopNames = (d11V2.stops || []).map((s) => s.name);

    const allStops = await stopsCol.find({}).toArray();
    const slugSet = new Set(allStops.map((s) => s.slug));

    // Ensure "Brooks Chowrangi" alias exists on canonical Brooks Chorangi stop
    const brooksStop = allStops.find((s) => s.slug === 'brooks-chorangi');
    if (brooksStop) {
      const aliases = Array.isArray(brooksStop.aliases) ? [...brooksStop.aliases] : [];
      if (!aliases.some((a) => a.toLowerCase() === 'brooks chowrangi')) {
        aliases.push('Brooks Chowrangi');
        await stopsCol.updateOne(
          { _id: brooksStop._id },
          { $set: { aliases, updatedAt: new Date() } }
        );
        brooksStop.aliases = aliases;
      }
    }

    // 2. Resolve every stop in D-11's updated sequence
    const resolvedStops = [];
    for (const rawName of D11_STOPS) {
      const { doc } = await resolveOrCreateStop(stopsCol, allStops, slugSet, rawName);
      resolvedStops.push(doc);
    }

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

    const unchanged =
      prevStopNames.length === nextV1StopNames.length &&
      prevStopNames.every((n, i) => n === nextV1StopNames[i]);

    if (!unchanged) {
      // 3. Update active v2 collection (bus_routes_v2)
      await v2Col.updateOne(
        { _id: d11V2._id },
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

      // 4. Sync legacy v1 collection (bus_routes) if D-11 exists there
      if (d11V1) {
        await v1Col.updateOne(
          { _id: d11V1._id },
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
    }

    // 5. Synchronize reverse-references (routeIds & routeCount) on all affected Stop docs
    const affectedStopIds = new Set([...prevV2StopIds, ...nextV2StopIds.map((id) => String(id))]);
    let stopsAddedRef = 0;
    let stopsRemovedRef = 0;

    for (const stopIdStr of affectedStopIds) {
      const stopDoc = allStops.find((s) => String(s._id) === stopIdStr);
      if (!stopDoc) continue;

      const shouldInclude = seenIds.has(stopIdStr);
      const existingRouteIdStrs = new Set((stopDoc.routeIds || []).map((id) => String(id)));
      const hadRef = existingRouteIdStrs.has(String(d11V2._id));

      if (shouldInclude && !hadRef) {
        await stopsCol.updateOne(
          { _id: stopDoc._id },
          { $addToSet: { routeIds: d11V2._id }, $set: { updatedAt: now } }
        );
        stopsAddedRef += 1;
      } else if (!shouldInclude && hadRef) {
        await stopsCol.updateOne(
          { _id: stopDoc._id },
          { $pull: { routeIds: d11V2._id }, $set: { updatedAt: now } }
        );
        stopsRemovedRef += 1;
      }

      const refreshed = await stopsCol.findOne({ _id: stopDoc._id }, { projection: { routeIds: 1 } });
      const exactCount = Array.isArray(refreshed?.routeIds) ? refreshed.routeIds.length : 0;
      await stopsCol.updateOne({ _id: stopDoc._id }, { $set: { routeCount: exactCount } });
    }

    console.log('\n=== D-11 ROUTE PATCH SUMMARY ===');
    console.log(`  Route: ${d11V2.code} (${d11V2.slug}, category: ${d11V2.category})`);
    console.log(`  Origin before -> after: ${d11V2.origin?.name} -> ${nextOrigin.name}`);
    console.log(`  Stops before -> after: ${prevStopNames.length} -> ${nextV2Stops.length}`);
    console.log(`  Modified route doc: ${unchanged ? '0 (already up to date)' : '1'}`);
    console.log(`  Stop reverse-refs added: ${stopsAddedRef}, removed: ${stopsRemovedRef}`);
    console.log(`  Collections synced: ${V2_COLLECTION}${d11V1 ? ', ' + V1_COLLECTION : ''}, stops`);
  } catch (err) {
    console.error('D-11 patch failed:', err.message);
    process.exit(1);
  } finally {
    await client.close();
  }
}

patchD11Route();
