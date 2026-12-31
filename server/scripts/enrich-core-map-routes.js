/**
 * Enriches client/src/data/karachi-bus-map.json so all 24 core transit routes
 * (red_bus: 11, pink_bus: 5, ev_bus: 5, double_decker: 1, brt: 2) are present
 * with every trusted (status: "ok") stop coordinate from stop-coordinates.json.
 *
 * - Adds missing route R-14 (red_bus) road-snapped via OSRM (max 1 req/sec, cached).
 * - Backfills missing status:"ok" points into existing routes in DB stop order
 *   without overwriting their existing road-snapped paths.
 * - Never uses rejected or unresolved coordinates.
 * - Saves a backup of karachi-bus-map.json before writing.
 */

const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const MAP_JSON_PATH = path.resolve(__dirname, '../../client/src/data/karachi-bus-map.json');
const BACKUP_PATH = path.resolve(__dirname, '../backups/karachi-bus-map.pre-r14-backup.json');
const STOP_COORDS_PATH = path.resolve(__dirname, 'data/stop-coordinates.json');
const OSRM_CACHE_PATH = path.resolve(__dirname, 'data/.osrm-cache.json');

const CORE_CATEGORIES = ['red_bus', 'pink_bus', 'ev_bus', 'double_decker', 'brt'];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function haversineKm(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function polylineLengthKm(coords) {
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    total += haversineKm(coords[i - 1], coords[i]);
  }
  return total;
}

function simplifyPath(coords, maxPts = 90) {
  if (coords.length <= maxPts) return coords;
  const step = (coords.length - 1) / (maxPts - 1);
  const out = [];
  for (let i = 0; i < maxPts - 1; i++) {
    out.push(coords[Math.round(i * step)]);
  }
  out.push(coords[coords.length - 1]);
  return out;
}

async function fetchOsrmRoute(pointsLatLng, cache) {
  const coordStr = pointsLatLng.map(([lat, lng]) => `${lng.toFixed(5)},${lat.toFixed(5)}`).join(';');
  const key = `r14:${coordStr}`;
  if (cache[key]) {
    console.log('OSRM cache hit for R-14');
    return cache[key];
  }

  const url = `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`;
  console.log(`Requesting OSRM for R-14 (${pointsLatLng.length} trusted stops)...`);
  await sleep(1100);
  const res = await fetch(url, {
    headers: { 'User-Agent': 'ManzilKarachiTransitMapBuilder/1.0' }
  });
  if (!res.ok) {
    throw new Error(`OSRM HTTP ${res.status}`);
  }
  const json = await res.json();
  const raw = json?.routes?.[0]?.geometry?.coordinates;
  if (!Array.isArray(raw) || raw.length < 2) {
    throw new Error('OSRM returned empty geometry');
  }
  const latLng = raw.map(([lng, lat]) => [Number(lat.toFixed(5)), Number(lng.toFixed(5))]);
  cache[key] = latLng;
  fs.writeFileSync(OSRM_CACHE_PATH, JSON.stringify(cache), 'utf8');
  return latLng;
}

async function main() {
  const mapJson = JSON.parse(fs.readFileSync(MAP_JSON_PATH, 'utf8'));
  const stopCoordsJson = JSON.parse(fs.readFileSync(STOP_COORDS_PATH, 'utf8'));
  const osrmCache = fs.existsSync(OSRM_CACHE_PATH)
    ? JSON.parse(fs.readFileSync(OSRM_CACHE_PATH, 'utf8'))
    : {};

  // Build trusted-only coordinate map (status === "ok" strictly!)
  const scEntries = Array.isArray(stopCoordsJson.stops)
    ? stopCoordsJson.stops
    : Object.entries(stopCoordsJson.stops).map(([slug, v]) => ({ slug, ...v }));
  const trustedBySlug = new Map();
  for (const e of scEntries) {
    if (e.status === 'ok' && typeof e.lat === 'number' && typeof e.lng === 'number') {
      trustedBySlug.set(e.slug, [Number(e.lat.toFixed(5)), Number(e.lng.toFixed(5))]);
    }
  }

  const client = new MongoClient(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  await client.connect();
  try {
    const db = client.db(process.env.DB_NAME || 'manzil_db');
    const dbRoutes = await db
      .collection(process.env.ROUTES_COLLECTION || 'bus_routes_v2')
      .find({ category: { $in: CORE_CATEGORIES } })
      .sort({ category: 1, code: 1 })
      .toArray();
    const stopDocs = await db.collection('stops').find({}).project({ slug: 1, name: 1, nameUr: 1 }).toArray();
    const stopById = new Map(stopDocs.map((s) => [String(s._id), s]));

    if (!fs.existsSync(BACKUP_PATH)) {
      fs.mkdirSync(path.dirname(BACKUP_PATH), { recursive: true });
      fs.writeFileSync(BACKUP_PATH, JSON.stringify(mapJson), 'utf8');
      console.log(`Backed up karachi-bus-map.json -> ${BACKUP_PATH}`);
    }

    const mapBySlug = new Map(mapJson.routes.map((r) => [r.slug, r]));
    let addedPointsCount = 0;

    // 1. Backfill missing status:"ok" points on existing 23 core routes (preserving paths!)
    for (const r of dbRoutes) {
      if (r.slug === 'r-14') continue;
      const mr = mapBySlug.get(r.slug);
      if (!mr) continue;

      const existingSlugs = new Set((mr.points || []).map((p) => p.slug));
      const newOrderedPoints = [];
      let addedHere = 0;

      // Preserve existing points order while inserting newly matched status:"ok" points
      // at their exact DB position relative to existing stops.
      const dbOrderBySlug = new Map();
      (r.stops || []).forEach((st, idx) => {
        const sd = stopById.get(String(st.stopId));
        if (sd) dbOrderBySlug.set(sd.slug, { idx, sd });
      });

      const merged = (mr.points || []).map((p) => ({
        point: p,
        sortIdx: dbOrderBySlug.has(p.slug) ? dbOrderBySlug.get(p.slug).idx : Number.MAX_SAFE_INTEGER
      }));

      for (const st of r.stops || []) {
        const sd = stopById.get(String(st.stopId));
        if (!sd || existingSlugs.has(sd.slug)) continue;
        const coord = trustedBySlug.get(sd.slug);
        if (!coord) continue;
        const pt = {
          name: sd.name,
          nameUr: sd.nameUr || null,
          slug: sd.slug,
          coord
        };
        merged.push({ point: pt, sortIdx: dbOrderBySlug.get(sd.slug).idx });
        existingSlugs.add(sd.slug);
        addedHere += 1;
        addedPointsCount += 1;
      }

      if (addedHere > 0) {
        merged.sort((a, b) => a.sortIdx - b.sortIdx);
        mr.points = merged.map((m) => m.point);
        mr.stopCount = mr.points.length;
        console.log(`Backfilled ${addedHere} trusted stop(s) into ${r.category}:${r.code} (${r.slug}) -> ${mr.points.length} pts`);
      }
      newOrderedPoints.length = 0;
    }

    // 2. Add R-14 (red_bus) if missing
    const r14Db = dbRoutes.find((r) => r.slug === 'r-14');
    if (r14Db && !mapBySlug.has('r-14')) {
      const r14Points = [];
      for (const st of r14Db.stops || []) {
        const sd = stopById.get(String(st.stopId));
        if (!sd) continue;
        const coord = trustedBySlug.get(sd.slug);
        if (!coord) {
          console.log(`  [R-14 skip unverified/unresolved] ${sd.name} [${sd.slug}]`);
          continue;
        }
        r14Points.push({
          name: sd.name,
          nameUr: sd.nameUr || null,
          slug: sd.slug,
          coord
        });
      }

      if (r14Points.length < 2) {
        throw new Error('Not enough trusted points for R-14');
      }

      const straightKm = polylineLengthKm(r14Points.map((p) => p.coord));
      let fullPath = null;
      let pathSource = 'osrm-r14';
      try {
        fullPath = await fetchOsrmRoute(
          r14Points.map((p) => p.coord),
          osrmCache
        );
      } catch (err) {
        console.warn(`OSRM failed for R-14 (${err.message}); falling back to stop-coordinate path`);
        fullPath = r14Points.map((p) => p.coord);
        pathSource = 'trusted-stop-coords-fallback';
      }

      const snappedPath = simplifyPath(fullPath, 90);
      const snappedKm = polylineLengthKm(snappedPath);
      const ratio = straightKm > 0 ? snappedKm / straightKm : 1;
      console.log(
        `R-14 road length check: straight=${straightKm.toFixed(2)} km, snapped=${snappedKm.toFixed(2)} km, ratio=${ratio.toFixed(2)}x (${snappedPath.length} pts)`
      );

      const r14Entry = {
        id: String(r14Db._id),
        code: r14Db.code,
        slug: r14Db.slug,
        category: r14Db.category,
        categoryName: r14Db.categoryName,
        origin: r14Db.origin?.name || r14Points[0].name,
        destination: r14Db.destination?.name || r14Points[r14Points.length - 1].name,
        stopCount: r14Points.length,
        fare: r14Db.fare || { min: 80, max: 120, currency: 'PKR', isEstimate: true },
        womenOnly: Boolean(r14Db.womenOnly),
        points: r14Points,
        path: snappedPath,
        source: pathSource
      };

      mapJson.routes.push(r14Entry);
      mapJson.routes.sort((a, b) => a.category.localeCompare(b.category) || a.slug.localeCompare(b.slug));
      console.log(`Added red_bus:R-14 (r-14) with ${r14Points.length} trusted stops & ${snappedPath.length} path points.`);
    } else if (mapBySlug.has('r-14')) {
      console.log('R-14 already present in karachi-bus-map.json.');
    }

    mapJson.generatedAt = new Date().toISOString();
    fs.writeFileSync(MAP_JSON_PATH, JSON.stringify(mapJson), 'utf8');
    console.log(`\nDONE! Total routes in karachi-bus-map.json: ${mapJson.routes.length}, backfilled points: ${addedPointsCount}`);
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error('Failed:', err.message);
  process.exit(1);
});
