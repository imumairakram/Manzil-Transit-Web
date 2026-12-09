const fs = require('fs');
const path = require('path');
const { MongoClient, ObjectId } = require('mongodb');
const { normalize, normalizeLoose } = require('../src/utils/normalize');
const slugify = require('../src/utils/slugify');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = process.env.DB_NAME || 'manzil_db';
const TXT_FILE = path.resolve(__dirname, '../../assets_backup/Bus Stops and routes.txt');
const MERGE_MAP_FILE = path.resolve(__dirname, 'data/stop-merge-map.json');
const BACKUP_FILE = path.resolve(__dirname, '../backups/pre_txt_import_backup.json');

const APPLY = process.argv.includes('--apply');

const SECTION_TO_CATEGORY = {
  'Mini Bus Routes': 'mini_bus',
  'Coach Bus Routes': 'coach',
  'Other Bus Routes': 'other',
  'Red Bus Routes': 'red_bus',
  'EV Bus Routes': 'ev_bus',
  'Pink Bus Routes': 'pink_bus',
  'Double Decker Routes': 'double_decker',
  'BRT Line Routes': 'brt'
};

const CATEGORY_META = {
  red_bus: { name: 'Red Bus (Peoples Bus)', nameUr: 'ریڈ بس (پیپلز بس)', shortName: 'Red Bus', group: 'red', sortOrder: 1, womenOnly: false, fare: { min: 80, max: 120, currency: 'PKR', isEstimate: true } },
  ev_bus: { name: 'EV Bus', nameUr: 'ای وی بس', shortName: 'EV', group: 'ev', sortOrder: 2, womenOnly: false, fare: { min: 80, max: 80, currency: 'PKR', isEstimate: true } },
  pink_bus: { name: 'Pink Bus (Women-only)', nameUr: 'پنک بس (خواتین)', shortName: 'Pink Bus', group: 'pink', sortOrder: 3, womenOnly: true, fare: { min: 80, max: 120, currency: 'PKR', isEstimate: true } },
  brt: { name: 'BRT Line', nameUr: 'بی آر ٹی لائن', shortName: 'BRT', group: 'brt', sortOrder: 4, womenOnly: false, fare: { min: 80, max: 120, currency: 'PKR', isEstimate: true } },
  double_decker: { name: 'Double Decker Bus', nameUr: 'ڈبل ڈیکر بس', shortName: 'Double Decker', group: 'double_decker', sortOrder: 5, womenOnly: false, fare: { min: 80, max: 80, currency: 'PKR', isEstimate: true } },
  mini_bus: { name: 'Mini Bus', nameUr: 'منی بس', shortName: 'Mini', group: 'local', sortOrder: 6, womenOnly: false, fare: { min: 30, max: 150, currency: 'PKR', isEstimate: true } },
  coach: { name: 'Coach Bus', nameUr: 'کوچ بس', shortName: 'Coach', group: 'local', sortOrder: 7, womenOnly: false, fare: { min: 30, max: 150, currency: 'PKR', isEstimate: true } },
  named_route: { name: 'Named Fleet', nameUr: 'نامزد بس', shortName: 'Named', group: 'other', sortOrder: 8, womenOnly: false, fare: { min: 30, max: 150, currency: 'PKR', isEstimate: true } },
  other: { name: 'Other Bus', nameUr: 'دیگر بس', shortName: 'Other', group: 'other', sortOrder: 9, womenOnly: false, fare: { min: 30, max: 150, currency: 'PKR', isEstimate: true } }
};

function parseStopsString(rawStopsStr) {
  const parts = rawStopsStr
    .split('·')
    .map((s) => s.trim())
    .filter(Boolean);

  // Handle "Lee Market to Hub Chowki" (single segment with " to ")
  if (parts.length === 1 && /\s+to\s+/i.test(parts[0])) {
    return parts[0]
      .split(/\s+to\s+/i)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return parts;
}

function parseTxtFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);

  let currentCategory = null;
  let pendingCode = null;
  const parsedRoutes = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (SECTION_TO_CATEGORY[line]) {
      currentCategory = SECTION_TO_CATEGORY[line];
      pendingCode = null;
      continue;
    }

    if (!currentCategory) continue;

    if (pendingCode) {
      const stops = parseStopsString(line);
      parsedRoutes.push({ code: pendingCode, category: currentCategory, rawStops: stops });
      pendingCode = null;
      continue;
    }

    const colonIdx = line.indexOf(':');
    if (colonIdx !== -1) {
      const code = line.slice(0, colonIdx).trim();
      const rest = line.slice(colonIdx + 1).trim();
      if (rest) {
        const stops = parseStopsString(rest);
        parsedRoutes.push({ code, category: currentCategory, rawStops: stops });
      } else {
        pendingCode = code;
      }
    }
  }

  return parsedRoutes;
}

async function main() {
  if (!fs.existsSync(TXT_FILE)) {
    throw new Error(`Input file not found: ${TXT_FILE}`);
  }

  const parsedRoutes = parseTxtFile(TXT_FILE);
  console.log(`Parsed ${parsedRoutes.length} routes from ${path.basename(TXT_FILE)}`);

  // Count per category
  const catCounts = {};
  for (const r of parsedRoutes) {
    catCounts[r.category] = (catCounts[r.category] || 0) + 1;
  }
  console.log('Routes by category:', catCounts);

  // Check for empty/short routes
  for (const r of parsedRoutes) {
    if (r.rawStops.length < 2) {
      console.warn(`WARNING: Route ${r.code} has < 2 stops:`, r.rawStops);
    }
  }

  // Build stop frequency & Level 1 auto-merge (normalizeLoose)
  const stopFreq = new Map();
  for (const r of parsedRoutes) {
    for (const s of r.rawStops) {
      stopFreq.set(s, (stopFreq.get(s) || 0) + 1);
    }
  }

  const level1Groups = new Map();
  for (const raw of stopFreq.keys()) {
    const key = normalizeLoose(raw);
    if (!level1Groups.has(key)) level1Groups.set(key, []);
    level1Groups.get(key).push(raw);
  }

  const rawToCanonical = new Map();
  const canonicalVariants = new Map();

  for (const variants of level1Groups.values()) {
    variants.sort((a, b) => (stopFreq.get(b) || 0) - (stopFreq.get(a) || 0) || a.localeCompare(b));
    const canonical = variants[0];
    canonicalVariants.set(canonical, new Set(variants));
    for (const v of variants) {
      rawToCanonical.set(v, canonical);
    }
  }

  // Create Stop docs
  const stopDocs = [];
  const canonicalToStopDoc = new Map();
  const usedSlugs = new Set();
  const usedNormalized = new Set();

  for (const canonical of canonicalVariants.keys()) {
    const baseSlug = slugify(canonical) || 'stop';
    let slug = baseSlug;
    let suffix = 2;
    while (usedSlugs.has(slug)) {
      slug = `${baseSlug}-${suffix++}`;
    }
    usedSlugs.add(slug);

    const baseNorm = normalize(canonical) || slug;
    let norm = baseNorm;
    let nSuffix = 2;
    while (usedNormalized.has(norm)) {
      norm = `${baseNorm} ${nSuffix++}`;
    }
    usedNormalized.add(norm);

    const variants = Array.from(canonicalVariants.get(canonical));
    const aliases = variants.filter((v) => v !== canonical);
    const searchTerms = Array.from(new Set(variants.map((v) => normalize(v)).filter(Boolean)));

    const stopDoc = {
      _id: new ObjectId(),
      slug,
      name: canonical,
      nameUr: null,
      aliases,
      normalized: norm,
      searchTerms,
      routeIds: [],
      routeCount: 0,
      relatedStopIds: [],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    stopDocs.push(stopDoc);
    canonicalToStopDoc.set(canonical, stopDoc);
  }

  // Link related stops using stop-merge-map.json if present
  let relatedGroupsLinked = 0;
  if (fs.existsSync(MERGE_MAP_FILE)) {
    const mergeMap = JSON.parse(fs.readFileSync(MERGE_MAP_FILE, 'utf8'));
    const mergeGroups = (mergeMap.groups || []).filter((g) => g.suggestion === 'merge');
    const nameToStopDoc = new Map();
    for (const s of stopDocs) {
      nameToStopDoc.set(s.name, s);
      for (const a of s.aliases) nameToStopDoc.set(a, s);
    }

    for (const grp of mergeGroups) {
      const matchedDocs = Array.from(
        new Set((grp.variants || []).map((v) => nameToStopDoc.get(v)).filter(Boolean))
      );
      if (matchedDocs.length < 2) continue;
      relatedGroupsLinked++;
      for (const doc of matchedDocs) {
        const otherIds = matchedDocs
          .filter((d) => String(d._id) !== String(doc._id))
          .map((d) => d._id);
        const existingSet = new Set(doc.relatedStopIds.map((id) => String(id)));
        for (const oid of otherIds) {
          if (!existingSet.has(String(oid))) {
            doc.relatedStopIds.push(oid);
            existingSet.add(String(oid));
          }
        }
      }
    }
  }

  // Build legacy bus_routes and v2 bus_routes_v2 docs
  const legacyRouteDocs = [];
  const v2RouteDocs = [];
  const categoryStats = new Map();
  const usedRouteSlugs = new Set();

  parsedRoutes.forEach((r, idx) => {
    const meta = CATEGORY_META[r.category];
    const baseSlug = slugify(r.code) || `route-${idx + 1}`;
    let slug = baseSlug;
    let sfx = 2;
    while (usedRouteSlugs.has(slug)) {
      slug = `${baseSlug}-${sfx++}`;
    }
    usedRouteSlugs.add(slug);

    const newRouteId = new ObjectId();
    const routeStops = [];
    const routeStopIds = [];

    r.rawStops.forEach((raw, sIdx) => {
      const canonical = rawToCanonical.get(raw) || raw;
      const stopDoc = canonicalToStopDoc.get(canonical);
      if (!stopDoc) return;
      if (!stopDoc.routeIds.some((id) => String(id) === String(newRouteId))) {
        stopDoc.routeIds.push(newRouteId);
      }
      routeStops.push({
        stopId: stopDoc._id,
        name: stopDoc.name,
        order: sIdx + 1
      });
      routeStopIds.push(stopDoc._id);
    });

    const firstStop = routeStops[0];
    const lastStop = routeStops[routeStops.length - 1];
    const isCircular = routeStops.length > 1 && String(firstStop.stopId) === String(lastStop.stopId);

    if (!categoryStats.has(r.category)) {
      categoryStats.set(r.category, { count: 0, minFare: meta.fare.min, maxFare: meta.fare.max });
    }
    categoryStats.get(r.category).count += 1;

    const fareStr =
      meta.fare.min === meta.fare.max
        ? `Estimated Rs. ${meta.fare.min}`
        : `Estimated Rs. ${meta.fare.min} – ${meta.fare.max}`;

    legacyRouteDocs.push({
      routeId: idx + 1,
      code: r.code,
      slug,
      category: r.category,
      categoryName: meta.name,
      categoryShort: meta.shortName,
      fare: fareStr,
      origin: firstStop.name,
      destination: lastStop.name,
      totalStops: routeStops.length,
      stops: routeStops.map((s) => s.name),
      bidirectional: true,
      dataNote: null,
      source: 'Bus Stops and routes.txt',
      createdAt: new Date(),
      updatedAt: new Date()
    });

    v2RouteDocs.push({
      _id: newRouteId,
      routeId: idx + 1,
      code: r.code,
      slug,
      category: r.category,
      categoryName: meta.name,
      categoryShort: meta.shortName,
      fare: meta.fare,
      origin: { stopId: firstStop.stopId, name: firstStop.name },
      destination: { stopId: lastStop.stopId, name: lastStop.name },
      stops: routeStops,
      stopIds: routeStopIds,
      stopCount: routeStops.length,
      isBidirectional: true,
      isCircular,
      womenOnly: meta.womenOnly,
      hours: { first: null, last: null, frequencyMin: null },
      isActive: true,
      dataNote: null,
      source: 'Bus Stops and routes.txt',
      createdAt: new Date(),
      updatedAt: new Date()
    });
  });

  for (const s of stopDocs) {
    s.routeCount = s.routeIds.length;
  }

  const categoryDocs = Object.entries(CATEGORY_META).map(([key, meta]) => {
    const stats = categoryStats.get(key) || { count: 0, minFare: meta.fare.min, maxFare: meta.fare.max };
    return {
      _id: new ObjectId(),
      key,
      name: meta.name,
      nameUr: meta.nameUr,
      shortName: meta.shortName,
      group: meta.group,
      fareRange: {
        min: stats.minFare,
        max: stats.maxFare,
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

  console.log(`Stops after Level 1 merge: ${stopDocs.length} (from ${stopFreq.size} raw names)`);
  console.log(`Related stop groups linked: ${relatedGroupsLinked}`);
  console.log(`Categories: ${categoryDocs.length}, Routes: ${v2RouteDocs.length}`);

  if (!APPLY) {
    console.log('DRY-RUN complete. Pass --apply to replace MongoDB Atlas data.');
    return;
  }

  if (!MONGO_URI) {
    throw new Error('MONGO_URI is not set in server/.env');
  }

  const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    const db = client.db(DB_NAME);

    // Backup existing collections first
    const existingBackup = {
      exportedAt: new Date().toISOString(),
      bus_routes: await db.collection('bus_routes').find({}).toArray(),
      bus_routes_v2: await db.collection('bus_routes_v2').find({}).toArray(),
      stops: await db.collection('stops').find({}).toArray(),
      categories: await db.collection('categories').find({}).toArray()
    };
    fs.mkdirSync(path.dirname(BACKUP_FILE), { recursive: true });
    fs.writeFileSync(BACKUP_FILE, JSON.stringify(existingBackup, null, 2), 'utf8');
    console.log(`Backed up old data to ${BACKUP_FILE}`);

    // Remove all old data from Atlas
    const allCols = await db.listCollections().toArray();
    for (const col of allCols) {
      const name = col.name;
      if (['bus_routes', 'bus_routes_v2', 'stops', 'categories'].includes(name)) {
        const res = await db.collection(name).deleteMany({});
        console.log(`Cleared ${name}: deleted ${res.deletedCount} documents`);
      } else {
        await db.collection(name).drop();
        console.log(`Dropped old collection: ${name}`);
      }
    }

    // Insert new data
    await db.collection('categories').insertMany(categoryDocs);
    await db.collection('stops').insertMany(stopDocs);
    await db.collection('bus_routes_v2').insertMany(v2RouteDocs);
    await db.collection('bus_routes').insertMany(legacyRouteDocs);

    console.log(
      `UPLOADED: ${categoryDocs.length} categories, ${stopDocs.length} stops, ${v2RouteDocs.length} bus_routes_v2, ${legacyRouteDocs.length} bus_routes.`
    );
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
