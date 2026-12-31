const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = process.env.DB_NAME || 'manzil_db';
const COLLECTION_NAME = process.env.COLLECTION_NAME || 'bus_routes';
const REPORT_FILE = path.resolve(__dirname, '../backups/audit_report.txt');

const args = process.argv.slice(2);
const targetIdx = args.indexOf('--target');
const TARGET = targetIdx !== -1 && args[targetIdx + 1] ? args[targetIdx + 1] : 'v1';

function normalizeKey(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\b(chaurangi|chowrangi|chowk|chwk|station|stop|mor|pull|pul|bridge)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

async function validateV2(db) {
  console.log(`\n=== MANZIL V2 SCHEMA VALIDATION (${DB_NAME}) ===`);
  const routes = await db.collection('bus_routes_v2').find({}).toArray();
  const stops = await db.collection('stops').find({}).toArray();
  const categories = await db.collection('categories').find({}).toArray();

  console.log(`Counts -> categories: ${categories.length}, stops: ${stops.length}, bus_routes_v2: ${routes.length}`);

  const stopIdSet = new Set(stops.map((s) => String(s._id)));
  const slugSet = new Set();
  const catCodeSet = new Set();
  const normStopSet = new Set();

  let dupSlugs = 0;
  let dupCatCodes = 0;
  let badOrder = 0;
  let badStopCount = 0;
  let missingStopIds = 0;
  let badFare = 0;
  let underTwoStops = 0;
  let dupNormStops = 0;

  for (const s of stops) {
    if (normStopSet.has(s.normalized)) dupNormStops += 1;
    normStopSet.add(s.normalized);
  }

  for (const r of routes) {
    if (slugSet.has(r.slug)) dupSlugs += 1;
    slugSet.add(r.slug);

    const cc = `${r.category}::${r.code}`;
    if (catCodeSet.has(cc)) dupCatCodes += 1;
    catCodeSet.add(cc);

    if (!Array.isArray(r.stops) || r.stops.length < 2) underTwoStops += 1;
    if (r.stopCount !== (r.stops ? r.stops.length : 0)) badStopCount += 1;

    if (Array.isArray(r.stops)) {
      r.stops.forEach((st, idx) => {
        if (st.order !== idx + 1) badOrder += 1;
        if (!stopIdSet.has(String(st.stopId))) missingStopIds += 1;
      });
    }

    if (!r.fare || typeof r.fare.min !== 'number' || typeof r.fare.max !== 'number' || r.fare.min > r.fare.max) {
      badFare += 1;
    }
  }

  console.log('\nChecklist (§7):');
  console.log(`  - Unique route slug: ${dupSlugs === 0 ? 'PASS' : 'FAIL (' + dupSlugs + ')'}`);
  console.log(`  - Unique (category, code): ${dupCatCodes === 0 ? 'PASS' : 'FAIL (' + dupCatCodes + ')'}`);
  console.log(`  - Contiguous order (1..n): ${badOrder === 0 ? 'PASS' : 'FAIL (' + badOrder + ')'}`);
  console.log(`  - stopCount === stops.length: ${badStopCount === 0 ? 'PASS' : 'FAIL (' + badStopCount + ')'}`);
  console.log(`  - Every stopId exists in stops: ${missingStopIds === 0 ? 'PASS' : 'FAIL (' + missingStopIds + ')'}`);
  console.log(`  - fare.min <= fare.max: ${badFare === 0 ? 'PASS' : 'FAIL (' + badFare + ')'}`);
  console.log(`  - No duplicate stops.normalized: ${dupNormStops === 0 ? 'PASS' : 'FAIL (' + dupNormStops + ')'}`);
  console.log(`  - Every route >= 2 stops: ${underTwoStops === 0 ? 'PASS' : 'FAIL (' + underTwoStops + ')'}`);

  // 5 sample planner queries with explain()
  const pairs = [
    ['NIPA Chorangi', 'Tower'],
    ['Sher Shah', 'Tower'],
    ['Drigh Road', 'Karsaz'],
    ['Model Colony', 'Tower'],
    ['Sohrab Goth', 'Sadar']
  ];

  console.log('\nSample Planner Queries (explain IXSCAN check):');
  for (const [fromName, toName] of pairs) {
    const fromStop = await db.collection('stops').findOne({ $or: [{ name: fromName }, { aliases: fromName }] });
    const toStop = await db.collection('stops').findOne({ $or: [{ name: toName }, { aliases: toName }] });
    if (!fromStop || !toStop) {
      console.log(`  - ${fromName} -> ${toName}: SKIPPED (stop not found)`);
      continue;
    }

    const pipeline = [
      { $match: { isActive: true, stopIds: { $all: [fromStop._id, toStop._id] } } },
      {
        $addFields: {
          fromIdx: { $indexOfArray: ['$stopIds', fromStop._id] },
          toIdx: { $indexOfArray: ['$stopIds', toStop._id] }
        }
      },
      {
        $match: {
          $expr: {
            $or: [
              { $lt: ['$fromIdx', '$toIdx'] },
              { $and: ['$isBidirectional', { $gt: ['$fromIdx', '$toIdx'] }] }
            ]
          }
        }
      }
    ];

    const matches = await db.collection('bus_routes_v2').aggregate(pipeline).toArray();
    const explain = await db.command({
      explain: { aggregate: 'bus_routes_v2', pipeline, cursor: {} },
      verbosity: 'executionStats'
    });
    const explainStr = JSON.stringify(explain);
    const hasIxscan = explainStr.includes('IXSCAN');
    const hasCollscan = explainStr.includes('COLLSCAN');
    console.log(`  - ${fromName} -> ${toName}: ${matches.length} routes (${matches.map((m) => m.code).join(', ')}) | IXSCAN=${hasIxscan}, COLLSCAN=${hasCollscan}`);
  }
}

async function validateData() {
  if (!MONGO_URI) {
    console.error('ERROR: MONGO_URI is not defined in server/.env');
    process.exit(1);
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

    if (TARGET === 'v2') {
      await validateV2(db);
      return;
    }

    const collection = db.collection(COLLECTION_NAME);

    const routes = await collection.find({}).toArray();
    log(`=== MANZIL DB AUDIT (${DB_NAME}.${COLLECTION_NAME}) ===`);
    log(`Generated: ${new Date().toISOString()}`);
    log(`Total routes: ${routes.length}`);

    // 1. Exact list of field names with document counts
    const fieldCounts = {};
    for (const r of routes) {
      for (const key of Object.keys(r)) {
        fieldCounts[key] = (fieldCounts[key] || 0) + 1;
      }
    }
    log('\n1. FIELD NAMES FOUND:');
    for (const [field, count] of Object.entries(fieldCounts).sort((a, b) => b[1] - a[1])) {
      log(`  - ${field}: ${count}/${routes.length}`);
    }

    // 2. Missing/empty stops, missing fare, missing category, duplicate route code/name
    const missingStops = [];
    const missingFares = [];
    const missingCategories = [];
    const codeMap = new Map();

    for (const r of routes) {
      const id = r.code || r.slug || r.routeId || String(r._id);
      if (!Array.isArray(r.stops) || r.stops.length === 0) missingStops.push(id);
      if (r.fare === undefined || r.fare === null || String(r.fare).trim() === '') missingFares.push(id);
      if (!r.category || String(r.category).trim() === '') missingCategories.push(id);

      const codeKey = String(r.code || '').trim().toLowerCase();
      if (codeKey) {
        if (!codeMap.has(codeKey)) codeMap.set(codeKey, []);
        codeMap.get(codeKey).push(r.slug || r.routeId || String(r._id));
      }
    }

    const duplicateCodes = Array.from(codeMap.entries()).filter(([, ids]) => ids.length > 1);

    log('\n2. DATA COMPLETENESS & DUPLICATE CODES:');
    log(`  - Routes missing/empty stops: ${missingStops.length}${missingStops.length ? ' -> ' + missingStops.join(', ') : ''}`);
    log(`  - Routes missing fare: ${missingFares.length}${missingFares.length ? ' -> ' + missingFares.join(', ') : ''}`);
    log(`  - Routes missing category: ${missingCategories.length}${missingCategories.length ? ' -> ' + missingCategories.join(', ') : ''}`);
    log(`  - Duplicate route codes: ${duplicateCodes.length}${duplicateCodes.length ? ' -> ' + duplicateCodes.map(([c, ids]) => `${c} (${ids.join(', ')})`).join('; ') : ''}`);

    // 3. Distinct category values and count of routes in each
    const categoryCounts = {};
    for (const r of routes) {
      const cat = r.category || '(missing)';
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    }
    log('\n3. DISTINCT CATEGORIES:');
    for (const [cat, count] of Object.entries(categoryCounts).sort((a, b) => b[1] - a[1])) {
      log(`  - ${cat}: ${count}`);
    }

    // 4. Unique stop names & probable duplicates grouped together
    const stopSet = new Set();
    const groups = new Map();

    for (const r of routes) {
      if (!Array.isArray(r.stops)) continue;
      for (const stop of r.stops) {
        const clean = String(stop).trim();
        if (!clean) continue;
        stopSet.add(clean);

        const key = normalizeKey(clean);
        if (!key) continue;
        if (!groups.has(key)) groups.set(key, new Set());
        groups.get(key).add(clean);
      }
    }

    const duplicateGroups = Array.from(groups.values())
      .filter((set) => set.size > 1)
      .map((set) => Array.from(set).sort());

    log(`\n4. STOP NAMES & PROBABLE DUPLICATES:`);
    log(`  - Total unique stop names: ${stopSet.size}`);
    log(`  - Probable duplicate groups (case, punctuation, Chowk/Chowrangi/Station/Stop/Mor/Pull): ${duplicateGroups.length}`);
    duplicateGroups.forEach((grp, idx) => {
      log(`    ${idx + 1}. [${grp.join(' | ')}]`);
    });

    // 5. Fare format found + 5 sample values
    const fareTypes = new Set();
    const fareSamples = [];
    for (const r of routes) {
      if (r.fare !== undefined && r.fare !== null) {
        fareTypes.add(typeof r.fare);
        if (fareSamples.length < 5 && !fareSamples.includes(r.fare)) {
          fareSamples.push(r.fare);
        }
      }
    }
    log('\n5. FARE FORMAT:');
    log(`  - Types found: ${Array.from(fareTypes).join(', ') || 'none'}`);
    log(`  - 5 sample values: ${fareSamples.map((f) => JSON.stringify(f)).join(', ')}`);

    // 6. Hours/timing fields check
    const timingKeys = Object.keys(fieldCounts).filter((k) =>
      /hour|time|timing|schedule|open|close|freq|headway/i.test(k)
    );
    log('\n6. HOURS / TIMING FIELDS:');
    log(`  - Timing-related fields found: ${timingKeys.length ? timingKeys.join(', ') : 'NONE'}`);

    // 7. 5 sample route documents printed as raw JSON
    log('\n7. SAMPLE ROUTE DOCUMENTS (5):');
    const samples = routes.slice(0, 5);
    log(JSON.stringify(samples, null, 2));

    log('\n=== AUDIT COMPLETE ===');

    fs.mkdirSync(path.dirname(REPORT_FILE), { recursive: true });
    fs.writeFileSync(REPORT_FILE, lines.join('\n'), 'utf8');
    console.log(`\nSaved full audit report to ${REPORT_FILE}`);
  } catch (err) {
    console.error('Validation failed:', err.message);
    process.exit(1);
  } finally {
    await client.close();
  }
}

validateData();
