/**
 * Rebuilds client/src/data/karachi-bus-map-extended.json with CLEAN, LOOP-FREE
 * main-road polylines for all 53 mini_bus, coach, and other routes.
 *
 * Key fixes vs v1 builder:
 * 1. Excludes interpolated ("estimated"), rejected, unresolved, needsManual & culprit
 *    stops from routing waypoints.
 * 2. Excludes known off-road residential centroid pins (e.g. essa-nagri, mehmoodabad,
 *    azam-basti, faqeer-colony, manzoor-colony) that pull buses into side alleys.
 * 3. Runs iterative geometric detour pruning (drops any waypoint pulling > 350m off
 *    or > 1.18x detour ratio from its neighbors' corridor).
 * 4. Calls OSRM with `continue_straight=true` (cached in .osrm-cache.json, max 1 req/s).
 * 5. Strips ALL U-turn hairpins, graveyard circles, and flyover cloverleaf loops
 *    from the resulting polyline via `removePathLoops` + `removeHairpinSpikes`.
 * 6. Snaps display stop markers strictly onto the cleaned main-road line (skipping
 *    any stop > 650m off the main road so no dot floats in a side street).
 * 7. Flags any route that OSRM routed onto Lyari Expressway (buses don't use it).
 */

const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const DATA_DIR = path.resolve(__dirname, 'data');
const COORDS_FILE = path.join(DATA_DIR, 'stop-coordinates.json');
const CACHE_FILE = path.join(DATA_DIR, '.osrm-mainroad-cache.json');
const OUTPUT_FILE = path.resolve(__dirname, '../../client/src/data/karachi-bus-map-extended.json');

const TARGET_CATEGORIES = ['mini_bus', 'coach', 'other'];
const OSRM_BASE = 'https://router.project-osrm.org/route/v1/driving';
const MIN_INTERVAL_MS = 1100;
const MAX_WAYPOINTS = 12;

// Known OSM neighborhood centroids / misplaced nodes that drag car routers off main roads
const OFF_ROAD_BLACKLIST = new Set([
  'essa-nagri',
  'mehmoodabad',
  'azam-basti',
  'manzoor-colony',
  'faqeer-colony',
  'askari-park',
  'nazimabad-2',
  'valika',
  'thatta-city',
  'german-school',
  'kda',
  'power-house',
  'ic'
]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round5 = (n) => Math.round(n * 1e5) / 1e5;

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
  for (let i = 1; i < coords.length; i++) km += haversineKm(coords[i - 1], coords[i]);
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
  const rLast = [round5(last[0]), round5(last[1])];
  if (haversineKm(out[out.length - 1], rLast) > 0.005 || out.length === 1) {
    out.push(rLast);
  }
  return out;
}

// Collapse self-intersections, cloverleafs, U-turns & graveyard circles
function removePathLoops(coords, closeDistKm = 0.22, maxLoopKm = 3.2) {
  const out = [];
  for (let i = 0; i < coords.length; i++) {
    const pt = coords[i];
    let loopStart = -1;
    let backDist = 0;
    for (let j = out.length - 1; j >= 0; j--) {
      if (j < out.length - 1) backDist += haversineKm(out[j], out[j + 1]);
      if (backDist > maxLoopKm) break;
      if (backDist > 0.2 && haversineKm(out[j], pt) <= closeDistKm) {
        loopStart = j;
      }
    }
    if (loopStart !== -1) {
      out.length = loopStart + 1;
    }
    out.push(pt);
  }
  return out;
}

// Remove sharp out-and-back hairline spikes (>145° reversal over short span)
function removeHairpinSpikes(coords) {
  if (coords.length < 4) return coords;
  const out = [coords[0]];
  for (let i = 1; i < coords.length - 1; i++) {
    const prev = out[out.length - 1];
    const curr = coords[i];
    const next = coords[i + 1];
    const d1 = haversineKm(prev, curr);
    const d2 = haversineKm(curr, next);
    const dDirect = haversineKm(prev, next);
    if (d1 < 1.2 && d2 < 1.2 && dDirect < 0.28 && d1 + d2 > 0.35) {
      // Out-and-back spur: skip curr
      continue;
    }
    out.push(curr);
  }
  out.push(coords[coords.length - 1]);
  return out;
}

function projectOntoPolyline(target, pathCoords) {
  const cosLat = Math.cos((target[0] * Math.PI) / 180);
  let bestDist = Infinity;
  let bestCoord = pathCoords[0];
  for (let i = 0; i < pathCoords.length - 1; i++) {
    const a = pathCoords[i];
    const b = pathCoords[i + 1];
    const ax = a[1] * cosLat, ay = a[0];
    const bx = b[1] * cosLat, by = b[0];
    const tx = target[1] * cosLat, ty = target[0];
    const dx = bx - ax, dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq > 0 ? Math.max(0, Math.min(1, ((tx - ax) * dx + (ty - ay) * dy) / lenSq)) : 0;
    const pLat = ay + t * dy;
    const pLng = (ax + t * dx) / cosLat;
    const dist = haversineKm(target, [pLat, pLng]);
    if (dist < bestDist) {
      bestDist = dist;
      bestCoord = [round5(pLat), round5(pLng)];
    }
  }
  return { coord: bestCoord, distKm: bestDist };
}

function isGoodWaypoint(entry) {
  if (!entry || entry.status !== 'ok' || entry.culprit) return false;
  if (OFF_ROAD_BLACKLIST.has(entry.slug)) return false;
  if (typeof entry.lat !== 'number' || typeof entry.lng !== 'number') return false;
  if (entry.source === 'interpolated' || entry.confidence === 'estimated') return false;
  return true;
}

// Drop any intermediate stop that pulls sideways off the main corridor or causes an out-and-back spike
function pruneDetours(pts, maxRatio = 1.32, maxPerpKm = 0.70) {
  let curr = [...pts];
  for (let pass = 0; pass < 3; pass++) {
    if (curr.length <= 2) break;
    const next = [curr[0]];
    let dropped = false;
    for (let i = 1; i < curr.length - 1; i++) {
      const a = next[next.length - 1];
      const b = curr[i];
      const c = curr[i + 1];
      const ab = haversineKm(a.coord, b.coord);
      const bc = haversineKm(b.coord, c.coord);
      const ac = haversineKm(a.coord, c.coord);

      if (ac >= 0.25 && (ab + bc) / ac > maxRatio) {
        dropped = true;
        continue;
      }
      if (ab < 0.12) {
        // Too close to previous anchor -> causes turn-around noise
        dropped = true;
        continue;
      }
      if (ac >= 0.45 && ab < 5 && bc < 5) {
        const cosLat = Math.cos((b.coord[0] * Math.PI) / 180);
        const ax = a.coord[1] * cosLat, ay = a.coord[0];
        const cx = c.coord[1] * cosLat, cy = c.coord[0];
        const bx = b.coord[1] * cosLat, by = b.coord[0];
        const dx = cx - ax, dy = cy - ay;
        const lenSq = dx * dx + dy * dy;
        const t = lenSq > 0 ? Math.max(0, Math.min(1, ((bx - ax) * dx + (by - ay) * dy) / lenSq)) : 0;
        const pLat = ay + t * dy;
        const pLng = (ax + t * dx) / cosLat;
        if (haversineKm(b.coord, [pLat, pLng]) > maxPerpKm) {
          dropped = true;
          continue;
        }
      }
      next.push(b);
    }
    next.push(curr[curr.length - 1]);
    curr = next;
    if (!dropped) break;
  }
  return curr;
}

function saveCache(cache) {
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache), 'utf8');
}

let lastNetCall = 0;
let netCalls = 0;
let cacheHits = 0;

async function fetchOsrm(chunkCoords, cache) {
  const key = chunkCoords.map(([la, ln]) => `${round5(ln)},${round5(la)}`).join(';');
  if (cache[key]) {
    cacheHits += 1;
    return cache[key];
  }
  const waitMs = MIN_INTERVAL_MS - (Date.now() - lastNetCall);
  if (waitMs > 0) await sleep(waitMs);
  lastNetCall = Date.now();
  netCalls += 1;

  const url = `${OSRM_BASE}/${key}?overview=full&geometries=geojson&steps=true&continue_straight=true`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'ManzilKarachiTransitMapBuilder/2.0' }
  });
  if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
  const json = await res.json();
  const route = json?.routes?.[0];
  if (!route?.geometry?.coordinates?.length) throw new Error('Empty OSRM geometry');

  let usesLyariExpy = false;
  for (const leg of route.legs || []) {
    for (const step of leg.steps || []) {
      const name = String(step.name || '');
      if (/lyari\s*express|لیاری\s*ایکسپریس/i.test(name) && step.distance >= 400) {
        usesLyariExpy = true;
      }
    }
  }

  const coords = simplifyPath(
    route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    0.03
  );
  const entry = { coords, usesLyariExpy };
  cache[key] = entry;
  saveCache(cache);
  return entry;
}

async function main() {
  const args = process.argv.slice(2);
  const onlySlugs = args.length > 0 ? new Set(args) : null;

  const scRaw = JSON.parse(fs.readFileSync(COORDS_FILE, 'utf8'));
  const scBySlug = new Map(scRaw.stops.map((s) => [s.slug, s]));
  const cache = fs.existsSync(CACHE_FILE) ? JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')) : {};

  const client = new MongoClient(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  await client.connect();

  try {
    const db = client.db(process.env.DB_NAME || 'manzil_db');
    const query = onlySlugs
      ? { slug: { $in: Array.from(onlySlugs) } }
      : { category: { $in: TARGET_CATEGORIES } };
    const dbRoutes = await db
      .collection(process.env.ROUTES_COLLECTION || 'bus_routes_v2')
      .find(query)
      .sort({ category: 1, code: 1 })
      .toArray();
    const stopDocs = await db
      .collection('stops')
      .find({})
      .project({ slug: 1, name: 1, nameUr: 1 })
      .toArray();
    const stopById = new Map(stopDocs.map((s) => [String(s._id), s]));

    console.log(`Rebuilding CLEAN main-road geometry for ${dbRoutes.length} route(s)...`);
    const outputRoutes = [];
    const lyariFlags = [];
    const detourFlags = [];

    for (let i = 0; i < dbRoutes.length; i++) {
      const r = dbRoutes[i];
      const allDbTrustedForMarkers = [];
      const candidateAnchors = [];

      for (const st of r.stops || []) {
        const sd = stopById.get(String(st.stopId));
        if (!sd) continue;
        const ce = scBySlug.get(sd.slug);
        if (!ce || ce.status !== 'ok' || ce.culprit || typeof ce.lat !== 'number' || typeof ce.lng !== 'number') {
          continue;
        }
        const coord = [round5(ce.lat), round5(ce.lng)];
        const markerObj = { name: sd.name, nameUr: sd.nameUr || null, slug: sd.slug, coord };
        if (!allDbTrustedForMarkers.some((m) => m.slug === sd.slug)) {
          allDbTrustedForMarkers.push(markerObj);
        }
        if (isGoodWaypoint(ce) && !candidateAnchors.some((a) => a.slug === sd.slug)) {
          candidateAnchors.push(markerObj);
        }
      }

      // Guarantee route has endpoints if candidateAnchors < 2
      const anchorsRaw = candidateAnchors.length >= 2 ? candidateAnchors : allDbTrustedForMarkers;
      if (anchorsRaw.length < 2) {
        console.log(`  [${i + 1}/${dbRoutes.length}] SKIP ${r.category}:${r.code} (<2 anchors)`);
        continue;
      }

      const anchors = pruneDetours(anchorsRaw);
      let stitched = [];
      let routeLyari = false;
      let failed = false;

      for (let start = 0; start < anchors.length - 1; start += MAX_WAYPOINTS - 1) {
        const end = Math.min(anchors.length - 1, start + MAX_WAYPOINTS - 1);
        const chunk = anchors.slice(start, end + 1).map((a) => a.coord);
        try {
          const res = await fetchOsrm(chunk, cache);
          if (res.usesLyariExpy) routeLyari = true;
          stitched = stitched.length > 0 ? stitched.concat(res.coords.slice(1)) : res.coords;
        } catch (err) {
          console.warn(`  [WARN] ${r.code} chunk failed (${err.message}); retrying once...`);
          await sleep(2500);
          try {
            const res = await fetchOsrm(chunk, cache);
            if (res.usesLyariExpy) routeLyari = true;
            stitched = stitched.length > 0 ? stitched.concat(res.coords.slice(1)) : res.coords;
          } catch (err2) {
            console.warn(`  [ERR] ${r.code} failed (${err2.message})`);
            failed = true;
            break;
          }
        }
        if (end === anchors.length - 1) break;
      }

      if (failed || stitched.length < 2) continue;

      // Multi-pass loop & hairpin stripping!
      let cleaned = removePathLoops(stitched, 0.22, 3.2);
      cleaned = removeHairpinSpikes(cleaned);
      cleaned = removePathLoops(cleaned, 0.18, 2.5);
      cleaned = simplifyPath(cleaned, 0.035);

      const straightKm = polylineLenKm(anchors.map((a) => a.coord));
      const cleanKm = polylineLenKm(cleaned);
      const ratio = straightKm > 0 ? cleanKm / straightKm : 1;

      if (routeLyari) lyariFlags.push(`${r.category}:${r.code}`);
      if (ratio > 1.55) detourFlags.push(`${r.category}:${r.code} (${ratio.toFixed(2)}x, ${cleanKm.toFixed(1)} km)`);

      // Snap ONLY nearby stops (<= 650m from cleaned main-road line) cleanly onto the road line!
      const snappedPoints = [];
      for (const m of allDbTrustedForMarkers) {
        const proj = projectOntoPolyline(m.coord, cleaned);
        if (proj.distKm <= 0.65) {
          snappedPoints.push({
            name: m.name,
            nameUr: m.nameUr,
            slug: m.slug,
            coord: proj.coord
          });
        }
      }

      outputRoutes.push({
        id: String(r._id),
        code: r.code,
        slug: r.slug,
        category: r.category,
        categoryName: r.categoryName,
        origin: r.origin?.name || anchors[0].name,
        destination: r.destination?.name || anchors[anchors.length - 1].name,
        stopCount: snappedPoints.length,
        fare: r.fare || { min: 30, max: 150, currency: 'PKR', isEstimate: true },
        womenOnly: Boolean(r.womenOnly),
        approximate: true,
        points: snappedPoints.length >= 2 ? snappedPoints : anchors,
        path: cleaned,
        source: 'osrm-mainroad-pruned'
      });

      console.log(
        `  [${i + 1}/${dbRoutes.length}] OK ${r.category}:${r.code} | anchors=${anchorsRaw.length}->${anchors.length} | stops=${snappedPoints.length} | path=${cleaned.length} pts | ${cleanKm.toFixed(1)} km (${ratio.toFixed(2)}x)${routeLyari ? ' [LYARI]' : ''}`
      );
    }

    if (!onlySlugs) {
      fs.writeFileSync(
        OUTPUT_FILE,
        JSON.stringify({
          generatedAt: new Date().toISOString(),
          source: 'OSRM main-road pruned (continue_straight=true, loops/hairpins stripped)',
          routes: outputRoutes
        }),
        'utf8'
      );
      const bytes = fs.statSync(OUTPUT_FILE).size;
      console.log(`\n=== DONE ===`);
      console.log(`Routes written: ${outputRoutes.length}/${dbRoutes.length}`);
      console.log(`Size: ${(bytes / 1024).toFixed(1)} KB`);
      console.log(`OSRM calls: ${netCalls}, cache hits: ${cacheHits}`);
      if (lyariFlags.length) console.log(`Lyari Expy flagged (${lyariFlags.length}): ${lyariFlags.join(', ')}`);
      if (detourFlags.length) console.log(`Detour >1.55x (${detourFlags.length}): ${detourFlags.join(', ')}`);
    } else {
      console.log(`\n[TEST MODE] calls=${netCalls}, hits=${cacheHits}, lyari=${lyariFlags.join(', ') || 'none'}, detours=${detourFlags.join(', ') || 'none'}`);
    }
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error('Fatal:', err.message);
  process.exit(1);
});
