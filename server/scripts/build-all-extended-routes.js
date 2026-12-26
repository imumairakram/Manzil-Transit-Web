/**
 * Generates client/src/data/karachi-bus-map-extended.json with OSRM road-snapped
 * ON-ROAD polylines (`path`) and trusted stop points (`points`) for all 53
 * mini_bus, coach, and other routes in MongoDB (bus_routes_v2).
 *
 * Rules:
 * - Strictly uses trusted stop coordinates (status === "ok" and !culprit) from
 *   server/scripts/data/stop-coordinates.json. Never invents or guesses coordinates.
 * - Snaps consecutive trusted stops along real roads via router.project-osrm.org
 *   (max 1 request/sec, cached incrementally in server/scripts/data/.osrm-cache.json).
 * - Simplifies geometry (~25m step) so JSON stays compact for lazy loading.
 * - Logs straight-line vs road-snapped length ratios and flags any detour (> 1.75x).
 *
 * Usage:
 *   node scripts/build-all-extended-routes.js
 */

const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const DATA_DIR = path.resolve(__dirname, 'data');
const COORDS_FILE = path.join(DATA_DIR, 'stop-coordinates.json');
const CACHE_FILE = path.join(DATA_DIR, '.osrm-cache.json');
const OUTPUT_FILE = path.resolve(__dirname, '../../client/src/data/karachi-bus-map-extended.json');

const TARGET_CATEGORIES = ['mini_bus', 'coach', 'other'];
const OSRM_BASE = 'https://router.project-osrm.org/route/v1/driving';
const MIN_INTERVAL_MS = 1100;
const MAX_WAYPOINTS = 12;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function round5(n) {
  return Math.round(n * 1e5) / 1e5;
}

function haversineKm(a, b) {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a[0] * Math.PI) / 180) *
      Math.cos((b[0] * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function polylineLenKm(coords) {
  let km = 0;
  for (let i = 1; i < coords.length; i++) {
    km += haversineKm(coords[i - 1], coords[i]);
  }
  return km;
}

function simplifyPath(coords, minStepKm = 0.03) {
  if (coords.length <= 2) return coords.map(([la, ln]) => [round5(la), round5(ln)]);
  const out = [[round5(coords[0][0]), round5(coords[0][1])]];
  for (let i = 1; i < coords.length - 1; i++) {
    if (haversineKm(out[out.length - 1], coords[i]) >= minStepKm) {
      out.push([round5(coords[i][0]), round5(coords[i][1])]);
    }
  }
  const last = coords[coords.length - 1];
  const roundedLast = [round5(last[0]), round5(last[1])];
  if (haversineKm(out[out.length - 1], roundedLast) > 0.005 || out.length === 1) {
    out.push(roundedLast);
  }
  return out;
}

function saveCache(cache) {
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache), 'utf8');
}

let lastNetCallAt = 0;
let netCalls = 0;
let cacheHits = 0;

async function fetchOsrmChunk(pointsLatLng, cache) {
  const coordStr = pointsLatLng
    .map(([lat, lng]) => `${round5(lng)},${round5(lat)}`)
    .join(';');

  const cached = cache[coordStr];
  if (cached) {
    cacheHits += 1;
    // Handle both legacy object format { coords, legDistancesM } and plain array format
    if (Array.isArray(cached)) return cached;
    if (Array.isArray(cached.coords)) return cached.coords;
  }

  const waitMs = MIN_INTERVAL_MS - (Date.now() - lastNetCallAt);
  if (waitMs > 0) await sleep(waitMs);
  lastNetCallAt = Date.now();
  netCalls += 1;

  const url = `${OSRM_BASE}/${coordStr}?overview=full&geometries=geojson`;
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
  const latLngs = simplifyPath(
    raw.map(([lng, lat]) => [lat, lng]),
    0.03
  );
  cache[coordStr] = latLngs;
  saveCache(cache);
  return latLngs;
}

async function main() {
  const scRaw = JSON.parse(fs.readFileSync(COORDS_FILE, 'utf8'));
  const scList = Array.isArray(scRaw.stops)
    ? scRaw.stops
    : Object.entries(scRaw.stops).map(([slug, v]) => ({ slug, ...v }));

  const trustedBySlug = new Map();
  for (const e of scList) {
    if (
      e.status === 'ok' &&
      !e.culprit &&
      typeof e.lat === 'number' &&
      typeof e.lng === 'number'
    ) {
      trustedBySlug.set(e.slug, [round5(e.lat), round5(e.lng)]);
    }
  }

  const cache = fs.existsSync(CACHE_FILE)
    ? JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'))
    : {};

  const client = new MongoClient(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  await client.connect();

  try {
    const db = client.db(process.env.DB_NAME || 'manzil_db');
    const dbRoutes = await db
      .collection(process.env.ROUTES_COLLECTION || 'bus_routes_v2')
      .find({ category: { $in: TARGET_CATEGORIES } })
      .sort({ category: 1, code: 1 })
      .toArray();
    const stopDocs = await db
      .collection('stops')
      .find({})
      .project({ slug: 1, name: 1, nameUr: 1 })
      .toArray();
    const stopById = new Map(stopDocs.map((s) => [String(s._id), s]));

    console.log(`Building ON-ROAD OSRM geometry for ${dbRoutes.length} routes...`);
    const outputRoutes = [];
    const flagged = [];
    let failedChunks = 0;

    for (let i = 0; i < dbRoutes.length; i++) {
      const r = dbRoutes[i];
      const trustedPoints = [];
      for (const st of r.stops || []) {
        const sd = stopById.get(String(st.stopId));
        if (!sd) continue;
        const coord = trustedBySlug.get(sd.slug);
        if (!coord) continue;
        // Deduplicate consecutive identical coords
        const prev = trustedPoints[trustedPoints.length - 1];
        if (prev && prev.slug === sd.slug) continue;
        trustedPoints.push({
          name: sd.name,
          nameUr: sd.nameUr || null,
          slug: sd.slug,
          coord
        });
      }

      if (trustedPoints.length < 2) {
        console.log(`  [${i + 1}/${dbRoutes.length}] SKIP ${r.category}:${r.code} (<2 trusted stops)`);
        continue;
      }

      // Stitch OSRM road-snapped chunks (max 12 waypoints per chunk, 1-point overlap)
      let stitched = [];
      let routeFailed = false;
      for (let start = 0; start < trustedPoints.length - 1; start += MAX_WAYPOINTS - 1) {
        const end = Math.min(trustedPoints.length - 1, start + MAX_WAYPOINTS - 1);
        const chunkCoords = trustedPoints.slice(start, end + 1).map((p) => p.coord);
        if (chunkCoords.length < 2) break;

        try {
          const snappedChunk = await fetchOsrmChunk(chunkCoords, cache);
          if (stitched.length > 0) {
            stitched = stitched.concat(snappedChunk.slice(1));
          } else {
            stitched = snappedChunk;
          }
        } catch (err) {
          failedChunks += 1;
          console.warn(`  [WARN] ${r.code} chunk ${start}-${end} failed (${err.message}); retrying once after 2.5s...`);
          await sleep(2500);
          try {
            const retryChunk = await fetchOsrmChunk(chunkCoords, cache);
            if (stitched.length > 0) stitched = stitched.concat(retryChunk.slice(1));
            else stitched = retryChunk;
            failedChunks -= 1;
          } catch (err2) {
            console.warn(`  [ERR] ${r.code} chunk ${start}-${end} retry failed (${err2.message})`);
            routeFailed = true;
            break;
          }
        }

        if (end === trustedPoints.length - 1) break;
      }

      if (routeFailed || stitched.length < 2) {
        console.log(`  [${i + 1}/${dbRoutes.length}] SKIP ${r.category}:${r.code} (OSRM chunk failure)`);
        continue;
      }

      const finalPath = simplifyPath(stitched, 0.03);
      const straightKm = polylineLenKm(trustedPoints.map((p) => p.coord));
      const snappedKm = polylineLenKm(finalPath);
      const ratio = straightKm > 0 ? snappedKm / straightKm : 1;

      if (ratio > 1.75) {
        flagged.push(`${r.category}:${r.code} ratio=${ratio.toFixed(2)}x (${straightKm.toFixed(1)}->${snappedKm.toFixed(1)} km)`);
      }

      outputRoutes.push({
        id: String(r._id),
        code: r.code,
        slug: r.slug,
        category: r.category,
        categoryName: r.categoryName,
        origin: r.origin?.name || trustedPoints[0].name,
        destination: r.destination?.name || trustedPoints[trustedPoints.length - 1].name,
        stopCount: trustedPoints.length,
        fare: r.fare || { min: 30, max: 150, currency: 'PKR', isEstimate: true },
        womenOnly: Boolean(r.womenOnly),
        approximate: true,
        points: trustedPoints,
        path: finalPath,
        source: 'osrm-road-snapped'
      });

      console.log(
        `  [${i + 1}/${dbRoutes.length}] OK ${r.category}:${r.code} | stops=${trustedPoints.length}/${(r.stops || []).length} | path=${finalPath.length} pts | ${snappedKm.toFixed(1)} km (${ratio.toFixed(2)}x)`
      );
    }

    fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
    fs.writeFileSync(
      OUTPUT_FILE,
      JSON.stringify({
        generatedAt: new Date().toISOString(),
        source: 'OSRM road-snapped from trusted status:ok stop coordinates',
        routes: outputRoutes
      }),
      'utf8'
    );

    const bytes = fs.statSync(OUTPUT_FILE).size;
    console.log(`\n=== DONE ===`);
    console.log(`Routes written: ${outputRoutes.length}/${dbRoutes.length}`);
    console.log(`Output size: ${(bytes / 1024).toFixed(1)} KB (${OUTPUT_FILE})`);
    console.log(`OSRM network calls: ${netCalls}, cache hits: ${cacheHits}, failed chunks: ${failedChunks}`);
    if (flagged.length) {
      console.log(`Detour flags (>1.75x):`);
      for (const f of flagged) console.log(`  - ${f}`);
    }
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error('Fatal:', err.message);
  process.exit(1);
});
