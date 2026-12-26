/**
 * Safe, idempotent merge of verified active route/stop additions from
 * https://smta.gos.pk/route-map (Ref #: KHI-MAP-08) into MongoDB.
 *
 * Scope: red_bus, pink_bus, ev_bus, double_decker ONLY (ACTIVE routes only).
 * Does NOT touch brt, mini_bus, coach, other, fares, Urdu names, or coordinates.
 * Keeps dual red_bus + pink_bus entries for R-1, R-2, R-3, R-9, R-10.
 *
 * Usage:
 *   node scripts/sync-smta-routes.js           # DRY-RUN (read-only)
 *   node scripts/sync-smta-routes.js --apply   # Saves backup, then applies merge
 */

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
const BACKUP_FILE = path.join(BACKUP_DIR, 'smta_sync_pre_patch_backup.json');
const APPLY = process.argv.includes('--apply');

const SMTA_META_BY_CODE = {
  'R-1': { url: 'https://smta.gos.pk/routes/1', distanceKm: 31, busType: '12 M / 9m Pink' },
  'R-2': { url: 'https://smta.gos.pk/routes/2', distanceKm: 31, busType: '12 M / 9m Pink' },
  'R-3': { url: 'https://smta.gos.pk/routes/3', distanceKm: 32, busType: '12 M / 9m Pink' },
  'R-4': { url: 'https://smta.gos.pk/routes/4', distanceKm: 26, busType: '12 M' },
  'R-8': { url: 'https://smta.gos.pk/routes/8', distanceKm: 17, busType: '12 M' },
  'R-9': { url: 'https://smta.gos.pk/routes/9', distanceKm: 48, busType: '12 M / 9m Pink' },
  'R-10': { url: 'https://smta.gos.pk/routes/10', distanceKm: 30, busType: '9 M / 9m Pink' },
  'R-11': { url: 'https://smta.gos.pk/routes/11', distanceKm: 21, busType: '9 M' },
  'R-12': { url: 'https://smta.gos.pk/routes/12', distanceKm: 36, busType: '12 M' },
  'R-13': { url: 'https://smta.gos.pk/routes/13', distanceKm: 19, busType: '12 M' },
  'R-14': { url: 'https://smta.gos.pk/routes/14', distanceKm: 29, busType: '12 M / 9 M' },
  'EV-1': { url: 'https://smta.gos.pk/routes/15', distanceKm: 41, busType: '12 M' },
  'EV-2': { url: 'https://smta.gos.pk/routes/16', distanceKm: 44, busType: '12 M' },
  'EV-3': { url: 'https://smta.gos.pk/routes/17', distanceKm: 23, busType: '9 M' },
  'EV-4': { url: 'https://smta.gos.pk/routes/18', distanceKm: 58, busType: '12 M' },
  'EV-5': { url: 'https://smta.gos.pk/routes/19', distanceKm: 48, busType: '12 M' },
  DD01: { url: 'https://smta.gos.pk/routes/27', distanceKm: 24, busType: '12 M' }
};

// Conservative, verified aliases on existing canonical stops
const STOP_ALIASES_TO_ADD = {
  pidc: ['PICD'],
  'itihad-town': ['Ittehad Town'],
  'khayaban-e-itihad': ['Khayaban-e-Ittehad']
};

// Safe stop replacements / insertions per route slug
// Every inserted stop is verified against SMTA active HTML pages & Karachi corridor order.
const ROUTE_PATCHES = {
  'r-11': {
    replace: [{ fromSlug: 'picd', toSlug: 'pidc', toName: 'PIDC' }]
  },
  'r-8': {
    insertAfter: [
      { afterSlug: 'yousuf-goth', stops: [{ slug: 'saeedabad', name: 'Saeedabad' }] },
      {
        afterSlug: 'baldia',
        stops: [{ slug: 'itihad-town', name: 'Itihad Town' }, { name: 'Moach Goth' }]
      }
    ]
  },
  'r-13': {
    insertAfter: [
      {
        afterSlug: 'mauripur',
        stops: [
          { slug: 'pakistan-marine-academy-maripur', name: 'Pakistan Marine Academy Maripur' },
          { slug: 'truck-adda-maripur', name: 'Truck Adda Maripur' }
        ]
      }
    ]
  },
  'r-12': {
    insertAfter: [{ afterSlug: 'dawood-chorangi', stops: [{ name: '89 Chowrangi' }] }]
  },
  'r-10': {
    insertAfter: [
      { afterSlug: 'clock-tower-dha', stops: [{ slug: 'khayaban-e-itihad', name: 'Khayaban-e-Itihad' }] },
      { afterSlug: 'rahat-park', stops: [{ slug: 'akhtar-colony', name: 'Akhtar Colony' }] }
    ]
  },
  'pink-r10': {
    insertAfter: [
      { afterSlug: 'clock-tower-dha', stops: [{ slug: 'khayaban-e-itihad', name: 'Khayaban-e-Itihad' }] },
      { afterSlug: 'rahat-park', stops: [{ slug: 'akhtar-colony', name: 'Akhtar Colony' }] }
    ]
  },
  'r-3': {
    insertAfter: [
      { afterSlug: 'ftc', stops: [{ slug: 'kala-pul', name: 'Kala Pul' }] },
      { afterSlug: 'korangi-road', stops: [{ slug: 'akhtar-colony', name: 'Akhtar Colony' }] }
    ]
  },
  'pink-r3': {
    insertAfter: [
      { afterSlug: 'ftc', stops: [{ slug: 'kala-pul', name: 'Kala Pul' }] },
      { afterSlug: 'korangi-road', stops: [{ slug: 'akhtar-colony', name: 'Akhtar Colony' }] }
    ]
  },
  'ev-1': {
    insertAfter: [
      { afterSlug: 'cmh-malir-cantt', stops: [{ name: 'Cantt Bazar' }] },
      { afterSlug: 'ftc', stops: [{ slug: 'kala-pul', name: 'Kala Pul' }] },
      { afterSlug: 'korangi-road', stops: [{ slug: 'akhtar-colony', name: 'Akhtar Colony' }] },
      { afterSlug: 'masjid-e-ayesha', stops: [{ slug: 'khayaban-e-itihad', name: 'Khayaban-e-Ittehad' }] }
    ]
  },
  'ev-5': {
    insertAfter: [{ afterSlug: 'dha-city', stops: [{ name: 'Kathore' }] }]
  },
  dd01: {
    insertAfter: [{ afterSlug: 'model-colony', stops: [{ name: 'Model Colony Pathak' }] }]
  }
};

function findStopDoc(allStops, spec) {
  if (spec.slug) {
    const bySlug = allStops.find((s) => s.slug === spec.slug);
    if (bySlug) return bySlug;
  }
  const norm = normalize(spec.name);
  const loose = normalizeLoose(spec.name);
  const candidateSlug = slugify(spec.name);
  return (
    allStops.find(
      (s) =>
        s.normalized === norm ||
        s.slug === candidateSlug ||
        normalizeLoose(s.name) === loose ||
        (Array.isArray(s.aliases) && s.aliases.some((a) => normalize(a) === norm))
    ) || null
  );
}

async function main() {
  if (!MONGO_URI) {
    console.error('ERROR: MONGO_URI is not defined in server/.env');
    process.exit(1);
  }

  const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 10000 });

  try {
    await client.connect();
    const db = client.db(DB_NAME);
    const v2Col = db.collection(V2_COLLECTION);
    const v1Col = db.collection(V1_COLLECTION);
    const stopsCol = db.collection('stops');

    const targetCategories = ['red_bus', 'pink_bus', 'ev_bus', 'double_decker'];
    const targetRoutes = await v2Col
      .find({ category: { $in: targetCategories } })
      .sort({ category: 1, code: 1 })
      .toArray();
    const allStops = await stopsCol.find({}).toArray();
    const stopsById = new Map(allStops.map((s) => [String(s._id), s]));
    const slugSet = new Set(allStops.map((s) => s.slug));

    console.log(`=== SMTA SAFE MERGE (${APPLY ? 'APPLY' : 'DRY-RUN'}) ===`);
    console.log(`Target routes in ${DB_NAME}.${V2_COLLECTION}: ${targetRoutes.length}\n`);

    if (APPLY) {
      fs.mkdirSync(BACKUP_DIR, { recursive: true });
      if (!fs.existsSync(BACKUP_FILE)) {
        const targetSlugs = targetRoutes.map((r) => r.slug);
        const v1Targets = await v1Col.find({ slug: { $in: targetSlugs } }).toArray();
        const affectedStopIds = new Set();
        for (const r of targetRoutes) {
          for (const id of r.stopIds || []) affectedStopIds.add(String(id));
        }
        const relevantStops = allStops.filter(
          (s) =>
            affectedStopIds.has(String(s._id)) ||
            STOP_ALIASES_TO_ADD[s.slug] ||
            s.slug === 'picd'
        );
        fs.writeFileSync(
          BACKUP_FILE,
          JSON.stringify(
            {
              exportedAt: new Date().toISOString(),
              dbName: DB_NAME,
              v2Collection: V2_COLLECTION,
              v1Collection: V1_COLLECTION,
              targetRoutes,
              v1Targets,
              relevantStops
            },
            null,
            2
          ),
          'utf8'
        );
        console.log(`Saved pre-patch backup to ${BACKUP_FILE}\n`);
      } else {
        console.log(`Pre-patch backup already exists at ${BACKUP_FILE} (preserved)\n`);
      }
    }

    const now = new Date();
    const createdStops = [];
    const newAliasesApplied = [];
    let routesModified = 0;
    const touchedStopIds = new Set();

    // 1. Add safe aliases to canonical stops
    for (const [slug, aliasList] of Object.entries(STOP_ALIASES_TO_ADD)) {
      const stopDoc = allStops.find((s) => s.slug === slug);
      if (!stopDoc) {
        console.log(`[WARN] Alias target stop not found: ${slug}`);
        continue;
      }
      const existing = Array.isArray(stopDoc.aliases) ? [...stopDoc.aliases] : [];
      const existingLower = new Set(existing.map((a) => a.toLowerCase()));
      const added = aliasList.filter((a) => !existingLower.has(a.toLowerCase()));
      if (added.length > 0) {
        const nextAliases = [...existing, ...added];
        const nextSearchTerms = Array.from(
          new Set([
            ...(Array.isArray(stopDoc.searchTerms) ? stopDoc.searchTerms : []),
            ...added.map((a) => normalize(a)),
            ...added.map((a) => normalizeLoose(a))
          ].filter(Boolean))
        );
        newAliasesApplied.push(`${stopDoc.name} [${slug}] += [${added.join(', ')}]`);
        if (APPLY) {
          await stopsCol.updateOne(
            { _id: stopDoc._id },
            { $set: { aliases: nextAliases, searchTerms: nextSearchTerms, updatedAt: now } }
          );
          stopDoc.aliases = nextAliases;
          stopDoc.searchTerms = nextSearchTerms;
        }
      }
    }

    async function ensureStop(spec) {
      const found = findStopDoc(allStops, spec);
      if (found) {
        if (found.isActive === false && APPLY) {
          await stopsCol.updateOne({ _id: found._id }, { $set: { isActive: true, updatedAt: now } });
          found.isActive = true;
        }
        return found;
      }

      const newSlug = slugify(spec.name, slugSet);
      slugSet.add(newSlug);
      const norm = normalize(spec.name);
      const loose = normalizeLoose(spec.name);
      const placeholder = {
        _id: `DRYRUN:${newSlug}`,
        slug: newSlug,
        name: spec.name,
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

      if (APPLY) {
        const toInsert = { ...placeholder };
        delete toInsert._id;
        const res = await stopsCol.insertOne(toInsert);
        placeholder._id = res.insertedId;
      }

      allStops.push(placeholder);
      stopsById.set(String(placeholder._id), placeholder);
      createdStops.push(`${placeholder.name} [${placeholder.slug}]`);
      return placeholder;
    }

    // 2. Patch routes
    for (const route of targetRoutes) {
      const patch = ROUTE_PATCHES[route.slug];
      const smtaMeta = SMTA_META_BY_CODE[route.code] || null;
      const originalStops = (route.stops || []).map((s) => stopsById.get(String(s.stopId))).filter(Boolean);
      const prevIds = new Set(originalStops.map((s) => String(s._id)));
      const prevNames = originalStops.map((s) => s.name);
      const changes = [];

      let nextStops = [...originalStops];

      if (patch?.replace) {
        for (const rep of patch.replace) {
          const idx = nextStops.findIndex((s) => s.slug === rep.fromSlug);
          if (idx !== -1) {
            const targetDoc = await ensureStop({ slug: rep.toSlug, name: rep.toName });
            const oldDoc = nextStops[idx];
            if (oldDoc.slug !== targetDoc.slug) {
              nextStops[idx] = targetDoc;
              changes.push(`replace: ${oldDoc.name} -> ${targetDoc.name}`);
            }
          }
        }
      }

      if (patch?.insertAfter) {
        for (const ins of patch.insertAfter) {
          const anchorIdx = nextStops.findIndex((s) => s.slug === ins.afterSlug);
          if (anchorIdx === -1) {
            changes.push(`[SKIP] anchor not found: ${ins.afterSlug}`);
            continue;
          }
          const toInsertDocs = [];
          for (const spec of ins.stops) {
            const doc = await ensureStop(spec);
            const alreadyPresent = nextStops.some((s) => s.slug === doc.slug);
            if (!alreadyPresent) {
              toInsertDocs.push(doc);
            }
          }
          if (toInsertDocs.length > 0) {
            nextStops.splice(anchorIdx + 1, 0, ...toInsertDocs);
            changes.push(
              `insert after ${nextStops[anchorIdx].name}: [${toInsertDocs.map((d) => d.name).join(', ')}]`
            );
          }
        }
      }

      // Deduplicate by slug defensively while keeping order
      const seenSlugs = new Set();
      nextStops = nextStops.filter((s) => {
        if (seenSlugs.has(s.slug)) return false;
        seenSlugs.add(s.slug);
        return true;
      });

      const nextNames = nextStops.map((s) => s.name);
      const stopsChanged =
        prevNames.length !== nextNames.length || prevNames.some((n, i) => n !== nextNames[i]);

      const metaNeedsUpdate =
        smtaMeta &&
        (!route.smtaRef ||
          route.smtaRef.url !== smtaMeta.url ||
          route.smtaRef.distanceKm !== smtaMeta.distanceKm ||
          route.smtaRef.busType !== smtaMeta.busType);

      if (stopsChanged || metaNeedsUpdate) {
        routesModified += 1;
        console.log(
          `${route.category} | ${route.code} (${route.slug}): ${prevNames.length} -> ${nextNames.length} stops`
        );
        for (const c of changes) console.log(`  - ${c}`);
        if (metaNeedsUpdate) {
          console.log(
            `  - smtaRef: ACTIVE, ${smtaMeta.distanceKm} km, ${smtaMeta.busType} (${smtaMeta.url})`
          );
        }

        if (APPLY) {
          const updateFields = { updatedAt: now };
          if (smtaMeta) {
            updateFields.smtaRef = {
              url: smtaMeta.url,
              status: 'ACTIVE',
              distanceKm: smtaMeta.distanceKm,
              busType: smtaMeta.busType,
              ref: 'KHI-MAP-08',
              checkedAt: now
            };
          }

          if (stopsChanged) {
            const v2Stops = nextStops.map((doc, idx) => ({
              stopId: doc._id,
              name: doc.name,
              order: idx + 1
            }));
            const v2StopIds = nextStops.map((doc) => doc._id);
            updateFields.stops = v2Stops;
            updateFields.stopIds = v2StopIds;
            updateFields.stopCount = v2Stops.length;
            updateFields.origin = { stopId: nextStops[0]._id, name: nextStops[0].name };
            updateFields.destination = {
              stopId: nextStops[nextStops.length - 1]._id,
              name: nextStops[nextStops.length - 1].name
            };

            for (const id of prevIds) touchedStopIds.add(id);
            for (const doc of nextStops) touchedStopIds.add(String(doc._id));
          }

          await v2Col.updateOne({ _id: route._id }, { $set: updateFields });

          if (stopsChanged) {
            await v1Col.updateOne(
              { slug: route.slug },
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
          }
        }
      }
    }

    // 3. Rebuild reverse-refs (routeIds & routeCount) for touched stops in APPLY mode
    let stopsRebuilt = 0;
    let deactivatedOrphans = [];
    if (APPLY && touchedStopIds.size > 0) {
      const freshRoutes = await v2Col.find({}).project({ _id: 1, stopIds: 1 }).toArray();
      const reverseMap = new Map();
      for (const r of freshRoutes) {
        for (const sid of r.stopIds || []) {
          const key = String(sid);
          if (!reverseMap.has(key)) reverseMap.set(key, []);
          reverseMap.get(key).push(r._id);
        }
      }

      for (const sidStr of touchedStopIds) {
        const doc = allStops.find((s) => String(s._id) === sidStr);
        if (!doc) continue;
        const rIds = reverseMap.get(sidStr) || [];
        const update = { routeIds: rIds, routeCount: rIds.length, updatedAt: now };
        if (doc.slug === 'picd' && rIds.length === 0) {
          update.isActive = false;
          deactivatedOrphans.push(`${doc.name} [${doc.slug}]`);
        }
        await stopsCol.updateOne({ _id: doc._id }, { $set: update });
        stopsRebuilt += 1;
      }
    }

    console.log('\n=== SUMMARY ===');
    console.log(`Mode: ${APPLY ? 'APPLIED' : 'DRY-RUN (no changes written)'}`);
    console.log(`Routes modified: ${routesModified}`);
    console.log(`New stop docs ${APPLY ? 'created' : 'to create'}: ${createdStops.length}`);
    if (createdStops.length) console.log(`  ${createdStops.join(', ')}`);
    console.log(`Aliases ${APPLY ? 'added' : 'to add'}: ${newAliasesApplied.length}`);
    for (const a of newAliasesApplied) console.log(`  - ${a}`);
    if (APPLY) {
      console.log(`Stop reverse-refs rebuilt: ${stopsRebuilt}`);
      if (deactivatedOrphans.length) {
        console.log(`Orphan typo stops marked inactive: ${deactivatedOrphans.join(', ')}`);
      }
    }
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error('SMTA sync failed:', err.message);
  process.exit(1);
});
