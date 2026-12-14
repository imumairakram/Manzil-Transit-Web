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
const BACKUP_FILE = path.join(BACKUP_DIR, 'corridors_batch_pre_patch_backup.json');

// 1. Canonical duplicate stop consolidations & alias guarantees
const STOP_MERGES = [
  {
    canonicalSlug: 'chamra-chorangi',
    sourceSlug: 'shan-chorangi',
    aliases: ['Shan Chorangi', 'Shan Chowrangi', 'Chamra Chowrangi'],
    v1Matchers: [/^shan\s+ch(?:o|ow|au)rangi$/i]
  },
  {
    canonicalSlug: 'korangi-crossing',
    sourceSlug: 'crossing',
    aliases: ['Crossing', 'Korangi Crossing Road'],
    v1Matchers: [/^crossing$/i]
  },
  {
    canonicalSlug: 'natha-khan-bridge',
    sourceSlug: 'natha-khan',
    aliases: ['Natha Khan', 'Nata Khan Bridge'],
    v1Matchers: [/^nath?a\s+khan$/i]
  },
  {
    canonicalSlug: 'nipa-chorangi',
    sourceSlug: 'nipa',
    aliases: ['NIPA', 'NIPA Chowrangi'],
    v1Matchers: [/^nipa$/i]
  },
  {
    canonicalSlug: 'al-asif-square',
    sourceSlug: 'al-asif',
    aliases: ['Al Asif', 'Al-Asif'],
    v1Matchers: [/^al[\s-]+asif$/i]
  },
  {
    canonicalSlug: 'national-stadium',
    sourceSlug: 'national-cricket-stadium',
    aliases: ['National Cricket Stadium'],
    v1Matchers: [/^national\s+cricket\s+stadium$/i]
  },
  {
    canonicalSlug: '5-star-chorangi',
    sourceSlug: 'five-star-chorangi',
    aliases: ['Five Star Chorangi', 'Five Star Chowrangi'],
    v1Matchers: [/^five\s+star\s+ch(?:o|ow|au)rangi$/i]
  },
  {
    canonicalSlug: 'numaish',
    sourceSlug: 'numaish-chorangi',
    aliases: ['Numaish Chorangi', 'Numaish Chowrangi'],
    v1Matchers: [/^numaish\s+ch(?:o|ow|au)rangi$/i]
  },
  {
    canonicalSlug: 'hospital-chorangi',
    sourceSlug: null,
    aliases: ['Hospital Chowrangi'],
    v1Matchers: []
  },
  {
    // Reuse canonical University Road stop 'Urdu College' for Federal/Fedral Urdu University
    canonicalSlug: 'urdu-college',
    sourceSlug: null,
    aliases: ['Federal Urdu University', 'Fedral Urdu University'],
    v1Matchers: []
  }
];

// 2. Corridor intermediate stop insertions (applied after canonical stop merges)
// Each operation is declarative & idempotent:
//   - replaceSpan: replaces [fromSlug .. toSlug] inclusive with `replacementSlugs`
//   - insertBetween: ensures `insertSlugs` appear in order between `fromSlug` and `toSlug`
const ROUTE_PATCHES = [
  // --- Corridor 1: Korangi Industrial Area & Landhi Road ---
  {
    routeSlug: 'd-11',
    ops: [
      {
        type: 'replaceSpan',
        fromSlug: 'qayyumabad',
        toSlug: 'sharafi-goth',
        replacementSlugs: [
          'qayyumabad',
          'kpt-interchange',
          'chamra-chorangi',
          'veta-chorangi',
          'bilal-chorangi',
          'sharafi-goth'
        ]
      },
      // Also Shahrah-e-Faisal corridor on D-11
      {
        type: 'insertBetween',
        fromSlug: 'drigh-road-stop',
        toSlug: 'karsaz',
        insertSlugs: ['paf-base-faisal', 'laal-kothi']
      }
    ]
  },
  {
    routeSlug: 'bilal',
    ops: [
      {
        type: 'insertBetween',
        fromSlug: 'chamra-chorangi',
        toSlug: 'mansehra-colony',
        insertSlugs: ['veta-chorangi', 'bilal-chorangi', 'singer-chorangi']
      }
    ]
  },
  {
    routeSlug: 'mashriq',
    ops: [
      {
        type: 'insertBetween',
        fromSlug: 'singer-chorangi',
        toSlug: 'chamra-chorangi',
        insertSlugs: ['bilal-chorangi', 'veta-chorangi']
      }
    ]
  },
  {
    routeSlug: 'new-afridi',
    ops: [
      {
        type: 'insertBetween',
        fromSlug: 'bilal-chorangi',
        toSlug: 'chamra-chorangi',
        insertSlugs: ['veta-chorangi']
      }
    ]
  },
  {
    routeSlug: 'c-1',
    ops: [
      {
        type: 'insertBetween',
        fromSlug: 'qayyumabad',
        toSlug: 'godam-chorangi',
        insertSlugs: ['kpt-interchange']
      }
    ]
  },
  {
    routeSlug: 'h',
    ops: [
      {
        type: 'insertBetween',
        fromSlug: 'qayyumabad',
        toSlug: 'korangi-crossing',
        insertSlugs: ['kpt-interchange']
      }
    ]
  },
  {
    routeSlug: 'abdullah',
    ops: [
      {
        type: 'insertBetween',
        fromSlug: 'qayyumabad',
        toSlug: 'korangi-crossing',
        insertSlugs: ['kpt-interchange']
      }
    ]
  },

  // --- Corridor 2: Shahrah-e-Faisal ---
  {
    routeSlug: 'muslim',
    ops: [
      {
        type: 'insertBetween',
        fromSlug: 'malir-15',
        toSlug: 'malir-halt',
        insertSlugs: ['kala-board']
      },
      {
        type: 'insertBetween',
        fromSlug: 'airport',
        toSlug: 'drigh-road-stop',
        insertSlugs: ['star-gate', 'colony-gate', 'natha-khan-bridge']
      },
      {
        type: 'insertBetween',
        fromSlug: 'nursery',
        toSlug: 'gora-qabristan',
        insertSlugs: ['ftc']
      }
    ]
  },
  {
    routeSlug: '7-star',
    ops: [
      {
        type: 'insertBetween',
        fromSlug: 'natha-khan-bridge',
        toSlug: 'airport',
        insertSlugs: ['colony-gate', 'star-gate']
      },
      {
        type: 'insertBetween',
        fromSlug: 'airport',
        toSlug: 'kala-board',
        insertSlugs: ['malir-halt']
      }
    ]
  },
  {
    routeSlug: 'd-1',
    ops: [
      {
        type: 'insertBetween',
        fromSlug: 'drigh-road-stop',
        toSlug: 'karsaz',
        insertSlugs: ['paf-base-faisal', 'laal-kothi']
      }
    ]
  },
  {
    routeSlug: 'w-18',
    ops: [
      {
        type: 'insertBetween',
        fromSlug: 'natha-khan-bridge',
        toSlug: 'star-gate',
        insertSlugs: ['colony-gate']
      }
    ]
  },

  // --- Corridor 3: University Road & Rashid Minhas Road ---
  {
    routeSlug: 'r-3',
    ops: [
      {
        type: 'insertBetween',
        fromSlug: 'essa-nagri',
        toSlug: 'civic-centre',
        insertSlugs: ['hasan-square']
      }
    ]
  },
  {
    routeSlug: 'pink-r3',
    ops: [
      {
        type: 'insertBetween',
        fromSlug: 'essa-nagri',
        toSlug: 'civic-centre',
        insertSlugs: ['hasan-square']
      }
    ]
  },
  {
    routeSlug: 'gulistan',
    ops: [
      {
        type: 'insertBetween',
        fromSlug: 'nipa-chorangi',
        toSlug: 'hasan-square',
        insertSlugs: ['urdu-college']
      },
      {
        type: 'insertBetween',
        fromSlug: 'hasan-square',
        toSlug: 'new-town',
        insertSlugs: ['askari-park']
      },
      {
        type: 'insertBetween',
        fromSlug: 'jail-chorangi',
        toSlug: 'numaish',
        insertSlugs: ['guru-mandir']
      },
      // Also Corridor 4: MA Jinnah Road expansion
      {
        type: 'insertBetween',
        fromSlug: 'ma-jinnah-road',
        toSlug: 'tower',
        insertSlugs: ['jama-cloth', 'light-house', 'city-court', 'bolton-market']
      }
    ]
  },
  {
    routeSlug: 'g-19',
    ops: [
      {
        type: 'insertBetween',
        fromSlug: 'nipa-chorangi',
        toSlug: 'aladeen',
        insertSlugs: ['gulshan-chorangi']
      }
    ]
  },

  // --- Corridor 4: MA Jinnah Road & Saddar ---
  {
    routeSlug: 'r-1',
    ops: [
      {
        type: 'insertBetween',
        fromSlug: 'fawwara-chowk',
        toSlug: 'arts-council',
        insertSlugs: ['zainab-market', 'governor-house', 'press-club']
      }
    ]
  },
  {
    routeSlug: 'r-9',
    ops: [
      {
        type: 'insertBetween',
        fromSlug: 'fawwara-chowk',
        toSlug: 'arts-council',
        insertSlugs: ['zainab-market', 'governor-house', 'press-club']
      }
    ]
  },
  {
    routeSlug: 'khan',
    ops: [
      {
        type: 'insertBetween',
        fromSlug: 'ma-jinnah-road',
        toSlug: 'tower',
        insertSlugs: ['jama-cloth', 'light-house', 'city-court', 'bolton-market']
      }
    ]
  }
];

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

function sameStringArray(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function sameIdSet(a, b) {
  const setA = new Set((a || []).map(String));
  const setB = new Set((b || []).map(String));
  if (setA.size !== setB.size) return false;
  for (const id of setA) {
    if (!setB.has(id)) return false;
  }
  return true;
}

function dedupeRouteStops(stops) {
  const seen = new Set();
  const out = [];
  for (const st of stops) {
    const key = String(st.stopId);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      stopId: st.stopId,
      name: st.name,
      order: out.length + 1
    });
  }
  return out;
}

function applyRouteOps(currentStops, ops, stopBySlug) {
  let seq = currentStops.map((s) => ({ stopId: s.stopId, name: s.name }));

  for (const op of ops) {
    const fromStop = stopBySlug.get(op.fromSlug);
    const toStop = stopBySlug.get(op.toSlug);
    if (!fromStop) throw new Error(`Anchor stop not found: ${op.fromSlug}`);
    if (!toStop) throw new Error(`Anchor stop not found: ${op.toSlug}`);

    const fromIdx = seq.findIndex((s) => String(s.stopId) === String(fromStop._id));
    const toIdx = seq.findIndex((s) => String(s.stopId) === String(toStop._id));
    if (fromIdx === -1 || toIdx === -1) {
      throw new Error(`Anchors [${op.fromSlug}, ${op.toSlug}] not found in sequence`);
    }
    if (fromIdx >= toIdx) {
      throw new Error(`Anchor order invalid: ${op.fromSlug}(${fromIdx}) >= ${op.toSlug}(${toIdx})`);
    }

    if (op.type === 'replaceSpan') {
      const replacementDocs = op.replacementSlugs.map((sl) => {
        const doc = stopBySlug.get(sl);
        if (!doc) throw new Error(`Replacement stop not found: ${sl}`);
        return { stopId: doc._id, name: doc.name };
      });
      seq = [...seq.slice(0, fromIdx), ...replacementDocs, ...seq.slice(toIdx + 1)];
    } else if (op.type === 'insertBetween') {
      const insertDocs = op.insertSlugs.map((sl) => {
        const doc = stopBySlug.get(sl);
        if (!doc) throw new Error(`Insert stop not found: ${sl}`);
        return { stopId: doc._id, name: doc.name };
      });

      // Check if all insertStops already appear in exact order between fromIdx and toIdx
      const between = seq.slice(fromIdx + 1, toIdx);
      let cursor = 0;
      for (const st of between) {
        if (cursor < insertDocs.length && String(st.stopId) === String(insertDocs[cursor].stopId)) {
          cursor += 1;
        }
      }
      if (cursor === insertDocs.length) {
        continue; // Already present in exact order -> idempotent no-op
      }

      // Preserve any unrelated existing stops between anchors while inserting missing ones cleanly
      const insertIdSet = new Set(insertDocs.map((d) => String(d.stopId)));
      const existingNonInserted = between.filter((st) => !insertIdSet.has(String(st.stopId)));
      seq = [
        ...seq.slice(0, fromIdx + 1),
        ...insertDocs,
        ...existingNonInserted,
        ...seq.slice(toIdx)
      ];
    }
  }

  return dedupeRouteStops(seq);
}

async function runPatch() {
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
    const now = new Date();

    // 1. Pre-patch JSON backup (preserved on subsequent idempotent runs)
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    if (!fs.existsSync(BACKUP_FILE)) {
      const [allStopsSnapshot, allV2Snapshot, allV1Snapshot] = await Promise.all([
        stopsCol.find({}).toArray(),
        v2Col.find({}).toArray(),
        v1Col.find({}).toArray()
      ]);
      const backupPayload = {
        exportedAt: now.toISOString(),
        dbName: DB_NAME,
        counts: {
          stops: allStopsSnapshot.length,
          bus_routes_v2: allV2Snapshot.length,
          bus_routes: allV1Snapshot.length
        },
        stops: allStopsSnapshot,
        bus_routes_v2: allV2Snapshot,
        bus_routes: allV1Snapshot
      };
      fs.writeFileSync(BACKUP_FILE, JSON.stringify(backupPayload, null, 2), 'utf8');
      console.log(`Saved full pre-patch backup to ${BACKUP_FILE}`);
    } else {
      console.log(`Pre-patch backup already exists at ${BACKUP_FILE} (preserved)`);
    }

    const stats = {
      stopsMerged: 0,
      stopMetadataUpdated: 0,
      relatedRefsUpdated: 0,
      mergeV2RoutesUpdated: 0,
      mergeV1RoutesUpdated: 0,
      corridorV2RoutesUpdated: 0,
      corridorV1RoutesUpdated: 0,
      stopReverseRefsSynced: 0
    };
    const affectedStopIdStrs = new Set();

    // 2. Merge duplicate stops & ensure canonical aliases/searchTerms
    for (const cfg of STOP_MERGES) {
      const canonical = await stopsCol.findOne({ slug: cfg.canonicalSlug });
      if (!canonical) {
        throw new Error(`Canonical stop '${cfg.canonicalSlug}' not found`);
      }

      const source = cfg.sourceSlug ? await stopsCol.findOne({ slug: cfg.sourceSlug }) : null;
      affectedStopIdStrs.add(String(canonical._id));

      // 2a. Migrate v2 routes referencing source -> canonical
      if (source) {
        const affectedV2 = await v2Col
          .find({
            $or: [
              { stopIds: source._id },
              { 'stops.stopId': source._id },
              { 'origin.stopId': source._id },
              { 'destination.stopId': source._id }
            ]
          })
          .toArray();

        for (const route of affectedV2) {
          const remapped = dedupeRouteStops(
            (route.stops || []).map((st) =>
              String(st.stopId) === String(source._id)
                ? { stopId: canonical._id, name: canonical.name }
                : { stopId: st.stopId, name: st.name }
            )
          );
          const nextStopIds = remapped.map((s) => s.stopId);
          const nextOrigin =
            route.origin && String(route.origin.stopId) === String(source._id)
              ? { stopId: canonical._id, name: canonical.name }
              : route.origin;
          const nextDest =
            route.destination && String(route.destination.stopId) === String(source._id)
              ? { stopId: canonical._id, name: canonical.name }
              : route.destination;

          await v2Col.updateOne(
            { _id: route._id },
            {
              $set: {
                stops: remapped,
                stopIds: nextStopIds,
                stopCount: remapped.length,
                origin: nextOrigin,
                destination: nextDest,
                updatedAt: now
              }
            }
          );
          stats.mergeV2RoutesUpdated += 1;
        }

        // 2b. Re-point relatedStopIds referencing source._id across all stops
        const relHolders = await stopsCol.find({ relatedStopIds: source._id }).toArray();
        for (const holder of relHolders) {
          const nextRelMap = new Map();
          for (const rid of holder.relatedStopIds || []) {
            const mappedId = String(rid) === String(source._id) ? canonical._id : rid;
            if (String(mappedId) === String(holder._id)) continue; // never self-reference
            nextRelMap.set(String(mappedId), mappedId);
          }
          const nextRel = Array.from(nextRelMap.values());
          if (!sameIdSet(holder.relatedStopIds, nextRel)) {
            await stopsCol.updateOne(
              { _id: holder._id },
              { $set: { relatedStopIds: nextRel, updatedAt: now } }
            );
            stats.relatedRefsUpdated += 1;
          }
        }
      }

      // 2c. Migrate legacy v1 routes matching source stop strings
      if (cfg.v1Matchers && cfg.v1Matchers.length > 0) {
        const affectedV1 = await v1Col
          .find({
            $or: cfg.v1Matchers.flatMap((rx) => [{ stops: rx }, { origin: rx }, { destination: rx }])
          })
          .toArray();

        for (const route of affectedV1) {
          const matchesAny = (val) => cfg.v1Matchers.some((rx) => rx.test(String(val || '').trim()));
          const nextStops = [];
          const seen = new Set();
          for (const stName of route.stops || []) {
            const replaced = matchesAny(stName) ? canonical.name : stName;
            const key = String(replaced || '').trim().toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            nextStops.push(replaced);
          }
          const nextOrigin = matchesAny(route.origin) ? canonical.name : route.origin;
          const nextDest = matchesAny(route.destination) ? canonical.name : route.destination;

          const changed =
            !sameStringArray(route.stops || [], nextStops) ||
            route.origin !== nextOrigin ||
            route.destination !== nextDest ||
            route.totalStops !== nextStops.length;

          if (changed) {
            await v1Col.updateOne(
              { _id: route._id },
              {
                $set: {
                  stops: nextStops,
                  totalStops: nextStops.length,
                  origin: nextOrigin,
                  destination: nextDest,
                  updatedAt: now
                }
              }
            );
            stats.mergeV1RoutesUpdated += 1;
          }
        }
      }

      // 2d. Merge aliases, searchTerms, relatedStopIds, and location onto canonical stop (only write on diff)
      const freshCanonical = await stopsCol.findOne({ _id: canonical._id });
      const nextAliases = dedupeStrings([
        ...(freshCanonical.aliases || []),
        ...(source?.aliases || []),
        ...(cfg.aliases || [])
      ]).filter((a) => a.toLowerCase() !== freshCanonical.name.toLowerCase());

      const nextSearchTerms = Array.from(
        new Set(
          [
            normalize(freshCanonical.name),
            ...(freshCanonical.searchTerms || []).map((t) => normalize(t)),
            ...(source?.searchTerms || []).map((t) => normalize(t)),
            ...nextAliases.map((a) => normalize(a))
          ].filter(Boolean)
        )
      );

      const nextRelMap = new Map();
      for (const rid of [...(freshCanonical.relatedStopIds || []), ...(source?.relatedStopIds || [])]) {
        const key = String(rid);
        if (key === String(freshCanonical._id)) continue;
        if (source && key === String(source._id)) continue;
        nextRelMap.set(key, rid);
      }
      const nextRelIds = Array.from(nextRelMap.values());

      const updateFields = {};
      if (!sameStringArray(freshCanonical.aliases || [], nextAliases)) updateFields.aliases = nextAliases;
      if (!sameStringArray(freshCanonical.searchTerms || [], nextSearchTerms)) {
        updateFields.searchTerms = nextSearchTerms;
      }
      if (!sameIdSet(freshCanonical.relatedStopIds || [], nextRelIds)) {
        updateFields.relatedStopIds = nextRelIds;
      }
      if (freshCanonical.isActive !== true) updateFields.isActive = true;
      if (!freshCanonical.location && source?.location) {
        updateFields.location = source.location;
        if (source.locationSource) updateFields.locationSource = source.locationSource;
        if (source.locationConfidence) updateFields.locationConfidence = source.locationConfidence;
      }

      if (Object.keys(updateFields).length > 0) {
        updateFields.updatedAt = now;
        await stopsCol.updateOne({ _id: freshCanonical._id }, { $set: updateFields });
        stats.stopMetadataUpdated += 1;
      }

      // 2e. Hard-delete obsolete duplicate source stop once zero routes reference it
      if (source) {
        const remaining = await v2Col.countDocuments({
          $or: [{ stopIds: source._id }, { 'stops.stopId': source._id }]
        });
        if (remaining > 0) {
          throw new Error(`Cannot delete '${source.slug}': ${remaining} route(s) still reference it`);
        }
        await stopsCol.deleteOne({ _id: source._id });
        stats.stopsMerged += 1;
        console.log(`  Merged duplicate stop: ${source.slug} ("${source.name}") -> ${canonical.slug} ("${canonical.name}")`);
      }
    }

    // 3. Patch intermediate stops across all corridor routes
    const allStops = await stopsCol.find({}).toArray();
    const stopBySlug = new Map(allStops.map((s) => [s.slug, s]));
    const updatedRouteSummaries = [];

    for (const patch of ROUTE_PATCHES) {
      const routeV2 = await v2Col.findOne({ slug: patch.routeSlug });
      if (!routeV2) {
        throw new Error(`Target route '${patch.routeSlug}' not found in ${V2_COLLECTION}`);
      }

      const prevStops = routeV2.stops || [];
      const nextStops = applyRouteOps(prevStops, patch.ops, stopBySlug);
      const prevIds = prevStops.map((s) => String(s.stopId));
      const nextIds = nextStops.map((s) => String(s.stopId));
      const prevNames = prevStops.map((s) => s.name);
      const nextNames = nextStops.map((s) => s.name);

      const v2Changed =
        !sameStringArray(prevIds, nextIds) ||
        !sameStringArray(prevNames, nextNames) ||
        routeV2.stopCount !== nextStops.length;

      if (v2Changed) {
        const nextStopIds = nextStops.map((s) => s.stopId);
        const nextOrigin = { stopId: nextStops[0].stopId, name: nextStops[0].name };
        const nextDest = {
          stopId: nextStops[nextStops.length - 1].stopId,
          name: nextStops[nextStops.length - 1].name
        };

        await v2Col.updateOne(
          { _id: routeV2._id },
          {
            $set: {
              origin: nextOrigin,
              destination: nextDest,
              stops: nextStops,
              stopIds: nextStopIds,
              stopCount: nextStops.length,
              updatedAt: now
            }
          }
        );
        stats.corridorV2RoutesUpdated += 1;

        for (const idStr of [...prevIds, ...nextIds]) affectedStopIdStrs.add(idStr);

        const added = nextNames.filter((n) => !prevNames.includes(n));
        updatedRouteSummaries.push(
          `  [${routeV2.slug}] ${routeV2.code}: ${prevStops.length} -> ${nextStops.length} stops${added.length ? ' (+ ' + added.join(', ') + ')' : ' (reordered)'}`
        );
      }

      // Sync legacy bus_routes document
      const routeV1 = await v1Col.findOne({ slug: patch.routeSlug });
      if (routeV1) {
        const v1Changed =
          !sameStringArray(routeV1.stops || [], nextNames) ||
          routeV1.totalStops !== nextNames.length ||
          routeV1.origin !== nextNames[0] ||
          routeV1.destination !== nextNames[nextNames.length - 1];

        if (v1Changed) {
          await v1Col.updateOne(
            { _id: routeV1._id },
            {
              $set: {
                origin: nextNames[0],
                destination: nextNames[nextNames.length - 1],
                stops: nextNames,
                totalStops: nextNames.length,
                updatedAt: now
              }
            }
          );
          stats.corridorV1RoutesUpdated += 1;
        }
      }
    }

    // 4. Synchronize exact reverse-references (routeIds & routeCount) on all affected stops (and verify all stops)
    const allCurrentRoutes = await v2Col.find({}).project({ _id: 1, stopIds: 1 }).toArray();
    const routeIdsByStop = new Map();
    for (const r of allCurrentRoutes) {
      for (const sid of r.stopIds || []) {
        const key = String(sid);
        if (!routeIdsByStop.has(key)) routeIdsByStop.set(key, []);
        routeIdsByStop.get(key).push(r._id);
      }
    }

    const latestStops = await stopsCol
      .find({})
      .project({ _id: 1, slug: 1, routeIds: 1, routeCount: 1 })
      .toArray();

    for (const st of latestStops) {
      const expectedIds = routeIdsByStop.get(String(st._id)) || [];
      const expectedCount = expectedIds.length;
      if (!sameIdSet(st.routeIds || [], expectedIds) || st.routeCount !== expectedCount) {
        await stopsCol.updateOne(
          { _id: st._id },
          { $set: { routeIds: expectedIds, routeCount: expectedCount, updatedAt: now } }
        );
        stats.stopReverseRefsSynced += 1;
      }
    }

    const totalModifications =
      stats.stopsMerged +
      stats.stopMetadataUpdated +
      stats.relatedRefsUpdated +
      stats.mergeV2RoutesUpdated +
      stats.mergeV1RoutesUpdated +
      stats.corridorV2RoutesUpdated +
      stats.corridorV1RoutesUpdated +
      stats.stopReverseRefsSynced;

    console.log('\n=== CORRIDOR BATCH PATCH SUMMARY ===');
    if (updatedRouteSummaries.length > 0) {
      console.log('Patched routes:');
      updatedRouteSummaries.forEach((line) => console.log(line));
    }
    console.log(`  Duplicate stops merged & deleted: ${stats.stopsMerged}`);
    console.log(`  Canonical stop metadata updated: ${stats.stopMetadataUpdated}`);
    console.log(`  Related stop references re-pointed: ${stats.relatedRefsUpdated}`);
    console.log(`  Routes updated from stop merges (${V2_COLLECTION} / ${V1_COLLECTION}): ${stats.mergeV2RoutesUpdated} / ${stats.mergeV1RoutesUpdated}`);
    console.log(`  Routes updated with corridor stops (${V2_COLLECTION} / ${V1_COLLECTION}): ${stats.corridorV2RoutesUpdated} / ${stats.corridorV1RoutesUpdated}`);
    console.log(`  Stop reverse-refs synced (routeIds/routeCount): ${stats.stopReverseRefsSynced}`);
    console.log(`  Total modifications: ${totalModifications}`);
  } catch (err) {
    console.error('Corridor batch patch failed:', err.message);
    process.exit(1);
  } finally {
    await client.close();
  }
}

runPatch();
