/**
 * One-off builder for extended Karachi bus routes using trusted stop coordinates
 * and OSRM road snapping (max 1 request/sec, cached on disk).
 *
 * Rules:
 * - Never invents or guesses coordinates. Excludes estimated, rejected,
 *   unresolved, needsManual, and culprit entries.
 * - Never calls OSRM across a gap of 2+ consecutive untrusted stops; emits a
 *   dashed `kind: 'unverified'` straight connector segment instead.
 * - Marks every generated route with `approximate: true`.
 * - Caches all OSRM responses in server/scripts/data/.osrm-cache.json.
 *
 * Usage:
 *   node server/scripts/build-extended-map-batch.js 4-L 16 X-23 N-4 Khan Gulistan
 */
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.resolve(__dirname, 'data');
const COORDS_FILE = path.join(DATA_DIR, 'stop-coordinates.json');
const CACHE_FILE = path.join(DATA_DIR, '.osrm-cache.json');
const BACKUP_FILE = path.resolve(__dirname, '../backups/corridors_batch_pre_patch_backup.json');
const OUTPUT_FILE = path.resolve(__dirname, '../../client/src/data/karachi-bus-map-extended.json');

const TRUSTED_CONF = new Set(['high', 'medium', 'route-consistent', 'manual']);
const OSRM_BASE = 'https://router.project-osrm.org/route/v1/driving';
const MIN_REQUEST_INTERVAL_MS = 1100;
const MAX_WAYPOINTS_PER_REQ = 12;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function round5(n) {
  return Math.round(n * 1e5) / 1e5;
}

function haversineKm(a, b) {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLon = ((b[1] - a[1]) * Math.PI) / 180;
  const lat1 = (a[0] * Math.PI) / 180;
  const lat2 = (b[0] * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function normalizeCategory(cat, catName) {
  if (cat === 'named_route') {
    return { category: 'coach', categoryName: 'Coach Bus' };
  }
  if (cat === 'mini_bus') return { category: 'mini_bus', categoryName: catName || 'Mini Bus' };
  if (cat === 'coach') return { category: 'coach', categoryName: catName || 'Coach Bus' };
  return { category: 'other', categoryName: catName || 'Other Bus' };
}

function loadJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function polylineLengthKm(coords) {
  let total = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    total += haversineKm(coords[i], coords[i + 1]);
  }
  return total;
}

// Keep shape accurate while dropping near-identical consecutive vertices (< ~20m)
function simplifyCoords(latLngs, minStepKm = 0.02) {
  if (latLngs.length <= 2) return latLngs.map(([la, ln]) => [round5(la), round5(ln)]);
  const out = [[round5(latLngs[0][0]), round5(latLngs[0][1])]];
  for (let i = 1; i < latLngs.length - 1; i++) {
    const prev = out[out.length - 1];
    if (haversineKm(prev, latLngs[i]) >= minStepKm) {
      out.push([round5(latLngs[i][0]), round5(latLngs[i][1])]);
    }
  }
  const last = latLngs[latLngs.length - 1];
  out.push([round5(last[0]), round5(last[1])]);
  return out;
}

async function main() {
  const requestedCodes = process.argv.slice(2);
  if (requestedCodes.length === 0) {
    console.error('Usage: node server/scripts/build-extended-map-batch.js <routeCode> ...');
    process.exit(1);
  }

  const scData = loadJson(COORDS_FILE, { stops: [] });
  const scBySlug = new Map(scData.stops.map((s) => [s.slug, s]));
  const backup = loadJson(BACKUP_FILE, null);
  if (!backup || !Array.isArray(backup.bus_routes_v2)) {
    throw new Error(`Missing or invalid backup file: ${BACKUP_FILE}`);
  }
  const stopById = new Map(backup.stops.map((s) => [String(s._id), s]));

  const cache = loadJson(CACHE_FILE, {});
  let lastReqAt = 0;
  let networkCalls = 0;
  let cacheHits = 0;

  async function fetchOsrmChunk(waypoints) {
    const coordStr = waypoints.map((w) => `${round5(w.coord[1])},${round5(w.coord[0])}`).join(';');
    if (Object.prototype.hasOwnProperty.call(cache, coordStr)) {
      cacheHits++;
      return cache[coordStr];
    }

    const elapsed = Date.now() - lastReqAt;
    if (lastReqAt > 0 && elapsed < MIN_REQUEST_INTERVAL_MS) {
      await sleep(MIN_REQUEST_INTERVAL_MS - elapsed);
    }
    lastReqAt = Date.now();

    const url = `${OSRM_BASE}/${coordStr}?overview=full&geometries=geojson&steps=false&annotations=false`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'ManzilTransitMapBuilder/1.0 (one-off cached build script)'
      }
    });
    if (!res.ok) {
      throw new Error(`OSRM HTTP ${res.status} for ${coordStr.slice(0, 80)}`);
    }
    const json = await res.json();
    if (json.code !== 'Ok' || !json.routes || !json.routes[0]) {
      throw new Error(`OSRM returned ${json.code} for ${coordStr.slice(0, 80)}`);
    }
    const route = json.routes[0];
    const saved = {
      distanceM: route.distance,
      legDistancesM: (route.legs || []).map((l) => l.distance),
      coords: simplifyCoords(route.geometry.coordinates.map(([lng, lat]) => [lat, lng]))
    };
    cache[coordStr] = saved;
    networkCalls++;
    fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2), 'utf8');
    return saved;
  }

  const existingOut = loadJson(OUTPUT_FILE, {
    generatedAt: new Date().toISOString(),
    attribution: 'Approximate road paths snapped via OSRM from trusted stop coordinates; dashed segments mark 2+ unverified stops',
    routes: []
  });
  const bySlug = new Map((existingOut.routes || []).map((r) => [r.slug, r]));

  const report = [];

  for (const code of requestedCodes) {
    const r = backup.bus_routes_v2.find((x) => x.code === code);
    if (!r) {
      console.warn(`SKIP: Route "${code}" not found in backup.`);
      continue;
    }

    const orderedStops = (r.stops || []).map((st, idx) => {
      const sDoc = stopById.get(String(st.stopId));
      const slug = sDoc?.slug || st.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const nameUr = sDoc?.nameUr || null;
      const c = scBySlug.get(slug);
      const hasNum = c && typeof c.lat === 'number' && typeof c.lng === 'number';
      const trusted = Boolean(
        hasNum && TRUSTED_CONF.has(c.confidence) && c.status === 'ok' && !c.culprit
      );
      return {
        idx,
        name: st.name,
        nameUr,
        slug,
        trusted,
        reason: trusted ? 'ok' : `${c?.confidence || 'missing'}/${c?.status || 'missing'}${c?.culprit ? ':culprit' : ''}`,
        coord: trusted ? [round5(c.lat), round5(c.lng)] : null
      };
    });

    const trustedStops = orderedStops.filter((s) => s.trusted);
    const excludedStops = orderedStops.filter((s) => !s.trusted);
    if (trustedStops.length < 2) {
      console.warn(`SKIP: ${code} has < 2 trusted stops.`);
      continue;
    }

    // Partition into contiguous runs split whenever missingBetween >= 2
    const runs = [];
    const gaps = [];
    let currentRun = [trustedStops[0]];

    for (let i = 1; i < trustedStops.length; i++) {
      const prev = trustedStops[i - 1];
      const curr = trustedStops[i];
      const missingBetween = curr.idx - prev.idx - 1;
      if (missingBetween >= 2) {
        runs.push(currentRun);
        gaps.push({
          from: prev,
          to: curr,
          missingCount: missingBetween,
          missingNames: orderedStops.slice(prev.idx + 1, curr.idx).map((x) => x.name)
        });
        currentRun = [curr];
      } else {
        currentRun.push(curr);
      }
    }
    runs.push(currentRun);

    const segments = [];
    let totalStraightSnappedKm = 0;
    let totalSnappedKm = 0;
    const flaggedDetours = [];

    for (let rIdx = 0; rIdx < runs.length; rIdx++) {
      const run = runs[rIdx];
      if (run.length >= 2) {
        // Chunk long runs with 1-waypoint overlap
        let start = 0;
        while (start < run.length - 1) {
          const end = Math.min(run.length - 1, start + MAX_WAYPOINTS_PER_REQ - 1);
          const chunk = run.slice(start, end + 1);
          const osrmRes = await fetchOsrmChunk(chunk);
          segments.push({
            kind: 'snapped',
            coords: osrmRes.coords
          });

          for (let j = 0; j < chunk.length - 1; j++) {
            const straightKm = haversineKm(chunk[j].coord, chunk[j + 1].coord);
            const legKm = (osrmRes.legDistancesM[j] ?? straightKm * 1000) / 1000;
            totalStraightSnappedKm += straightKm;
            totalSnappedKm += legKm;
            const ratio = straightKm >= 0.3 ? legKm / straightKm : 1;
            if ((straightKm >= 0.4 && ratio > 1.65) || legKm > 7) {
              flaggedDetours.push({
                from: chunk[j].name,
                to: chunk[j + 1].name,
                straightKm: Number(straightKm.toFixed(2)),
                snappedKm: Number(legKm.toFixed(2)),
                ratio: Number(ratio.toFixed(2))
              });
            }
          }

          if (end === run.length - 1) break;
          start = end;
        }
      }

      if (rIdx < gaps.length) {
        const g = gaps[rIdx];
        segments.push({
          kind: 'unverified',
          missingCount: g.missingCount,
          coords: [g.from.coord, g.to.coord]
        });
      }
    }

    const { category, categoryName } = normalizeCategory(r.category, r.categoryName);
    const routeEntry = {
      id: String(r._id || r.slug),
      code: r.code,
      slug: r.slug,
      category,
      categoryName,
      origin: r.origin?.name || orderedStops[0].name,
      destination: r.destination?.name || orderedStops[orderedStops.length - 1].name,
      stopCount: orderedStops.length,
      fare: r.fare || { min: 30, max: 150, currency: 'PKR' },
      womenOnly: Boolean(r.womenOnly),
      approximate: true,
      source: 'osrm-stops-approx',
      points: trustedStops.map((s) => ({
        name: s.name,
        nameUr: s.nameUr,
        slug: s.slug,
        coord: s.coord
      })),
      segments
    };

    bySlug.set(routeEntry.slug, routeEntry);

    const allTrustedStraightKm = polylineLengthKm(trustedStops.map((s) => s.coord));
    const ratio = totalStraightSnappedKm > 0 ? totalSnappedKm / totalStraightSnappedKm : 1;
    report.push({
      code: r.code,
      category,
      trusted: trustedStops.length,
      total: orderedStops.length,
      gaps: gaps.map((g) => `${g.from.name} -> ${g.to.name} (${g.missingCount} missing: ${g.missingNames.join(', ')})`),
      straightSnappedKm: Number(totalStraightSnappedKm.toFixed(2)),
      straightAllTrustedKm: Number(allTrustedStraightKm.toFixed(2)),
      snappedKm: Number(totalSnappedKm.toFixed(2)),
      ratio: Number(ratio.toFixed(2)),
      flaggedDetours,
      excludedStops: excludedStops.map((s) => `${s.name} [${s.slug}] (${s.reason})`),
      leadingMissing: trustedStops[0].idx > 0 ? orderedStops.slice(0, trustedStops[0].idx).map((x) => x.name) : [],
      trailingMissing: trustedStops[trustedStops.length - 1].idx < orderedStops.length - 1
        ? orderedStops.slice(trustedStops[trustedStops.length - 1].idx + 1).map((x) => x.name)
        : []
    });
  }

  const finalRoutes = Array.from(bySlug.values()).sort((a, b) => a.code.localeCompare(b.code));
  fs.writeFileSync(
    OUTPUT_FILE,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        attribution:
          'Approximate road paths snapped via OSRM from trusted stop coordinates; dashed segments mark 2+ unverified stops',
        routes: finalRoutes
      },
      null,
      2
    ),
    'utf8'
  );

  const bytes = fs.statSync(OUTPUT_FILE).size;
  console.log(`\nWrote ${finalRoutes.length} route(s) to ${OUTPUT_FILE} (${bytes} bytes)`);
  console.log(`OSRM network requests: ${networkCalls}, cache hits: ${cacheHits}`);
  console.log('\n=== BATCH REPORT ===');
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
