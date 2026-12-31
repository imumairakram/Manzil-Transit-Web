const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');
const {
  BBOX,
  isGenericStopName,
  inKarachiBbox,
  scoreCandidates,
  detectCulprits,
  disambiguateByRouteNeighbors,
  interpolateUnresolvedStops,
  mergeAliasCandidates
} = require('../src/services/stopGeocodeQuality');
const { normalize } = require('../src/utils/normalize');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = process.env.DB_NAME || 'manzil_db';
const USER_AGENT = process.env.GEOCODE_USER_AGENT;

const DATA_DIR = path.resolve(__dirname, 'data');
const CACHE_FILE = path.join(DATA_DIR, '.geocode-cache.json');
const MANUAL_FILE = path.join(DATA_DIR, 'stop-coordinates.manual.json');
const OUTPUT_JSON = path.join(DATA_DIR, 'stop-coordinates.json');
const OUTPUT_CSV = path.join(DATA_DIR, 'stop-coordinates-review.csv');
const MANUAL_PRIORITY_CSV = path.join(DATA_DIR, 'manual-priority.csv');
const BACKUP_DIR = path.resolve(__dirname, '../backups');

const ALLOWED_APPLY_CONFIDENCES = new Set([
  'high',
  'medium',
  'route-consistent',
  'estimated',
  'manual'
]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function csvEscape(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function loadJsonIfExists(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

async function fetchNominatim(query, limit = 3) {
  const params = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    limit: String(limit),
    countrycodes: 'pk',
    viewbox: `${BBOX.minLon},${BBOX.maxLat},${BBOX.maxLon},${BBOX.minLat}`,
    bounded: '1'
  });

  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json'
    }
  });

  if (!res.ok) {
    throw new Error(`Nominatim HTTP ${res.status} for "${query}"`);
  }
  return res.json();
}

async function runApply(client) {
  if (!fs.existsSync(OUTPUT_JSON)) {
    console.error(`ERROR: ${OUTPUT_JSON} not found. Run dry-run first.`);
    process.exit(1);
  }
  const data = JSON.parse(fs.readFileSync(OUTPUT_JSON, 'utf8'));
  if (data.reviewed !== true) {
    console.error(`ERROR: --apply refused. ${OUTPUT_JSON} must have "reviewed": true at top level.`);
    process.exit(1);
  }

  const db = client.db(DB_NAME);
  const stopsCol = db.collection('stops');

  const allStops = await stopsCol.find({}).toArray();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(BACKUP_DIR, `stops_backup_${stamp}.json`);
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  fs.writeFileSync(backupPath, JSON.stringify(allStops, null, 2), 'utf8');
  console.log(`Backed up ${allStops.length} stops to ${backupPath}`);

  let updated = 0;
  let skippedLowOrRejected = 0;
  const now = new Date();

  for (const s of data.stops || []) {
    const isManual = s.source === 'manual' || s.confidence === 'manual';
    if (!ALLOWED_APPLY_CONFIDENCES.has(s.confidence)) {
      skippedLowOrRejected++;
      continue;
    }
    if ((s.status === 'rejected' || s.status === 'review') && !isManual) {
      skippedLowOrRejected++;
      continue;
    }
    if (!inKarachiBbox(Number(s.lat), Number(s.lng))) {
      skippedLowOrRejected++;
      continue;
    }

    const forWalking =
      typeof s.forWalking === 'boolean'
        ? s.forWalking
        : s.confidence !== 'estimated';

    await stopsCol.updateOne(
      { slug: s.slug },
      {
        $set: {
          location: {
            type: 'Point',
            coordinates: [Number(s.lng), Number(s.lat)]
          },
          locationSource: isManual ? 'manual' : s.source || 'osm',
          locationConfidence: isManual ? 'manual' : s.confidence,
          forWalking,
          locationUpdatedAt: now
        }
      }
    );
    updated++;
  }

  console.log(`--apply complete: updated=${updated}, skippedLowOrRejected=${skippedLowOrRejected}`);
}

async function runRollback(client, backupArg) {
  const backupPath = path.isAbsolute(backupArg) ? backupArg : path.resolve(process.cwd(), backupArg);
  if (!fs.existsSync(backupPath)) {
    console.error(`ERROR: Backup file not found: ${backupPath}`);
    process.exit(1);
  }
  const backupDocs = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  if (!Array.isArray(backupDocs)) {
    console.error('ERROR: Invalid backup file format.');
    process.exit(1);
  }

  const db = client.db(DB_NAME);
  const res = await db.collection('stops').updateMany(
    {},
    {
      $unset: {
        location: '',
        locationSource: '',
        locationConfidence: '',
        forWalking: '',
        locationUpdatedAt: ''
      }
    }
  );
  console.log(`--rollback complete using ${path.basename(backupPath)}: modified ${res.modifiedCount} stops (removed location fields).`);
}

async function runDryRun(client) {
  if (!USER_AGENT || !USER_AGENT.trim()) {
    console.error('ERROR: GEOCODE_USER_AGENT is missing in environment (server/.env). Set e.g. GEOCODE_USER_AGENT="ManzilTransit/1.0 (you@example.com)" and re-run.');
    process.exit(1);
  }

  const db = client.db(DB_NAME);
  const [stops, routes] = await Promise.all([
    db.collection('stops').find({ isActive: true }).sort({ routeCount: -1, name: 1 }).toArray(),
    db.collection('bus_routes_v2').find({ isActive: true }).project({ code: 1, stops: 1, stopCount: 1 }).toArray()
  ]);

  const manualOverrides = loadJsonIfExists(MANUAL_FILE, {});
  const cache = loadJsonIfExists(CACHE_FILE, {});
  fs.mkdirSync(DATA_DIR, { recursive: true });

  const stopIdToSlug = new Map(stops.map((s) => [String(s._id), s.slug]));
  const stopRouteCodes = new Map();
  const normalizedRoutes = routes.map((r) => {
    const rStops = (r.stops || []).map((st) => {
      const slug = stopIdToSlug.get(String(st.stopId));
      if (slug) {
        if (!stopRouteCodes.has(slug)) stopRouteCodes.set(slug, new Set());
        stopRouteCodes.get(slug).add(r.code);
      }
      return { slug, name: st.name };
    }).filter((st) => Boolean(st.slug));
    return { code: r.code, stops: rStops };
  });

  let networkCalls = 0;
  let lastRequestAt = 0;

  async function queryWithCache(query, limit = 3, forceRequeryKey = null) {
    const cacheKey = forceRequeryKey || query;
    if (Object.prototype.hasOwnProperty.call(cache, cacheKey)) {
      return cache[cacheKey];
    }
    const elapsed = Date.now() - lastRequestAt;
    if (lastRequestAt > 0 && elapsed < 1050) {
      await sleep(1050 - elapsed);
    }
    lastRequestAt = Date.now();
    let rawResults;
    try {
      rawResults = await fetchNominatim(query, limit);
    } catch (err) {
      console.warn(`Warning: ${err.message}`);
      rawResults = [];
    }
    cache[cacheKey] = rawResults;
    networkCalls++;
    if (networkCalls % 10 === 0) {
      fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2), 'utf8');
      console.log(`Progress: ${networkCalls} new Nominatim requests...`);
    }
    return rawResults;
  }

  // Step 1: Initial scoring from cache / Nominatim + manual overrides
  const records = [];
  const candidatesBySlug = new Map();

  for (const s of stops) {
    const codes = Array.from(stopRouteCodes.get(s.slug) || []);
    const manual = manualOverrides[s.slug];

    if (manual && Number.isFinite(Number(manual.lat)) && Number.isFinite(Number(manual.lng))) {
      records.push({
        slug: s.slug,
        name: s.name,
        routeCount: s.routeCount || codes.length,
        lat: Number(manual.lat),
        lng: Number(manual.lng),
        source: 'manual',
        confidence: 'manual',
        status: 'ok',
        forWalking: true,
        culprit: false,
        neighbourDistanceKm: null,
        osmUrl: '',
        routeCodes: codes
      });
      continue;
    }

    if (isGenericStopName(s.name)) {
      records.push({
        slug: s.slug,
        name: s.name,
        routeCount: s.routeCount || codes.length,
        lat: null,
        lng: null,
        source: 'osm',
        confidence: 'low',
        status: 'needsManual',
        forWalking: false,
        culprit: false,
        neighbourDistanceKm: null,
        osmUrl: '',
        routeCodes: codes
      });
      continue;
    }

    const query = `${s.name}, Karachi, Pakistan`;
    const rawResults = await queryWithCache(query, 3);
    const { best, validCandidates } = scoreCandidates(s.name, rawResults);
    candidatesBySlug.set(s.slug, validCandidates);

    // Keep low-confidence coordinates null until disambiguation or interpolation validates them
    const acceptedInitial = best.confidence === 'high' || best.confidence === 'medium';

    records.push({
      slug: s.slug,
      name: s.name,
      routeCount: s.routeCount || codes.length,
      lat: acceptedInitial ? best.lat : null,
      lng: acceptedInitial ? best.lng : null,
      source: 'osm',
      confidence: best.confidence,
      status: acceptedInitial ? 'ok' : 'unresolved',
      forWalking: acceptedInitial,
      culprit: false,
      neighbourDistanceKm: null,
      osmUrl: acceptedInitial ? best.osmUrl : '',
      routeCodes: codes
    });
  }

  const recordsBySlug = new Map(records.map((r) => [r.slug, r]));

  // Step 2: Culprit detection on initial high/medium coordinates
  const culprits = detectCulprits(recordsBySlug, normalizedRoutes);

  // Step 3: Route-aware disambiguation (3 passes) using ALL cached candidates
  disambiguateByRouteNeighbors(recordsBySlug, normalizedRoutes, candidatesBySlug, 3);

  // Re-query once with limit=5 for unresolved non-generic stops with < 2 cached candidates
  const requeryTargets = records.filter(
    (r) =>
      (r.status === 'unresolved' || r.status === 'rejected') &&
      r.status !== 'needsManual' &&
      r.source !== 'manual' &&
      (candidatesBySlug.get(r.slug)?.length || 0) < 2
  );

  let requeriedCount = 0;
  for (const rec of requeryTargets) {
    const query = `${rec.name}, Karachi, Pakistan`;
    const limit5Key = `${query}#limit5`;
    const raw5 = await queryWithCache(query, 5, limit5Key);
    if (Array.isArray(raw5) && raw5.length > 0) {
      const { validCandidates } = scoreCandidates(rec.name, raw5);
      if (validCandidates.length > (candidatesBySlug.get(rec.slug)?.length || 0)) {
        candidatesBySlug.set(rec.slug, validCandidates);
      }
    }
    requeriedCount++;
  }

  if (requeriedCount > 0) {
    disambiguateByRouteNeighbors(recordsBySlug, normalizedRoutes, candidatesBySlug, 3);
  }

  function getConfidenceCounts(recs) {
    return {
      high: recs.filter((r) => r.confidence === 'high').length,
      medium: recs.filter((r) => r.confidence === 'medium').length,
      'route-consistent': recs.filter((r) => r.confidence === 'route-consistent').length,
      estimated: recs.filter((r) => r.confidence === 'estimated').length,
      rejected: recs.filter((r) => r.confidence === 'rejected').length,
      manual: recs.filter((r) => r.confidence === 'manual').length,
      unresolved: recs.filter((r) => r.lat === null && r.confidence !== 'rejected').length
    };
  }

  const beforeAliasCounts = getConfidenceCounts(records);

  // Step 3b: Alias re-geocoding for unresolved or rejected stops (up to 3 aliases per stop)
  const stopAliasesBySlug = new Map(stops.map((s) => [s.slug, Array.isArray(s.aliases) ? s.aliases : []]));
  const aliasTasks = [];
  const plannedNewQueries = new Set();

  for (const rec of records) {
    if (rec.status !== 'unresolved' && rec.status !== 'rejected') continue;
    if (rec.source === 'manual') continue;
    const aliases = stopAliasesBySlug.get(rec.slug) || [];
    const normStopName = normalize(rec.name);
    const uniqueAliases = [];
    const seenAliasNorms = new Set([normStopName]);

    for (const a of aliases) {
      const cleanA = String(a || '').trim();
      const normA = normalize(cleanA);
      if (!cleanA || !normA || seenAliasNorms.has(normA)) continue;
      seenAliasNorms.add(normA);
      uniqueAliases.push(cleanA);
      if (uniqueAliases.length >= 3) break;
    }

    for (const alias of uniqueAliases) {
      const query = `${alias}, Karachi, Pakistan`;
      aliasTasks.push({ slug: rec.slug, alias, query });
      if (!Object.prototype.hasOwnProperty.call(cache, query)) {
        plannedNewQueries.add(query);
      }
    }
  }

  console.log(
    `\nAlias re-geocoding: ${plannedNewQueries.size} new Nominatim requests to send (from ${aliasTasks.length} alias queries across unresolved/rejected stops).`
  );
  if (plannedNewQueries.size > 450) {
    console.error(`ERROR: Alias re-geocoding requires ${plannedNewQueries.size} new requests (> 450 limit). Aborting.`);
    process.exit(1);
  }

  for (const task of aliasTasks) {
    const rawResults = await queryWithCache(task.query, 3);
    const { validCandidates } = scoreCandidates(task.alias, rawResults);
    if (validCandidates.length > 0) {
      const existing = candidatesBySlug.get(task.slug) || [];
      candidatesBySlug.set(task.slug, mergeAliasCandidates(existing, validCandidates));
    }
  }

  if (aliasTasks.length > 0) {
    disambiguateByRouteNeighbors(recordsBySlug, normalizedRoutes, candidatesBySlug, 3);
    const postAliasCulprits = detectCulprits(recordsBySlug, normalizedRoutes);
    for (const c of postAliasCulprits) {
      if (!culprits.some((prev) => prev.slug === c.slug)) {
        culprits.push(c);
      }
    }
  }

  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2), 'utf8');

  // Step 4: Interpolation for remaining unresolved/rejected stops
  interpolateUnresolvedStops(recordsBySlug, normalizedRoutes);

  // Final status normalization
  for (const rec of records) {
    if (rec.lat === null || rec.lng === null) {
      rec.forWalking = false;
      if (rec.status !== 'rejected' && rec.status !== 'needsManual') {
        rec.status = 'unresolved';
      }
    }
  }

  // Write stop-coordinates.json (without internal routeCount helper)
  const jsonStops = records.map(({ routeCount: _rc, ...rest }) => rest);
  fs.writeFileSync(OUTPUT_JSON, JSON.stringify({ reviewed: false, stops: jsonStops }, null, 2), 'utf8');

  // Write stop-coordinates-review.csv
  const statusPriority = (st) =>
    st === 'rejected' ? 0 : st === 'needsManual' ? 1 : st === 'unresolved' ? 2 : 3;
  const csvSorted = [...records].sort(
    (a, b) => statusPriority(a.status) - statusPriority(b.status) || b.routeCount - a.routeCount || a.name.localeCompare(b.name)
  );
  const reviewCsvLines = [
    'slug,name,lat,lng,source,confidence,status,forWalking,culprit,neighbourDistanceKm,osmUrl,routeCodes'
  ];
  for (const r of csvSorted) {
    reviewCsvLines.push(
      [
        r.slug,
        r.name,
        r.lat ?? '',
        r.lng ?? '',
        r.source,
        r.confidence,
        r.status,
        r.forWalking,
        r.culprit,
        r.neighbourDistanceKm ?? '',
        r.osmUrl,
        r.routeCodes.join('|')
      ]
        .map(csvEscape)
        .join(',')
    );
  }
  fs.writeFileSync(OUTPUT_CSV, reviewCsvLines.join('\n'), 'utf8');

  // Write manual-priority.csv for stops still unresolved or rejected (or needsManual)
  // Find busiest route and prev/next neighbour names on that route
  const routeLenMap = new Map(normalizedRoutes.map((r) => [r.code, r.stops.length]));
  const neighborBySlug = new Map();
  for (const r of normalizedRoutes) {
    for (let i = 0; i < r.stops.length; i++) {
      const slug = r.stops[i].slug;
      const prev = i > 0 ? r.stops[i - 1].name : '';
      const next = i < r.stops.length - 1 ? r.stops[i + 1].name : '';
      const prevEntry = neighborBySlug.get(slug);
      const score = r.stops.length;
      if (!prevEntry || score > prevEntry.score) {
        neighborBySlug.set(slug, { score, prev, next });
      }
    }
  }

  const manualCandidates = records
    .filter((r) => r.lat === null || r.lng === null || r.status === 'rejected' || r.status === 'unresolved' || r.status === 'needsManual')
    .sort((a, b) => b.routeCount - a.routeCount || a.name.localeCompare(b.name));

  const manualCsvLines = [
    'slug,name,routeCount,routeCodes,prevNeighbour,nextNeighbour,openStreetMapSearchUrl,latlng'
  ];
  for (const r of manualCandidates) {
    const nb = neighborBySlug.get(r.slug) || { prev: '', next: '' };
    const sortedCodes = [...r.routeCodes].sort((a, b) => (routeLenMap.get(b) || 0) - (routeLenMap.get(a) || 0));
    const osmSearchUrl = `https://www.openstreetmap.org/search?query=${encodeURIComponent(`${r.name} Karachi`)}`;
    manualCsvLines.push(
      [
        r.slug,
        r.name,
        r.routeCount,
        sortedCodes.join('|'),
        nb.prev,
        nb.next,
        osmSearchUrl,
        ''
      ]
        .map(csvEscape)
        .join(',')
    );
  }
  fs.writeFileSync(MANUAL_PRIORITY_CSV, manualCsvLines.join('\n'), 'utf8');

  // Step 5: Report metrics
  const counts = getConfidenceCounts(records);

  const walkingUsable = records.filter((r) => r.forWalking === true && r.lat !== null).length;
  const walkingPct = ((walkingUsable / Math.max(1, records.length)) * 100).toFixed(1);

  let routes80Pct = 0;
  let routesLt2 = 0;
  for (const r of normalizedRoutes) {
    const withCoord = r.stops.filter((st) => {
      const rec = recordsBySlug.get(st.slug);
      return rec && rec.lat !== null && rec.lng !== null;
    }).length;
    if (r.stops.length > 0 && withCoord / r.stops.length >= 0.8) routes80Pct++;
    if (withCoord < 2) routesLt2++;
  }

  console.log('\n=== TASK A3 GEOCODE QUALITY REPORT ===');
  console.log(`New Nominatim requests made: ${networkCalls}`);
  console.log(`Total stops: ${records.length}`);
  console.log('Counts per confidence (BEFORE alias re-geocoding & interpolation -> AFTER):');
  for (const key of ['high', 'medium', 'route-consistent', 'estimated', 'rejected', 'manual', 'unresolved']) {
    console.log(`  ${key.padEnd(18)} ${beforeAliasCounts[key]} -> ${counts[key]}`);
  }
  console.log(`Walking coverage (high + medium + route-consistent + manual): ${walkingUsable} / ${records.length} (${walkingPct}%)`);
  console.log(`Route-level map coverage (>= 80% stops with any coordinate): ${routes80Pct} / ${normalizedRoutes.length}`);
  console.log(`Routes with < 2 stops having coordinates: ${routesLt2} / ${normalizedRoutes.length}`);

  const spotSlugs = ['bahria-university', 'yousuf-goth', 'new-town', 'naval-colony', 'hasan-square'];
  console.log('\n--- Spot Check: 5 Requested Stops ---');
  for (const slug of spotSlugs) {
    const rec = recordsBySlug.get(slug);
    if (!rec) {
      console.log(`- ${slug}: NOT FOUND`);
    } else {
      console.log(
        `- ${rec.name} (${rec.slug}): lat=${rec.lat}, lng=${rec.lng}, source=${rec.source}, confidence=${rec.confidence}, status=${rec.status}, forWalking=${rec.forWalking}`
      );
    }
  }

  console.log(`\n--- Culprits Detected (${culprits.length}) ---`);
  culprits.forEach((c, idx) => {
    const finalRec = recordsBySlug.get(c.slug);
    const rescued = finalRec && finalRec.confidence === 'route-consistent' ? ' [RESCUED by route-consistent candidate]' : '';
    console.log(
      `${idx + 1}. ${c.name} (${c.slug}): chosen (${c.chosenCoordinate.lat}, ${c.chosenCoordinate.lng}), median=${c.medianNeighborKm} km, max=${c.maxNeighborKm} km, routes=[${c.routes.join(', ')}]${rescued}`
    );
  });

  const topUnresolved = manualCandidates.slice(0, 25);
  console.log(`\n--- Top ${topUnresolved.length} Most Important Unresolved/Rejected Stops (by routeCount) ---`);
  topUnresolved.forEach((u, idx) => {
    console.log(
      `${idx + 1}. ${u.name} (${u.slug}) [routeCount=${u.routeCount}, status=${u.status}, routes=${u.routeCodes.join(', ')}]`
    );
  });

  const rcSamples = records.filter((r) => r.confidence === 'route-consistent');
  const pickedRc = [];
  const usedIdx = new Set();
  while (pickedRc.length < Math.min(15, rcSamples.length)) {
    const idx = Math.floor(Math.random() * rcSamples.length);
    if (!usedIdx.has(idx)) {
      usedIdx.add(idx);
      pickedRc.push(rcSamples[idx]);
    }
  }
  console.log(`\n--- ${pickedRc.length} Random route-consistent Samples ---`);
  pickedRc.forEach((p, idx) => {
    console.log(`${idx + 1}. ${p.name} (${p.lat}, ${p.lng}, avgNeighbor=${p.neighbourDistanceKm} km) -> ${p.osmUrl}`);
  });
}

async function main() {
  if (!MONGO_URI) {
    console.error('ERROR: MONGO_URI is not defined in server/.env');
    process.exit(1);
  }

  const args = process.argv.slice(2);
  const applyMode = args.includes('--apply');
  const rollbackIdx = args.indexOf('--rollback');

  const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  await client.connect();

  try {
    if (rollbackIdx !== -1) {
      const backupArg = args[rollbackIdx + 1];
      if (!backupArg) {
        console.error('ERROR: --rollback requires <backupfile> argument.');
        process.exit(1);
      }
      await runRollback(client, backupArg);
    } else if (applyMode) {
      await runApply(client);
    } else {
      await runDryRun(client);
    }
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
