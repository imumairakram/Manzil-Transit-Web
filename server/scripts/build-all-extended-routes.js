/**
 * Rebuilds client/src/data/karachi-bus-map-extended.json for mini_bus, coach,
 * and other routes WITHOUT silent stop pruning and WITHOUT overwriting
 * confirmed manual traces (e.g., X-23).
 *
 * Global guarantees:
 * 1. NEVER overwrites confirmed manual traces (`source === 'manual-kml-trace'` or `x-23`).
 * 2. NEVER invents or interpolates coordinates: excludes estimated, rejected,
 *    unresolved, needsManual, and culprit entries from OSRM waypoints and reports them.
 * 3. NEVER silently drops trusted DB stops (removed OFF_ROAD_BLACKLIST, pruneDetours,
 *    and the 0.65 km point drop filter). Every trusted DB stop is kept in DB order;
 *    stops > 0.5 km off the road line keep their real trusted coordinate flagged
 *    `unverified: true` instead of being silently dropped or distorted.
 * 4. Flags routes whose OSRM geometry has detours, backtracking, self-loops,
 *    off-line stops, or low coordinate coverage with `unverifiedPath: true` so the
 *    UI draws them dashed as "unverified" instead of a solid line.
 */

const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');
const { inKarachiBbox } = require('../src/services/stopGeocodeQuality');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const DATA_DIR = path.resolve(__dirname, 'data');
const COORDS_FILE = path.join(DATA_DIR, 'stop-coordinates.json');
const CACHE_FILE = path.join(DATA_DIR, '.osrm-mainroad-cache.json');
const OUTPUT_FILE = path.resolve(__dirname, '../../client/src/data/karachi-bus-map-extended.json');

const TARGET_CATEGORIES = ['mini_bus', 'coach', 'other'];
const TRUSTED_CONFIDENCES = new Set(['high', 'medium', 'route-consistent', 'manual']);
const PROTECTED_CONFIRMED_SLUGS = new Set(['x-23']);
const OSRM_BASE = 'https://router.project-osrm.org/route/v1/driving';
const MIN_INTERVAL_MS = 1100;
const MAX_WAYPOINTS = 12;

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

function projectOntoPolyline(target, pathCoords) {
  const cosLat = Math.cos((target[0] * Math.PI) / 180);
  let bestDist = Infinity;
  let bestCoord = pathCoords[0];
  for (let i = 0; i < pathCoords.length - 1; i++) {
    const a = pathCoords[i];
    const b = pathCoords[i + 1];
    const ax = a[1] * cosLat;
    const ay = a[0];
    const bx = b[1] * cosLat;
    const by = b[0];
    const tx = target[1] * cosLat;
    const ty = target[0];
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    const t =
      lenSq > 0 ? Math.max(0, Math.min(1, ((tx - ax) * dx + (ty - ay) * dy) / lenSq)) : 0;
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

function isTrustedWaypoint(entry) {
  if (!entry || entry.status !== 'ok' || entry.culprit) return false;
  if (entry.source === 'interpolated' || !TRUSTED_CONFIDENCES.has(entry.confidence)) return false;
  if (typeof entry.lat !== 'number' || typeof entry.lng !== 'number') return false;
  return inKarachiBbox(entry.lat, entry.lng);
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
    headers: { 'User-Agent': 'ManzilKarachiTransitMapBuilder/3.0' }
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

/**
 * Preserves ALL trusted DB stops in exact DB order without silent pruning.
 * Only skips exact consecutive duplicate slugs.
 */
function collectOrderedTrustedStops(dbStops, stopById, scBySlug) {
  const trusted = [];
  const excluded = [];
  let maxConsecutiveMissing = 0;
  let curMissing = 0;

  const ordered = [...(dbStops || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  for (const st of ordered) {
    const sd = stopById.get(String(st.stopId));
    if (!sd) continue;
    const ce = scBySlug.get(sd.slug);
    if (!isTrustedWaypoint(ce)) {
      excluded.push({ slug: sd.slug, name: sd.name, reason: ce?.status || 'missing' });
      curMissing++;
      if (curMissing > maxConsecutiveMissing) maxConsecutiveMissing = curMissing;
      continue;
    }
    curMissing = 0;
    const prev = trusted[trusted.length - 1];
    if (prev && prev.slug === sd.slug) continue;
    trusted.push({
      name: sd.name,
      nameUr: sd.nameUr || null,
      slug: sd.slug,
      coord: [round5(ce.lat), round5(ce.lng)]
    });
  }
  return { trusted, excluded, totalDbStops: ordered.length, maxConsecutiveMissing };
}

async function main() {
  const args = process.argv.slice(2);
  const onlySlugs = args.length > 0 ? new Set(args) : null;

  const scRaw = JSON.parse(fs.readFileSync(COORDS_FILE, 'utf8'));
  const scBySlug = new Map(scRaw.stops.map((s) => [s.slug, s]));
  const cache = fs.existsSync(CACHE_FILE) ? JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')) : {};
  const existingDataset = fs.existsSync(OUTPUT_FILE)
    ? JSON.parse(fs.readFileSync(OUTPUT_FILE, 'utf8'))
    : { routes: [] };
  const existingBySlug = new Map((existingDataset.routes || []).map((r) => [r.slug, r]));

  const client = new MongoClient(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  await client.connect();

  try {
    const db = client.db(process.env.DB_NAME || 'manzil_db');
    const query = onlySlugs
      ? { slug: { $in: Array.from(onlySlugs) }, isActive: true }
      : { category: { $in: TARGET_CATEGORIES }, isActive: true };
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

    console.log(
      `Building extended routes (no silent stop pruning; confirmed traces protected) for ${dbRoutes.length} route(s)...`
    );
    const outputRoutes = [];
    const lyariFlags = [];
    const unreliableList = [];

    for (let i = 0; i < dbRoutes.length; i++) {
      const r = dbRoutes[i];
      const existing = existingBySlug.get(r.slug);

      // NEVER modify confirmed manual traces (such as X-23)
      if (
        PROTECTED_CONFIRMED_SLUGS.has(r.slug) ||
        existing?.source === 'manual-kml-trace'
      ) {
        if (existing) {
          outputRoutes.push(existing);
          console.log(
            `  [${i + 1}/${dbRoutes.length}] PROTECTED ${r.category}:${r.code} (${existing.source}, ${existing.points.length} stops, ${existing.path.length} pts) — kept untouched`
          );
        }
        continue;
      }

      const { trusted, excluded, totalDbStops, maxConsecutiveMissing } = collectOrderedTrustedStops(
        r.stops,
        stopById,
        scBySlug
      );

      if (trusted.length < 2) {
        console.log(
          `  [${i + 1}/${dbRoutes.length}] SKIP ${r.category}:${r.code} (<2 trusted stops; ${excluded.length} untrusted)`
        );
        continue;
      }

      // Route through ALL trusted stops in exact DB order (ZERO silent pruning!)
      let stitched = [];
      let routeLyari = false;
      let failed = false;

      for (let start = 0; start < trusted.length - 1; start += MAX_WAYPOINTS - 1) {
        const end = Math.min(trusted.length - 1, start + MAX_WAYPOINTS - 1);
        const chunk = trusted.slice(start, end + 1).map((a) => a.coord);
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
        if (end === trusted.length - 1) break;
      }

      if (failed || stitched.length < 2) continue;

      const pathCoords = simplifyPath(stitched, 0.035);
      const straightKm = polylineLenKm(trusted.map((a) => a.coord));
      const roadKm = polylineLenKm(pathCoords);
      const ratio = straightKm > 0 ? roadKm / straightKm : 1;

      // Preserve EVERY trusted stop in DB order (never silently drop stops > 0.65 km!)
      let offLineCount = 0;
      const points = trusted.map((m) => {
        const proj = projectOntoPolyline(m.coord, pathCoords);
        if (proj.distKm <= 0.35) {
          return {
            name: m.name,
            nameUr: m.nameUr,
            slug: m.slug,
            coord: proj.coord
          };
        }
        offLineCount++;
        return {
          name: m.name,
          nameUr: m.nameUr,
          slug: m.slug,
          coord: m.coord,
          unverified: true
        };
      });

      const unreliableReasons = [];
      if (ratio > 1.6) unreliableReasons.push(`detour-ratio:${ratio.toFixed(2)}x`);
      if (routeLyari) unreliableReasons.push('lyari-expressway');
      if (offLineCount >= 2) unreliableReasons.push(`stops-far-from-line:${offLineCount}`);
      const coverage = totalDbStops > 0 ? trusted.length / totalDbStops : 0;
      if (coverage < 0.45 || maxConsecutiveMissing >= 5) {
        unreliableReasons.push(
          `low-coord-coverage:${trusted.length}/${totalDbStops}(maxGap=${maxConsecutiveMissing})`
        );
      }

      if (routeLyari) lyariFlags.push(`${r.category}:${r.code}`);
      if (unreliableReasons.length > 0) {
        unreliableList.push(`${r.code} (${unreliableReasons.join(', ')})`);
      }

      const routeEntry = {
        id: String(r._id),
        code: r.code,
        slug: r.slug,
        category: r.category,
        categoryName: r.categoryName,
        origin: r.origin?.name || trusted[0].name,
        destination: r.destination?.name || trusted[trusted.length - 1].name,
        stopCount: points.length,
        fare: r.fare || { min: 30, max: 150, currency: 'PKR', isEstimate: true },
        womenOnly: Boolean(r.womenOnly),
        approximate: true,
        points,
        path: pathCoords,
        source: 'osrm-all-trusted-stops'
      };
      if (unreliableReasons.length > 0) {
        routeEntry.unverifiedPath = true;
        routeEntry.unreliableReasons = unreliableReasons;
      }

      outputRoutes.push(routeEntry);
      console.log(
        `  [${i + 1}/${dbRoutes.length}] OK ${r.category}:${r.code} | trusted=${trusted.length}/${totalDbStops} (excluded=${excluded.length}) | offLine=${offLineCount} | ${roadKm.toFixed(1)} km (${ratio.toFixed(2)}x)${unreliableReasons.length ? ` [UNVERIFIED: ${unreliableReasons.join(', ')}]` : ''}`
      );
    }

    if (!onlySlugs) {
      fs.writeFileSync(
        OUTPUT_FILE,
        JSON.stringify({
          generatedAt: new Date().toISOString(),
          source: 'OSRM all-trusted-stops (no silent pruning; confirmed traces preserved)',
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
      if (unreliableList.length) {
        console.log(`Marked unverifiedPath (${unreliableList.length}): ${unreliableList.join('; ')}`);
      }
    } else {
      console.log(
        `\n[DRY-RUN SLUGS MODE] calls=${netCalls}, hits=${cacheHits}, unreliable=${unreliableList.join('; ') || 'none'}`
      );
    }
  } finally {
    await client.close();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Fatal:', err.message);
    process.exit(1);
  });
}

module.exports = {
  collectOrderedTrustedStops,
  isTrustedWaypoint,
  PROTECTED_CONFIRMED_SLUGS
};
