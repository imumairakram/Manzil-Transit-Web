const fs = require('fs');
const path = require('path');
const { MongoClient, ObjectId } = require('mongodb');
const { normalize, normalizeLoose } = require('../src/utils/normalize');
const slugify = require('../src/utils/slugify');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = process.env.DB_NAME || 'manzil_db';
const MERGE_MAP_FILE = path.resolve(__dirname, 'data/stop-merge-map.json');
const APPLY = process.argv.includes('--apply');

const TARGET_ROUTES = [
  // Pink Bus (Women-only)
  { slug: 'pink-r1', category: 'pink_bus' },
  { slug: 'pink-r2', category: 'pink_bus' },
  { slug: 'pink-r3', category: 'pink_bus' },
  { slug: 'pink-r9', category: 'pink_bus' },
  { slug: 'pink-r10', category: 'pink_bus' },
  // Double Decker
  { slug: 'dd01', category: 'double_decker' },
  // Named Fleet
  { slug: 'mashriq', category: 'named_route' },
  { slug: 'muslim', category: 'named_route' },
  { slug: 'new-afridi', category: 'named_route' },
  { slug: 'super-hasanzai', category: 'named_route' },
  { slug: '7-star', category: 'named_route' },
  { slug: 'shiraz', category: 'named_route' },
  { slug: 'mashallah', category: 'named_route' },
  { slug: 'abdullah', category: 'named_route' },
  { slug: 'al-qadri', category: 'named_route' },
  { slug: 'rind', category: 'named_route' }
];

const CATEGORY_META = {
  red_bus: { name: 'Red Bus (Peoples Bus)', nameUr: 'ریڈ بس (پیپلز بس)', shortName: 'Red Bus', group: 'red', sortOrder: 1, womenOnly: false },
  ev_bus: { name: 'EV Bus', nameUr: 'ای وی بس', shortName: 'EV', group: 'ev', sortOrder: 2, womenOnly: false },
  pink_bus: { name: 'Pink Bus (Women-only)', nameUr: 'پنک بس (خواتین)', shortName: 'Pink Bus', group: 'pink', sortOrder: 3, womenOnly: true },
  brt: { name: 'BRT Line', nameUr: 'بی آر ٹی لائن', shortName: 'BRT', group: 'brt', sortOrder: 4, womenOnly: false },
  double_decker: { name: 'Double Decker Bus', nameUr: 'ڈبل ڈیکر بس', shortName: 'Double Decker', group: 'double_decker', sortOrder: 5, womenOnly: false },
  mini_bus: { name: 'Mini Bus', nameUr: 'منی بس', shortName: 'Mini', group: 'local', sortOrder: 6, womenOnly: false },
  coach: { name: 'Coach Bus', nameUr: 'کوچ بس', shortName: 'Coach', group: 'local', sortOrder: 7, womenOnly: false },
  named_route: { name: 'Named Fleet', nameUr: 'نامزد بس', shortName: 'Named', group: 'other', sortOrder: 8, womenOnly: false },
  other: { name: 'Other Bus', nameUr: 'دیگر بس', shortName: 'Other', group: 'other', sortOrder: 9, womenOnly: false }
};

function decodeEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

function parseFareText(fareText) {
  const nums = String(fareText || '').match(/\d+/g);
  if (!nums || nums.length === 0) return { min: 50, max: 100, currency: 'PKR', isEstimate: true };
  const min = Number(nums[0]);
  const max = nums.length >= 2 ? Number(nums[1]) : min;
  return { min, max, currency: 'PKR', isEstimate: true };
}

async function scrapeRoute({ slug, category }) {
  const url = `https://www.rastayaar.com/routes/${slug}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const html = await res.text();

  const codeMatch = html.match(/<header[^>]*>[\s\S]*?<span[^>]*font-display[^>]*>([^<]+)<\/span>/i);
  const code = codeMatch ? decodeEntities(codeMatch[1].trim()) : slug;

  const fareMatch = html.match(/<p[^>]*font-display[^>]*text-primary[^>]*>([^<]+)<\/p>/i);
  const fareText = fareMatch ? decodeEntities(fareMatch[1].trim()) : 'Estimated Rs. 80 – 120';
  const fare = parseFareText(fareText);

  const noteMatch = html.match(/<strong>Community route update[\s\S]*?<\/strong>([^<]+)<\/p>/i);
  const dataNote = noteMatch ? decodeEntities(noteMatch[1].trim()) : null;

  const isBidirectional = html.includes('Return direction') || html.includes('isBidirectional');

  const olMatch = html.match(/<ol[^>]*>([\s\S]*?)<\/ol>/i);
  const stops = [];
  if (olMatch) {
    const liMatches = olMatch[1].matchAll(/<a[^>]*href="\/areas\/[^"]+"[^>]*>[\s\S]*?<\/span>([\s\S]*?)<\/a>/gi);
    for (const m of liMatches) {
      const name = decodeEntities(m[1].replace(/<[^>]+>/g, '').trim());
      if (name) stops.push(name);
    }
  }

  return {
    slug,
    code,
    category,
    fare,
    fareText,
    dataNote,
    isBidirectional,
    stops
  };
}

async function main() {
  const scraped = [];
  for (const target of TARGET_ROUTES) {
    const data = await scrapeRoute(target);
    scraped.push(data);
    console.log(
      `[${data.category}] ${data.code} (${data.slug}): ${data.stops.length} stops, ${data.fareText}, bidirectional=${data.isBidirectional}`
    );
  }

  if (!APPLY) {
    console.log(`\nDRY-RUN complete (${scraped.length} routes scraped). Pass --apply to store into MongoDB Atlas.`);
    return;
  }

  if (!MONGO_URI) throw new Error('MONGO_URI is not set in server/.env');
  const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 10000 });

  try {
    await client.connect();
    const db = client.db(DB_NAME);

    // Load existing stops & routes
    const existingStops = await db.collection('stops').find({}).toArray();
    const existingV2Routes = await db.collection('bus_routes_v2').find({}).toArray();
    const existingLegacyRoutes = await db.collection('bus_routes').find({}).toArray();

    // Map existing stops by normalizeLoose(name) and aliases
    const looseToStop = new Map();
    const usedSlugs = new Set();
    const usedNormalized = new Set();

    for (const s of existingStops) {
      usedSlugs.add(s.slug);
      usedNormalized.add(s.normalized);
      looseToStop.set(normalizeLoose(s.name), s);
      for (const a of s.aliases || []) {
        looseToStop.set(normalizeLoose(a), s);
      }
    }

    function getOrCreateStop(rawName) {
      const clean = String(rawName).trim();
      const loose = normalizeLoose(clean);
      const existing = looseToStop.get(loose);
      if (existing) {
        if (existing.name !== clean && !(existing.aliases || []).includes(clean)) {
          existing.aliases = [...(existing.aliases || []), clean];
          const norm = normalize(clean);
          if (norm && !(existing.searchTerms || []).includes(norm)) {
            existing.searchTerms = [...(existing.searchTerms || []), norm];
          }
        }
        return existing;
      }

      const baseSlug = slugify(clean) || 'stop';
      let slug = baseSlug;
      let sfx = 2;
      while (usedSlugs.has(slug)) slug = `${baseSlug}-${sfx++}`;
      usedSlugs.add(slug);

      const baseNorm = normalize(clean) || slug;
      let norm = baseNorm;
      let nsfx = 2;
      while (usedNormalized.has(norm)) norm = `${baseNorm} ${nsfx++}`;
      usedNormalized.add(norm);

      const newStop = {
        _id: new ObjectId(),
        slug,
        name: clean,
        nameUr: null,
        aliases: [],
        normalized: norm,
        searchTerms: [normalize(clean)].filter(Boolean),
        routeIds: [],
        routeCount: 0,
        relatedStopIds: [],
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date()
      };
      existingStops.push(newStop);
      looseToStop.set(loose, newStop);
      return newStop;
    }

    // Remove any existing route with matching slug or matching code (e.g. Sheraz/Shiraz in coach)
    const scrapedSlugs = new Set(scraped.map((r) => r.slug));
    const scrapedCodesNorm = new Set(scraped.map((r) => normalizeLoose(r.code)));
    // Sheraz <-> Shiraz spelling variant
    scrapedCodesNorm.add('sheraz');

    const keptV2 = existingV2Routes.filter(
      (r) => !scrapedSlugs.has(r.slug) && !(r.category === 'coach' && scrapedCodesNorm.has(normalizeLoose(r.code)))
    );
    const keptLegacy = existingLegacyRoutes.filter(
      (r) => !scrapedSlugs.has(r.slug) && !(r.category === 'coach' && scrapedCodesNorm.has(normalizeLoose(r.code)))
    );

    let nextRouteId = Math.max(0, ...keptV2.map((r) => r.routeId || 0)) + 1;

    for (const sr of scraped) {
      const meta = CATEGORY_META[sr.category];
      const newRouteId = new ObjectId();
      const routeStops = [];
      const routeStopIds = [];

      sr.stops.forEach((rawName, idx) => {
        const stopDoc = getOrCreateStop(rawName);
        routeStops.push({ stopId: stopDoc._id, name: stopDoc.name, order: idx + 1 });
        routeStopIds.push(stopDoc._id);
      });

      const firstStop = routeStops[0];
      const lastStop = routeStops[routeStops.length - 1];
      const isCircular = routeStops.length > 1 && String(firstStop.stopId) === String(lastStop.stopId);

      const rid = nextRouteId++;

      keptV2.push({
        _id: newRouteId,
        routeId: rid,
        code: sr.code,
        slug: sr.slug,
        category: sr.category,
        categoryName: meta.name,
        categoryShort: meta.shortName,
        fare: sr.fare,
        origin: { stopId: firstStop.stopId, name: firstStop.name },
        destination: { stopId: lastStop.stopId, name: lastStop.name },
        stops: routeStops,
        stopIds: routeStopIds,
        stopCount: routeStops.length,
        isBidirectional: sr.isBidirectional,
        isCircular,
        womenOnly: meta.womenOnly,
        hours: { first: null, last: null, frequencyMin: null },
        isActive: true,
        dataNote: sr.dataNote,
        source: 'rastayaar.com',
        createdAt: new Date(),
        updatedAt: new Date()
      });

      keptLegacy.push({
        routeId: rid,
        code: sr.code,
        slug: sr.slug,
        category: sr.category,
        categoryName: meta.name,
        categoryShort: meta.shortName,
        fare: sr.fareText,
        origin: firstStop.name,
        destination: lastStop.name,
        totalStops: routeStops.length,
        stops: routeStops.map((s) => s.name),
        bidirectional: sr.isBidirectional,
        dataNote: sr.dataNote,
        source: 'rastayaar.com',
        createdAt: new Date(),
        updatedAt: new Date()
      });
    }

    // Recompute stop routeIds and routeCount across all keptV2 routes
    const stopById = new Map(existingStops.map((s) => [String(s._id), s]));
    for (const s of existingStops) {
      s.routeIds = [];
      s.routeCount = 0;
    }
    for (const r of keptV2) {
      for (const sid of r.stopIds) {
        const s = stopById.get(String(sid));
        if (s && !s.routeIds.some((id) => String(id) === String(r._id))) {
          s.routeIds.push(r._id);
        }
      }
    }
    for (const s of existingStops) {
      s.routeCount = s.routeIds.length;
    }

    // Re-link relatedStopIds via stop-merge-map.json
    if (fs.existsSync(MERGE_MAP_FILE)) {
      const mergeMap = JSON.parse(fs.readFileSync(MERGE_MAP_FILE, 'utf8'));
      const mergeGroups = (mergeMap.groups || []).filter((g) => g.suggestion === 'merge');
      const nameToStopDoc = new Map();
      for (const s of existingStops) {
        nameToStopDoc.set(s.name, s);
        for (const a of s.aliases || []) nameToStopDoc.set(a, s);
      }
      for (const grp of mergeGroups) {
        const matched = Array.from(new Set((grp.variants || []).map((v) => nameToStopDoc.get(v)).filter(Boolean)));
        if (matched.length < 2) continue;
        for (const doc of matched) {
          const otherIds = matched.filter((d) => String(d._id) !== String(doc._id)).map((d) => d._id);
          const existingSet = new Set((doc.relatedStopIds || []).map((id) => String(id)));
          for (const oid of otherIds) {
            if (!existingSet.has(String(oid))) {
              doc.relatedStopIds.push(oid);
              existingSet.add(String(oid));
            }
          }
        }
      }
    }

    // Recompute categories
    const catStats = new Map();
    for (const r of keptV2) {
      if (!catStats.has(r.category)) {
        catStats.set(r.category, { count: 0, minFare: Infinity, maxFare: -Infinity });
      }
      const cs = catStats.get(r.category);
      cs.count += 1;
      cs.minFare = Math.min(cs.minFare, r.fare?.min ?? 0);
      cs.maxFare = Math.max(cs.maxFare, r.fare?.max ?? 0);
    }

    const categoryDocs = Object.entries(CATEGORY_META).map(([key, meta]) => {
      const stats = catStats.get(key) || { count: 0, minFare: 0, maxFare: 0 };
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

    // Write back cleanly
    await db.collection('categories').deleteMany({});
    await db.collection('stops').deleteMany({});
    await db.collection('bus_routes_v2').deleteMany({});
    await db.collection('bus_routes').deleteMany({});

    await db.collection('categories').insertMany(categoryDocs);
    await db.collection('stops').insertMany(existingStops);
    await db.collection('bus_routes_v2').insertMany(keptV2);
    await db.collection('bus_routes').insertMany(keptLegacy);

    console.log(
      `\nAPPLIED: ${categoryDocs.length} categories, ${existingStops.length} stops, ${keptV2.length} bus_routes_v2, ${keptLegacy.length} bus_routes.`
    );
    console.log('Category counts:', categoryDocs.map((c) => `${c.key}=${c.routeCount}`).join(', '));
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
