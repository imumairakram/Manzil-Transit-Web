const fs = require('fs');
const path = require('path');
const { MongoClient, ObjectId } = require('mongodb');
const { normalize, normalizeLoose, normalizeWithoutSuffix } = require('../src/utils/normalize');
const slugify = require('../src/utils/slugify');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = process.env.DB_NAME || 'manzil_db';
const SOURCE_COLLECTION = process.env.COLLECTION_NAME || 'bus_routes';
const MERGE_MAP_FILE = path.resolve(__dirname, 'data/stop-merge-map.json');
const REPORT_FILE = path.resolve(__dirname, '../backups/migration_report.txt');

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const suffixIdx = args.indexOf('--collection-suffix');
const COLLECTION_SUFFIX = suffixIdx !== -1 && args[suffixIdx + 1] ? args[suffixIdx + 1] : 'v2';
const TARGET_ROUTES_COLLECTION = `bus_routes_${COLLECTION_SUFFIX}`;

const CATEGORY_META = {
  red_bus: { name: 'Red Bus (Peoples Bus)', nameUr: 'ریڈ بس (پیپلز بس)', shortName: 'Red Bus', group: 'red', sortOrder: 1, womenOnly: false },
  ev_bus: { name: 'EV Bus', nameUr: 'ای وی بس', shortName: 'EV', group: 'ev', sortOrder: 2, womenOnly: false },
  pink_bus: { name: 'Pink Bus (Women-only)', nameUr: 'پنک بس (خواتین)', shortName: 'Pink Bus', group: 'pink', sortOrder: 3, womenOnly: true },
  brt: { name: 'BRT Line', nameUr: 'بی آر ٹی لائن', shortName: 'BRT', group: 'brt', sortOrder: 4, womenOnly: false },
  double_decker: { name: 'Double Decker Bus', nameUr: 'ڈبل ڈیکر بس', shortName: 'Double Decker', group: 'double_decker', sortOrder: 5, womenOnly: false },
  mini_bus: { name: 'Mini Bus', nameUr: 'منی بس', shortName: 'Mini', group: 'local', sortOrder: 6, womenOnly: false },
  coach: { name: 'Coach Bus', nameUr: 'کوچ بس', shortName: 'Coach', group: 'local', sortOrder: 7, womenOnly: false },
  other: { name: 'Other Bus', nameUr: 'دیگر بس', shortName: 'Other', group: 'other', sortOrder: 8, womenOnly: false }
};

function parseFare(fareStr) {
  const s = String(fareStr || '').trim();
  const nums = s.match(/\d+/g);
  if (!nums || nums.length === 0) return null;
  const min = Number(nums[0]);
  const max = nums.length >= 2 ? Number(nums[1]) : min;
  return { min, max, currency: 'PKR', isEstimate: true };
}

function isGenericStop(name) {
  const trimmed = name.trim();
  if (/^\d+$/.test(trimmed)) return true;
  if (/^(petrol pump|habib bank|station|gate|no\.?\s*\d+|stop)$/i.test(trimmed)) return true;
  if (/\b(petrol pump|habib bank)\b/i.test(trimmed)) return true;
  return false;
}

async function runMigration() {
  if (!MONGO_URI) {
    console.error('ERROR: MONGO_URI is not defined in server/.env');
    process.exit(1);
  }

  let mergeMap = null;
  if (fs.existsSync(MERGE_MAP_FILE)) {
    mergeMap = JSON.parse(fs.readFileSync(MERGE_MAP_FILE, 'utf8'));
  }

  if (APPLY) {
    if (!mergeMap || mergeMap.reviewed !== true) {
      console.error(`ERROR: --apply refused. ${MERGE_MAP_FILE} must exist and have "reviewed": true at top level.`);
      process.exit(1);
    }
  }

  const lines = [];
  const log = (msg = '') => {
    lines.push(msg);
    console.log(msg);
  };

  const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 10000 });

  try {
    await client.connect();
    const db = client.db(DB_NAME);
    const sourceRoutes = await db.collection(SOURCE_COLLECTION).find({}).toArray();

    log(`=== MANZIL MIGRATION (${APPLY ? 'APPLY' : 'DRY-RUN'}) ===`);
    log(`Source: ${DB_NAME}.${SOURCE_COLLECTION} (${sourceRoutes.length} routes)`);
    log(`Targets: categories, stops, ${TARGET_ROUTES_COLLECTION}`);

    // 1. Collect all raw stops & frequencies
    const stopFreq = new Map();
    const stopRoutesMap = new Map(); // rawStop -> Set(routeCode)
    for (const r of sourceRoutes) {
      const code = r.code || r.slug || String(r._id);
      for (const s of r.stops || []) {
        const clean = String(s).trim();
        if (!clean) continue;
        stopFreq.set(clean, (stopFreq.get(clean) || 0) + 1);
        if (!stopRoutesMap.has(clean)) stopRoutesMap.set(clean, new Set());
        stopRoutesMap.get(clean).add(code);
      }
    }

    const totalUniqueBefore = stopFreq.size;

    // 2. Level 1 auto-merge (normalizeLoose)
    const level1Groups = new Map();
    for (const raw of stopFreq.keys()) {
      const key = normalizeLoose(raw);
      if (!level1Groups.has(key)) level1Groups.set(key, []);
      level1Groups.get(key).push(raw);
    }

    let level1Merges = 0;
    const rawToCanonical = new Map();
    const canonicalVariants = new Map(); // canonical -> Set(variants)

    const level1Details = [];
    for (const variants of level1Groups.values()) {
      variants.sort((a, b) => (stopFreq.get(b) || 0) - (stopFreq.get(a) || 0) || a.localeCompare(b));
      const canonical = variants[0];
      if (variants.length > 1) {
        level1Merges += variants.length - 1;
        level1Details.push(`${canonical} <- [${variants.slice(1).join(', ')}]`);
      }
      canonicalVariants.set(canonical, new Set(variants));
      for (const v of variants) {
        rawToCanonical.set(v, canonical);
      }
    }

    // 3. Level 2 suffix candidates (normalizeWithoutSuffix)
    const level2Buckets = new Map();
    for (const canonical of canonicalVariants.keys()) {
      const baseKey = normalizeWithoutSuffix(canonical);
      if (!baseKey) continue;
      if (!level2Buckets.has(baseKey)) level2Buckets.set(baseKey, []);
      level2Buckets.get(baseKey).push(canonical);
    }

    const level2Candidates = [];
    for (const [baseKey, variants] of level2Buckets.entries()) {
      if (variants.length <= 1) continue;
      const routeCodes = {};
      let sameRouteConflict = false;
      const seenPerRoute = new Map();

      for (const v of variants) {
        const codes = Array.from(stopRoutesMap.get(v) || []);
        routeCodes[v] = codes;
        for (const c of codes) {
          if (seenPerRoute.has(c)) sameRouteConflict = true;
          seenPerRoute.set(c, v);
        }
      }

      level2Candidates.push({
        baseKey,
        variants: variants.sort(),
        routeCodes,
        sameRouteConflict,
        suggestion: sameRouteConflict ? 'keep_separate' : 'merge',
        approved: false
      });
    }

    // Save stop-merge-map.json if not yet reviewed
    if (!mergeMap || mergeMap.reviewed !== true) {
      fs.mkdirSync(path.dirname(MERGE_MAP_FILE), { recursive: true });
      fs.writeFileSync(
        MERGE_MAP_FILE,
        JSON.stringify(
          {
            reviewed: false,
            generatedAt: new Date().toISOString(),
            totalGroups: level2Candidates.length,
            groups: level2Candidates
          },
          null,
          2
        ),
        'utf8'
      );
    }

    // Apply approved Level 2 merges if reviewed
    let level2Merges = 0;
    if (mergeMap && mergeMap.reviewed === true && Array.isArray(mergeMap.groups)) {
      for (const grp of mergeMap.groups) {
        if (!grp.approved || !Array.isArray(grp.variants) || grp.variants.length < 2) continue;
        const sorted = [...grp.variants].sort(
          (a, b) => (stopFreq.get(b) || 0) - (stopFreq.get(a) || 0) || a.localeCompare(b)
        );
        const target = sorted[0];
        if (!canonicalVariants.has(target)) canonicalVariants.set(target, new Set([target]));
        for (const v of sorted.slice(1)) {
          if (canonicalVariants.has(v)) {
            for (const sub of canonicalVariants.get(v)) {
              canonicalVariants.get(target).add(sub);
              rawToCanonical.set(sub, target);
            }
            canonicalVariants.delete(v);
            level2Merges += 1;
          }
        }
      }
    }

    // 4. Build Stop documents
    const stopSlugSet = new Set();
    const stopDocs = [];
    const canonicalToStopDoc = new Map();

    for (const [canonical, variantsSet] of canonicalVariants.entries()) {
      const aliases = Array.from(variantsSet).filter((v) => v !== canonical);
      if (canonical === 'NIPA Chorangi') {
        for (const extra of ['NIPA', 'Nipa', 'NIPA Chowrangi']) {
          if (!aliases.includes(extra)) aliases.push(extra);
        }
      }

      const norm = normalize(canonical);
      const searchTermsSet = new Set([norm, ...aliases.map((a) => normalize(a))].filter(Boolean));

      const doc = {
        _id: new ObjectId(),
        slug: slugify(canonical, stopSlugSet),
        name: canonical,
        nameUr: null,
        aliases,
        normalized: norm,
        searchTerms: Array.from(searchTermsSet),
        routeIds: [],
        routeCount: 0,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date()
      };
      stopDocs.push(doc);
      canonicalToStopDoc.set(canonical, doc);
    }

    // 5. Build Route documents & update Stop routeIds
    const routeDocs = [];
    const fareParseFailures = [];
    const stopCountMismatches = [];
    const circularRoutes = [];
    const repeatedStopManualReview = [];
    const categoryStats = new Map();

    for (const r of sourceRoutes) {
      const parsedFare = parseFare(r.fare);
      if (!parsedFare) {
        fareParseFailures.push({ code: r.code, fare: r.fare });
      }
      const fare = parsedFare || { min: 0, max: 0, currency: 'PKR', isEstimate: true };

      const rawStops = Array.isArray(r.stops) ? r.stops.map((s) => String(s).trim()).filter(Boolean) : [];
      if (r.totalStops !== rawStops.length) {
        stopCountMismatches.push({ code: r.code, totalStops: r.totalStops, actual: rawStops.length });
      }

      const newRouteId = new ObjectId();
      const routeStops = [];
      const routeStopIds = [];
      const seenInRoute = new Set();
      let hasRepeated = false;

      rawStops.forEach((raw, idx) => {
        const canonical = rawToCanonical.get(raw) || raw;
        const stopDoc = canonicalToStopDoc.get(canonical);
        if (!stopDoc) return;
        if (seenInRoute.has(String(stopDoc._id))) hasRepeated = true;
        seenInRoute.add(String(stopDoc._id));

        if (!stopDoc.routeIds.some((id) => String(id) === String(newRouteId))) {
          stopDoc.routeIds.push(newRouteId);
        }

        routeStops.push({
          stopId: stopDoc._id,
          name: stopDoc.name,
          order: idx + 1
        });
        routeStopIds.push(stopDoc._id);
      });

      const firstStop = routeStops[0] || { stopId: new ObjectId(), name: r.origin };
      const lastStop = routeStops[routeStops.length - 1] || { stopId: new ObjectId(), name: r.destination };
      const isCircular =
        routeStops.length > 1 && String(firstStop.stopId) === String(lastStop.stopId);

      if (hasRepeated) {
        if (isCircular) {
          circularRoutes.push(r.code);
        } else {
          repeatedStopManualReview.push(r.code);
        }
      }

      const catKey = r.category === 'named_route' ? 'coach' : r.category;
      const catMeta = CATEGORY_META[catKey];
      if (!categoryStats.has(catKey)) {
        categoryStats.set(catKey, { count: 0, minFare: Infinity, maxFare: -Infinity });
      }
      const cs = categoryStats.get(catKey);
      cs.count += 1;
      cs.minFare = Math.min(cs.minFare, fare.min);
      cs.maxFare = Math.max(cs.maxFare, fare.max);

      routeDocs.push({
        _id: newRouteId,
        routeId: r.routeId,
        code: r.code,
        slug: r.slug,
        category: catKey,
        categoryName: r.category === 'named_route' && catMeta ? catMeta.name : r.categoryName,
        categoryShort: r.category === 'named_route' && catMeta ? catMeta.shortName : (r.categoryShort || null),
        fare,
        origin: { stopId: firstStop.stopId, name: firstStop.name },
        destination: { stopId: lastStop.stopId, name: lastStop.name },
        stops: routeStops,
        stopIds: routeStopIds,
        stopCount: routeStops.length,
        isBidirectional: Boolean(r.bidirectional),
        isCircular,
        womenOnly: r.category === 'pink_bus',
        hours: { first: null, last: null, frequencyMin: null },
        isActive: true,
        dataNote: r.dataNote || null,
        source: r.source || 'rastayaar.com',
        createdAt: r.createdAt || new Date(),
        updatedAt: new Date()
      });
    }

    for (const s of stopDocs) {
      s.routeCount = s.routeIds.length;
    }

    // 6. Build Category documents
    const categoryDocs = Object.entries(CATEGORY_META).map(([key, meta]) => {
      const stats = categoryStats.get(key) || { count: 0, minFare: 0, maxFare: 0 };
      return {
        _id: new ObjectId(),
        key,
        name: meta.name,
        nameUr: meta.nameUr,
        shortName: meta.shortName,
        group: meta.group,
        fareRange: {
          min: stats.minFare === Infinity ? 0 : stats.minFare,
          max: stats.maxFare === -Infinity ? 0 : stats.maxFare,
          currency: 'PKR'
        },
        womenOnly: meta.womenOnly,
        sortOrder: meta.sortOrder,
        routeCount: stats.count,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date()
      };
    });

    // Generic-looking stops in 3+ routes
    const genericStops = stopDocs
      .filter((s) => s.routeCount >= 3 && isGenericStop(s.name))
      .map((s) => `${s.name} (${s.routeCount} routes)`);

    log('\n--- MIGRATION SUMMARY ---');
    log(`Routes processed: ${routeDocs.length}`);
    log(`Categories seeded: ${categoryDocs.length}`);
    log(`Stops before merge: ${totalUniqueBefore}`);
    log(`Level 1 auto-merges applied: ${level1Merges}`);
    level1Details.forEach((d, idx) => log(`  ${idx + 1}. ${d}`));
    log(`Level 2 candidates pending/in map: ${level2Candidates.length}`);
    log(`Level 2 approved merges applied: ${level2Merges}`);
    log(`Stops after merge: ${stopDocs.length}`);
    log(`Fare parse failures: ${fareParseFailures.length}`);
    log(`totalStops != stops.length mismatches: ${stopCountMismatches.length}`);
    log(`Circular routes (first === last): ${circularRoutes.length}${circularRoutes.length ? ' -> ' + circularRoutes.join(', ') : ''}`);
    log(`Repeated-stop routes (manual review): ${repeatedStopManualReview.length}${repeatedStopManualReview.length ? ' -> ' + repeatedStopManualReview.join(', ') : ''}`);
    log(`Generic-looking stops in 3+ routes (${genericStops.length}): ${genericStops.join(', ') || 'none'}`);

    if (APPLY) {
      const existingCats = await db.collection('categories').countDocuments();
      const existingStops = await db.collection('stops').countDocuments();
      const existingRoutes = await db.collection(TARGET_ROUTES_COLLECTION).countDocuments();

      if (existingCats > 0 || existingStops > 0 || existingRoutes > 0) {
        console.error(
          `ERROR: Target collections already contain data (categories: ${existingCats}, stops: ${existingStops}, ${TARGET_ROUTES_COLLECTION}: ${existingRoutes}). Aborting without overwriting.`
        );
        process.exit(1);
      }

      await db.collection('categories').insertMany(categoryDocs);
      await db.collection('stops').insertMany(stopDocs);
      await db.collection(TARGET_ROUTES_COLLECTION).insertMany(routeDocs);

      log(`\nAPPLIED: Wrote ${categoryDocs.length} categories, ${stopDocs.length} stops, ${routeDocs.length} routes to ${TARGET_ROUTES_COLLECTION}.`);
    } else {
      log('\nDRY-RUN COMPLETE: No database writes performed.');
    }

    fs.mkdirSync(path.dirname(REPORT_FILE), { recursive: true });
    fs.writeFileSync(REPORT_FILE, lines.join('\n'), 'utf8');
    console.log(`Saved migration report to ${REPORT_FILE}`);
  } catch (err) {
    console.error('Migration failed:', err.message);
    process.exit(1);
  } finally {
    await client.close();
  }
}

runMigration();
