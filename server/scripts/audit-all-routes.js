/**
 * Automated full-network audit for all active Karachi bus routes & stops.
 *
 * Inspects MongoDB (`bus_routes_v2` + `stops`) against:
 *   - server/scripts/data/stop-coordinates.json
 *   - client/src/data/karachi-bus-map.json
 *   - client/src/data/karachi-bus-map-extended.json
 *   - client/src/data/nearest-stops.json
 *
 * Reports:
 *   1. Every active stop with missing or untrusted coordinates (listed once,
 *      sorted descending by number of active routes affected).
 *   2. Currently-trusted stops that are severe spatial outliers relative to
 *      their DB route neighbours (for review).
 *   3. Every route with detours, backtracking/self-loops, silently dropped
 *      trusted stops, stops far from the line (> 500 m), or low trusted stop
 *      coverage.
 *
 * Never guesses coordinates or paths, and NEVER modifies X-23.
 *
 * Usage:
 *   node server/scripts/audit-all-routes.js
 *   node server/scripts/audit-all-routes.js --write-csv
 *   node server/scripts/audit-all-routes.js --mark-unreliable
 */

const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');
const { inKarachiBbox } = require('../src/services/stopGeocodeQuality');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const DATA_DIR = path.resolve(__dirname, 'data');
const COORDS_FILE = path.join(DATA_DIR, 'stop-coordinates.json');
const CORE_MAP_FILE = path.resolve(__dirname, '../../client/src/data/karachi-bus-map.json');
const EXT_MAP_FILE = path.resolve(__dirname, '../../client/src/data/karachi-bus-map-extended.json');
const DEFAULT_CSV_OUT = path.join(DATA_DIR, 'missing-stops.csv');
const DEFAULT_REPORT_JSON = path.join(DATA_DIR, 'route-audit-report.json');
const DEFAULT_REPORT_MD = path.join(DATA_DIR, 'route-audit-report.md');

const TRUSTED_CONFIDENCES = new Set(['high', 'medium', 'route-consistent', 'manual']);
const PROTECTED_CONFIRMED_SLUGS = new Set(['x-23']);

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

function buildCumKm(coords) {
  const cum = [0];
  for (let i = 1; i < coords.length; i++) {
    cum.push(cum[i - 1] + haversineKm(coords[i - 1], coords[i]));
  }
  return cum;
}

function projectOntoPolyline(target, pathCoords, cumKm) {
  const cosLat = Math.cos((target[0] * Math.PI) / 180);
  let bestDistKm = Infinity;
  let bestS = 0;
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
    const t = lenSq > 0 ? Math.max(0, Math.min(1, ((tx - ax) * dx + (ty - ay) * dy) / lenSq)) : 0;
    const pLat = ay + t * dy;
    const pLng = (ax + t * dx) / cosLat;
    const distKm = haversineKm(target, [pLat, pLng]);
    if (distKm < bestDistKm) {
      bestDistKm = distKm;
      bestS = cumKm[i] + t * (cumKm[i + 1] - cumKm[i]);
      bestCoord = [pLat, pLng];
    }
  }
  return { distKm: bestDistKm, sKm: bestS, coord: bestCoord };
}

function detectSelfLoops(pathCoords, closeDistKm = 0.2, minLoopKm = 0.8, maxLoopKm = 6.0) {
  const loops = [];
  const cum = buildCumKm(pathCoords);
  let lastLoopEndIdx = -1;
  for (let i = 3; i < pathCoords.length; i++) {
    if (i <= lastLoopEndIdx) continue;
    for (let j = i - 3; j >= 0; j--) {
      const spanKm = cum[i] - cum[j];
      if (spanKm > maxLoopKm) break;
      if (spanKm >= minLoopKm && haversineKm(pathCoords[j], pathCoords[i]) <= closeDistKm) {
        loops.push({ startIdx: j, endIdx: i, loopKm: Number(spanKm.toFixed(2)) });
        lastLoopEndIdx = i;
        break;
      }
    }
  }
  return loops;
}

function detectHairpinSpikes(pathCoords) {
  let count = 0;
  for (let i = 1; i < pathCoords.length - 1; i++) {
    const d1 = haversineKm(pathCoords[i - 1], pathCoords[i]);
    const d2 = haversineKm(pathCoords[i], pathCoords[i + 1]);
    const dDirect = haversineKm(pathCoords[i - 1], pathCoords[i + 1]);
    if (d1 < 1.5 && d2 < 1.5 && dDirect < 0.25 && d1 + d2 > 0.5) {
      count++;
    }
  }
  return count;
}

function median(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function isTrustedCoordEntry(entry) {
  if (!entry) return false;
  if (entry.status !== 'ok') return false;
  if (entry.culprit) return false;
  if (entry.source === 'interpolated') return false;
  if (!TRUSTED_CONFIDENCES.has(entry.confidence)) return false;
  if (typeof entry.lat !== 'number' || typeof entry.lng !== 'number') return false;
  return inKarachiBbox(entry.lat, entry.lng);
}

function untrustedReason(entry) {
  if (!entry) return 'missing';
  if (entry.culprit || entry.status === 'rejected') return 'rejected';
  if (entry.source === 'interpolated' || entry.confidence === 'estimated') return 'interpolated';
  if (entry.status === 'needsManual') return 'needsManual';
  if (entry.status !== 'ok') return entry.status || 'unresolved';
  if (!TRUSTED_CONFIDENCES.has(entry.confidence)) return `untrusted:${entry.confidence || 'none'}`;
  if (typeof entry.lat !== 'number' || typeof entry.lng !== 'number') return 'no-coords';
  if (!inKarachiBbox(entry.lat, entry.lng)) return 'out-of-bbox';
  return 'unknown';
}

function csvEscape(value) {
  const s = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function runAudit({ writeCsv = false, markUnreliable = false, csvPath = DEFAULT_CSV_OUT } = {}) {
  const scRaw = JSON.parse(fs.readFileSync(COORDS_FILE, 'utf8'));
  const scBySlug = new Map((scRaw.stops || []).map((s) => [s.slug, s]));
  const coreMap = JSON.parse(fs.readFileSync(CORE_MAP_FILE, 'utf8'));
  const extMap = JSON.parse(fs.readFileSync(EXT_MAP_FILE, 'utf8'));

  const coreBySlug = new Map((coreMap.routes || []).map((r) => [r.slug, r]));
  const extBySlug = new Map((extMap.routes || []).map((r) => [r.slug, r]));

  const client = new MongoClient(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  await client.connect();

  try {
    const db = client.db(process.env.DB_NAME || 'manzil_db');
    const [dbRoutes, dbStops] = await Promise.all([
      db.collection(process.env.ROUTES_COLLECTION || 'bus_routes_v2')
        .find({ isActive: true })
        .sort({ category: 1, code: 1 })
        .toArray(),
      db.collection('stops').find({ isActive: true }).toArray()
    ]);

    const stopById = new Map(dbStops.map((s) => [String(s._id), s]));

    // 1. Collect routes per active stop & detect missing/untrusted stops
    const routesByStopSlug = new Map(); // slug -> { name, slug, routes: Set<label> }
    const orderedStopsByRoute = new Map();

    for (const r of dbRoutes) {
      const routeLabel = `${r.code} (${r.category})`;
      const ordered = (r.stops && r.stops.length > 0
        ? [...r.stops].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((st) => stopById.get(String(st.stopId)))
        : (r.stopIds || []).map((id) => stopById.get(String(id)))
      ).filter(Boolean);

      orderedStopsByRoute.set(r.slug, ordered);
      for (const sd of ordered) {
        if (!routesByStopSlug.has(sd.slug)) {
          routesByStopSlug.set(sd.slug, { name: sd.name, slug: sd.slug, routes: new Set() });
        }
        routesByStopSlug.get(sd.slug).routes.add(routeLabel);
      }
    }

    const missingOrUntrustedStops = [];
    for (const sd of dbStops) {
      const entry = scBySlug.get(sd.slug);
      if (!isTrustedCoordEntry(entry)) {
        const ref = routesByStopSlug.get(sd.slug);
        const routesList = ref ? Array.from(ref.routes).sort() : [];
        missingOrUntrustedStops.push({
          name: sd.name,
          slug: sd.slug,
          routeCount: routesList.length,
          routes: routesList,
          reason: untrustedReason(entry)
        });
      }
    }

    missingOrUntrustedStops.sort(
      (a, b) => b.routeCount - a.routeCount || a.name.localeCompare(b.name)
    );

    // 2. Detect currently-trusted stops that are severe spatial outliers vs DB neighbours
    const neighborDistsBySlug = new Map();
    const interiorSpikeBySlug = new Map();
    for (const r of dbRoutes) {
      const ordered = orderedStopsByRoute.get(r.slug) || [];
      const trustedOnRoute = ordered
        .map((sd, idx) => ({ sd, idx, entry: scBySlug.get(sd.slug) }))
        .filter((x) => isTrustedCoordEntry(x.entry));

      for (let i = 0; i < trustedOnRoute.length - 1; i++) {
        const a = trustedOnRoute[i];
        const b = trustedOnRoute[i + 1];
        const d = haversineKm([a.entry.lat, a.entry.lng], [b.entry.lat, b.entry.lng]);
        if (!neighborDistsBySlug.has(a.sd.slug)) neighborDistsBySlug.set(a.sd.slug, []);
        if (!neighborDistsBySlug.has(b.sd.slug)) neighborDistsBySlug.set(b.sd.slug, []);
        neighborDistsBySlug.get(a.sd.slug).push({ km: d, route: r.code });
        neighborDistsBySlug.get(b.sd.slug).push({ km: d, route: r.code });
      }
      for (let i = 1; i < trustedOnRoute.length - 1; i++) {
        const prev = trustedOnRoute[i - 1];
        const cur = trustedOnRoute[i];
        const nxt = trustedOnRoute[i + 1];
        const d1 = haversineKm([prev.entry.lat, prev.entry.lng], [cur.entry.lat, cur.entry.lng]);
        const d2 = haversineKm([cur.entry.lat, cur.entry.lng], [nxt.entry.lat, nxt.entry.lng]);
        const dSkip = haversineKm([prev.entry.lat, prev.entry.lng], [nxt.entry.lat, nxt.entry.lng]);
        if (d1 > 2.5 && d2 > 2.5 && dSkip < Math.min(d1, d2) * 0.65) {
          if (!interiorSpikeBySlug.has(cur.sd.slug)) interiorSpikeBySlug.set(cur.sd.slug, []);
          interiorSpikeBySlug.get(cur.sd.slug).push({
            route: r.code,
            prev: prev.sd.slug,
            next: nxt.sd.slug,
            d1Km: Number(d1.toFixed(2)),
            d2Km: Number(d2.toFixed(2)),
            skipKm: Number(dSkip.toFixed(2))
          });
        }
      }
    }

    const suspectTrustedStops = [];
    for (const [slug, spikes] of interiorSpikeBySlug.entries()) {
      const entry = scBySlug.get(slug);
      const ref = routesByStopSlug.get(slug);
      const edges = neighborDistsBySlug.get(slug) || [];
      const medKm = median(edges.map((e) => e.km));
      // Flag if spikes appear on >= 2 routes OR on a single route with huge spike (> 7 km)
      if (spikes.length >= 2 || spikes.some((sp) => Math.min(sp.d1Km, sp.d2Km) > 7.0)) {
        suspectTrustedStops.push({
          name: ref?.name || slug,
          slug,
          coord: [entry.lat, entry.lng],
          confidence: entry.confidence,
          source: entry.source,
          routeCount: ref ? ref.routes.size : 0,
          medianNeighbourKm: Number(medKm.toFixed(2)),
          spikeRoutes: spikes.map((s) => `${s.route} (${s.prev}→${s.next}: ${s.d1Km}+${s.d2Km}km vs ${s.skipKm}km)`),
          googleMapsUrl: `https://www.google.com/maps?q=${entry.lat},${entry.lng}`
        });
      }
    }
    suspectTrustedStops.sort((a, b) => b.routeCount - a.routeCount);
    const suspectSlugSet = new Set(suspectTrustedStops.map((s) => s.slug));

    // 3. Audit all 77 active routes
    const routeAudits = [];

    for (const r of dbRoutes) {
      const ordered = orderedStopsByRoute.get(r.slug) || [];
      const coreRoute = coreBySlug.get(r.slug);
      const extRoute = extBySlug.get(r.slug);
      const mapRoute = coreRoute || extRoute || null;
      const dataset = coreRoute ? 'core' : extRoute ? 'extended' : 'none';
      const isConfirmedManualTrace =
        PROTECTED_CONFIRMED_SLUGS.has(r.slug) || mapRoute?.source === 'manual-kml-trace';

      const trustedStops = [];
      const missingStops = [];
      let maxConsecutiveMissing = 0;
      let curMissing = 0;

      for (let i = 0; i < ordered.length; i++) {
        const sd = ordered[i];
        const entry = scBySlug.get(sd.slug);
        if (isTrustedCoordEntry(entry)) {
          trustedStops.push({
            dbOrder: i + 1,
            slug: sd.slug,
            name: sd.name,
            coord: [entry.lat, entry.lng],
            isSuspect: suspectSlugSet.has(sd.slug)
          });
          curMissing = 0;
        } else {
          missingStops.push({ dbOrder: i + 1, slug: sd.slug, name: sd.name });
          curMissing++;
          if (curMissing > maxConsecutiveMissing) maxConsecutiveMissing = curMissing;
        }
      }

      const rawPath =
        mapRoute && Array.isArray(mapRoute.path) && mapRoute.path.length >= 2
          ? mapRoute.path
          : mapRoute && Array.isArray(mapRoute.points) && mapRoute.points.length >= 2
            ? mapRoute.points.map((p) => p.coord)
            : [];

      const pathKm = rawPath.length >= 2 ? polylineLenKm(rawPath) : 0;
      const cumKm = rawPath.length >= 2 ? buildCumKm(rawPath) : [0];

      // Check direction alignment between rawPath and trustedStops
      let pathDirected = rawPath;
      let cumDirected = cumKm;
      if (rawPath.length >= 2 && trustedStops.length >= 2) {
        const firstCoord = trustedStops[0].coord;
        const lastCoord = trustedStops[trustedStops.length - 1].coord;
        const fwdScore =
          haversineKm(rawPath[0], firstCoord) + haversineKm(rawPath[rawPath.length - 1], lastCoord);
        const revScore =
          haversineKm(rawPath[0], lastCoord) + haversineKm(rawPath[rawPath.length - 1], firstCoord);
        if (revScore + 0.25 < fwdScore) {
          pathDirected = [...rawPath].reverse();
          cumDirected = buildCumKm(pathDirected);
        }
      }

      // Project every trusted DB stop onto the path
      const projections =
        pathDirected.length >= 2
          ? trustedStops.map((st) => ({
              ...st,
              ...projectOntoPolyline(st.coord, pathDirected, cumDirected)
            }))
          : [];

      // Stops far from the line (> 0.5 km), excluding confirmed manual trace X-23 which has user-confirmed local placements
      const stopsFarFromLine = projections
        .filter((p) => p.distKm > 0.5)
        .map((p) => ({
          dbOrder: p.dbOrder,
          slug: p.slug,
          name: p.name,
          distKm: Number(p.distKm.toFixed(2)),
          isSuspect: p.isSuspect
        }));

      // Missing trusted stops from mapRoute.points (detects silent pruning!)
      const mapPointSlugs = new Set((mapRoute?.points || []).map((p) => p.slug));
      const droppedTrustedStops = trustedStops
        .filter((st) => !mapPointSlugs.has(st.slug))
        .map((st) => st.slug);

      // Clean trusted chain length (ignoring known suspect outliers for cleaner route detour check)
      const nonSuspectProjs = projections.filter((p) => !p.isSuspect);
      let trustedChainKm = 0;
      const detourLegs = [];
      const backtrackingSteps = [];
      let totalBacktrackKm = 0;

      for (let i = 0; i < nonSuspectProjs.length - 1; i++) {
        const a = nonSuspectProjs[i];
        const b = nonSuspectProjs[i + 1];
        const straightKm = haversineKm(a.coord, b.coord);
        trustedChainKm += straightKm;
        const deltaS = b.sKm - a.sKm;
        if (deltaS < -0.6) {
          backtrackingSteps.push({
            from: a.slug,
            to: b.slug,
            backtrackKm: Number(Math.abs(deltaS).toFixed(2))
          });
          totalBacktrackKm += Math.abs(deltaS);
        } else if (straightKm >= 0.6 && deltaS / straightKm > 1.9 && deltaS - straightKm > 1.8) {
          detourLegs.push({
            from: a.slug,
            to: b.slug,
            straightKm: Number(straightKm.toFixed(2)),
            pathKm: Number(deltaS.toFixed(2)),
            ratio: Number((deltaS / straightKm).toFixed(2))
          });
        }
      }

      // Compare apples-to-apples: path distance covered between first & last clean trusted stop
      const firstClean = nonSuspectProjs[0];
      const lastClean = nonSuspectProjs[nonSuspectProjs.length - 1];
      const coveredPathKm =
        firstClean && lastClean && nonSuspectProjs.length >= 2
          ? Math.abs(lastClean.sKm - firstClean.sKm)
          : pathKm;
      const overallDetourRatio =
        trustedChainKm >= 1.0 && nonSuspectProjs.length >= 2
          ? Number((coveredPathKm / trustedChainKm).toFixed(2))
          : 1;

      const selfLoops = pathDirected.length >= 4 ? detectSelfLoops(pathDirected) : [];
      const hairpinCount = pathDirected.length >= 4 ? detectHairpinSpikes(pathDirected) : 0;

      // Start / end truncation check: ONLY flag if the actual DB first/last stop (dbOrder === 1 or total)
      // has a trusted non-suspect coordinate and the ENTIRE path misses that stop by > 1.5 km
      // (a path that extends further past the first/last stop, like EV-2/EV-4 inside Bahria Town,
      // still passes through the stop with distKm ~ 0 and is NOT truncated).
      const startGapKm =
        firstClean && firstClean.dbOrder === 1 && pathDirected.length >= 2
          ? Number(firstClean.distKm.toFixed(2))
          : 0;
      const endGapKm =
        lastClean && lastClean.dbOrder === ordered.length && pathDirected.length >= 2
          ? Number(lastClean.distKm.toFixed(2))
          : 0;

      // Determine objective reliability flags
      const unreliableReasons = [];
      const isOfficialKml = dataset === 'core' && mapRoute?.source === 'thinktransportation-kml';
      if (!isConfirmedManualTrace) {
        if (!mapRoute || rawPath.length < 2) {
          unreliableReasons.push('no-map-path');
        } else {
          const trustedPct = ordered.length > 0 ? trustedStops.length / ordered.length : 0;
          const severeFarStops = stopsFarFromLine.filter((s) => !s.isSuspect && s.distKm > 1.0);
          const moderateFarStops = stopsFarFromLine.filter((s) => !s.isSuspect && s.distKm > 0.5);
          const maxSingleBacktrack = backtrackingSteps.reduce(
            (mx, st) => Math.max(mx, st.backtrackKm),
            0
          );

          if (overallDetourRatio > 1.6) {
            unreliableReasons.push(`detour-ratio:${overallDetourRatio}x`);
          }
          if (
            !isOfficialKml &&
            (detourLegs.length >= 2 || detourLegs.some((l) => l.pathKm - l.straightKm > 4.0))
          ) {
            unreliableReasons.push(`detour-legs:${detourLegs.length}`);
          }
          if (totalBacktrackKm > 2.5 || maxSingleBacktrack > 2.0) {
            unreliableReasons.push(`backtracking:${totalBacktrackKm.toFixed(1)}km`);
          }
          if (selfLoops.length > 0) {
            unreliableReasons.push(`self-loops:${selfLoops.length}`);
          }
          if (severeFarStops.length >= 2 || moderateFarStops.length >= 4) {
            unreliableReasons.push(`stops-far-from-line:${moderateFarStops.length}`);
          }
          if (startGapKm > 1.5 || endGapKm > 1.5) {
            unreliableReasons.push(`truncated-endpoint:${Math.max(startGapKm, endGapKm)}km`);
          }
          if (dataset === 'extended' && (trustedPct < 0.45 || maxConsecutiveMissing >= 5)) {
            unreliableReasons.push(
              `low-coord-coverage:${trustedStops.length}/${ordered.length}(maxGap=${maxConsecutiveMissing})`
            );
          }
        }
      }

      const pathReliable = isConfirmedManualTrace || unreliableReasons.length === 0;

      routeAudits.push({
        code: r.code,
        slug: r.slug,
        category: r.category,
        dataset,
        source: mapRoute?.source || 'none',
        confirmedTrace: isConfirmedManualTrace,
        totalDbStops: ordered.length,
        trustedStopCount: trustedStops.length,
        missingStopCount: missingStops.length,
        maxConsecutiveMissing,
        mapPointCount: mapRoute?.points?.length || 0,
        droppedTrustedStops,
        pathKm: Number(pathKm.toFixed(2)),
        trustedChainKm: Number(trustedChainKm.toFixed(2)),
        overallDetourRatio,
        detourLegs,
        backtrackingSteps,
        totalBacktrackKm: Number(totalBacktrackKm.toFixed(2)),
        selfLoops,
        hairpinCount,
        stopsFarFromLine,
        startGapKm,
        endGapKm,
        pathReliable,
        unreliableReasons
      });
    }

    // Combine missing/untrusted stops + severe spatial outliers (deduplicated, sorted by routeCount desc)
    const allStopsNeedingCoords = [
      ...missingOrUntrustedStops,
      ...suspectTrustedStops.map((s) => ({
        name: s.name,
        slug: s.slug,
        routeCount: s.routeCount,
        routes: Array.from(routesByStopSlug.get(s.slug)?.routes || []).sort(),
        reason: `suspect-outlier (${s.medianNeighbourKm}km medNbr)`
      }))
    ].sort((a, b) => b.routeCount - a.routeCount || a.name.localeCompare(b.name));

    // Optional: write CSV (name,slug,lat,lng) for all missing/untrusted/suspect stops sorted by routeCount desc
    if (writeCsv) {
      const header = 'name,slug,lat,lng';
      const rows = allStopsNeedingCoords.map(
        (s) => `${csvEscape(s.name)},${csvEscape(s.slug)},,`
      );
      fs.writeFileSync(csvPath, [header, ...rows].join('\n') + '\n', 'utf8');
      console.log(`Wrote ${rows.length} stops to ${csvPath}`);
    }

    // Optional: mark unreliable routes (`unverifiedPath: true`, `unreliableReasons`) in core & extended JSON
    // STRICTLY preserving X-23 byte-for-byte untouched!
    if (markUnreliable) {
      const x23Before = JSON.stringify(extMap.routes.find((r) => r.slug === 'x-23'));
      const auditBySlug = new Map(routeAudits.map((a) => [a.slug, a]));
      const patchFile = (filePath, json) => {
        let marked = 0;
        let cleared = 0;
        for (const mr of json.routes || []) {
          if (PROTECTED_CONFIRMED_SLUGS.has(mr.slug) || mr.source === 'manual-kml-trace') {
            // NEVER modify confirmed X-23!
            continue;
          }
          const a = auditBySlug.get(mr.slug);
          if (!a) continue;
          if (!a.pathReliable) {
            mr.unverifiedPath = true;
            mr.unreliableReasons = a.unreliableReasons;
            marked++;
          } else {
            if (mr.unverifiedPath) cleared++;
            delete mr.unverifiedPath;
            delete mr.unreliableReasons;
          }
        }
        fs.writeFileSync(filePath, JSON.stringify(json), 'utf8');
        return { marked, cleared };
      };
      const coreRes = patchFile(CORE_MAP_FILE, coreMap);
      const extRes = patchFile(EXT_MAP_FILE, extMap);
      const x23After = JSON.stringify(
        JSON.parse(fs.readFileSync(EXT_MAP_FILE, 'utf8')).routes.find((r) => r.slug === 'x-23')
      );
      if (x23Before !== x23After) {
        throw new Error('SAFETY ABORT: X-23 trace changed unexpectedly!');
      }
      console.log(`Marked unverifiedPath -> core: ${coreRes.marked}, extended: ${extRes.marked} (X-23 verified unchanged)`);
    }

    const report = {
      generatedAt: new Date().toISOString(),
      totals: {
        activeRoutes: dbRoutes.length,
        activeStops: dbStops.length,
        trustedStops: dbStops.length - missingOrUntrustedStops.length,
        missingOrUntrustedStops: missingOrUntrustedStops.length,
        suspectTrustedStops: suspectTrustedStops.length,
        totalCsvStops: allStopsNeedingCoords.length,
        reliableRoutes: routeAudits.filter((a) => a.pathReliable).length,
        unreliableRoutes: routeAudits.filter((a) => !a.pathReliable).length
      },
      missingOrUntrustedStops,
      suspectTrustedStops,
      allStopsNeedingCoords,
      routeAudits
    };

    fs.writeFileSync(DEFAULT_REPORT_JSON, JSON.stringify(report, null, 2), 'utf8');

    // Generate single clean Markdown audit report for the user
    const md = [];
    md.push('# Full 77-Route Map & Stop Coordinate Audit Report');
    md.push('');
    md.push(`Generated: ${report.generatedAt}`);
    md.push('');
    md.push('## Summary');
    md.push('');
    md.push(`- **Active routes audited:** ${report.totals.activeRoutes}`);
    md.push(`  - **Reliable (drawn solid):** ${report.totals.reliableRoutes} (including confirmed \`X-23\` KML trace, untouched)`);
    md.push(`  - **Unreliable (drawn dashed as "unverified"):** ${report.totals.unreliableRoutes}`);
    md.push(`- **Active stops audited:** ${report.totals.activeStops}`);
    md.push(`  - **Trusted coordinates:** ${report.totals.trustedStops} (${report.totals.suspectTrustedStops} flagged as severe spatial outliers below)`);
    md.push(`  - **Missing or untrusted coordinates:** ${report.totals.missingOrUntrustedStops}`);
    md.push(`  - **Total rows in \`missing-stops.csv\`:** ${report.totals.totalCsvStops} (${report.totals.missingOrUntrustedStops} missing/untrusted + ${report.totals.suspectTrustedStops} spatial outliers)`);
    md.push('');
    md.push('---');
    md.push('');
    md.push('## 1. Stops With No, Untrusted, or Outlier Coordinates (Sorted by Routes Affected)');
    md.push('');
    md.push('Each stop is listed **once**. Fill `lat,lng` in `server/scripts/data/missing-stops.csv` and run `node server/scripts/import-stops-csv.js` (dry-run by default) then `--apply`.');
    md.push('');
    md.push('| # | Stop Name | Slug | Status / Reason | Routes Count | Affected Routes |');
    md.push('|---|---|---|---|---:|---|');
    allStopsNeedingCoords.forEach((s, idx) => {
      md.push(`| ${idx + 1} | ${s.name} | \`${s.slug}\` | ${s.reason} | ${s.routeCount} | ${s.routes.join(', ')} |`);
    });
    md.push('');
    md.push('### Suspect Currently-Trusted Outliers (Included Above for Review)');
    md.push('');
    for (const s of suspectTrustedStops) {
      md.push(`- **${s.name}** (\`${s.slug}\`) — currently \`${s.confidence}\` at \`[${s.coord[0]}, ${s.coord[1]}]\` ([Google Maps](${s.googleMapsUrl})), median neighbour distance **${s.medianNeighbourKm} km** across **${s.routeCount} routes**: ${s.spikeRoutes.join('; ')}`);
    }
    md.push('');
    md.push('---');
    md.push('');
    md.push('## 2. Routes With Detours, Backtracking, Self-Loops, Stops Far From Line, or Low Coverage');
    md.push('');
    md.push('| Route | Slug | Dataset | Render | Trusted Stops | Path km (Ratio) | Backtracking | Loops | Stops > 500 m Off Line | Silently Pruned Trusted Stops | Unreliable Reasons |');
    md.push('|---|---|---|---|---:|---:|---:|---:|---|---|---|');
    const flaggedRoutes = routeAudits
      .filter(
        (a) =>
          !a.pathReliable ||
          a.detourLegs.length > 0 ||
          a.backtrackingSteps.length > 0 ||
          a.selfLoops.length > 0 ||
          a.stopsFarFromLine.length > 0 ||
          a.droppedTrustedStops.length > 0
      )
      .sort((a, b) => Number(a.pathReliable) - Number(b.pathReliable) || b.unreliableReasons.length - a.unreliableReasons.length || a.code.localeCompare(b.code));

    for (const a of flaggedRoutes) {
      const renderTag = a.confirmedTrace ? 'SOLID (Confirmed KML)' : a.pathReliable ? 'SOLID' : '**DASHED (Unverified)**';
      const farSummary = a.stopsFarFromLine.length
        ? a.stopsFarFromLine.map((f) => `${f.slug} (${f.distKm} km${f.isSuspect ? ', outlier' : ''})`).join(', ')
        : '—';
      const droppedSummary = a.droppedTrustedStops.length ? a.droppedTrustedStops.join(', ') : '—';
      const reasonSummary = a.unreliableReasons.length ? a.unreliableReasons.join(', ') : '—';
      md.push(
        `| ${a.code} | \`${a.slug}\` | ${a.dataset} | ${renderTag} | ${a.trustedStopCount}/${a.totalDbStops} | ${a.pathKm} km (${a.overallDetourRatio}x) | ${a.totalBacktrackKm > 0 ? `${a.totalBacktrackKm} km` : '—'} | ${a.selfLoops.length || '—'} | ${farSummary} | ${droppedSummary} | ${reasonSummary} |`
      );
    }
    md.push('');
    md.push('### Clean Reliable Routes (Drawn Solid)');
    md.push('');
    const solidRoutes = routeAudits.filter((a) => a.pathReliable);
    md.push(solidRoutes.map((a) => `\`${a.code}\` (${a.slug}${a.confirmedTrace ? ', confirmed KML' : ''})`).join(', '));
    md.push('');

    fs.writeFileSync(DEFAULT_REPORT_MD, md.join('\n'), 'utf8');
    return report;
  } finally {
    await client.close();
  }
}

if (require.main === module) {
  const args = new Set(process.argv.slice(2));
  runAudit({
    writeCsv: args.has('--write-csv'),
    markUnreliable: args.has('--mark-unreliable')
  })
    .then((report) => {
      const t = report.totals;
      console.log('\n=== FULL 77-ROUTE AUDIT SUMMARY ===');
      console.log(
        `Routes: ${t.activeRoutes} total | ${t.reliableRoutes} reliable | ${t.unreliableRoutes} unreliable (will draw dashed)`
      );
      console.log(
        `Stops:  ${t.activeStops} active | ${t.trustedStops} trusted | ${t.missingOrUntrustedStops} missing/untrusted | ${t.suspectTrustedStops} suspect trusted outliers`
      );

      console.log('\n--- TOP 25 MISSING/UNTRUSTED STOPS (by routes affected) ---');
      report.missingOrUntrustedStops.slice(0, 25).forEach((s, i) => {
        console.log(
          `  ${String(i + 1).padStart(2, ' ')}. ${s.name} [${s.slug}] (${s.reason}) -> ${s.routeCount} route(s): ${s.routes.join(', ')}`
        );
      });

      console.log('\n--- SUSPECT TRUSTED STOPS (spatial outliers) ---');
      report.suspectTrustedStops.forEach((s) => {
        console.log(
          `  - ${s.name} [${s.slug}] (${s.confidence}) @ ${JSON.stringify(s.coord)} | ${s.routeCount} routes | medNbr=${s.medianNeighbourKm}km | ${s.spikeRoutes.join(' ; ')}`
        );
      });

      console.log('\n--- ROUTES WITH ISSUES (unreliable / detours / backtracking / far stops / dropped stops) ---');
      for (const a of report.routeAudits) {
        const hasAnyIssue =
          !a.pathReliable ||
          a.droppedTrustedStops.length > 0 ||
          a.stopsFarFromLine.length > 0 ||
          a.detourLegs.length > 0 ||
          a.backtrackingSteps.length > 0 ||
          a.selfLoops.length > 0;
        if (!hasAnyIssue) continue;
        console.log(
          `  [${a.pathReliable ? 'SOLID ' : 'DASHED'}] ${a.code.padEnd(16)} (${a.slug.padEnd(16)} ${a.dataset.padEnd(8)}) | stops=${a.trustedStopCount}/${a.totalDbStops} | ${a.pathKm}km (${a.overallDetourRatio}x) | far=${a.stopsFarFromLine.length} | dropped=${a.droppedTrustedStops.length} | back=${a.totalBacktrackKm}km | loops=${a.selfLoops.length} | reasons=[${a.unreliableReasons.join(', ')}]`
        );
      }

      console.log('\n--- CLEAN RELIABLE ROUTES ---');
      const clean = report.routeAudits.filter((a) => a.pathReliable);
      console.log(`  (${clean.length}): ${clean.map((a) => `${a.code}${a.confirmedTrace ? '[KML]' : ''}`).join(', ')}`);
      console.log(`\nFull JSON saved to ${DEFAULT_REPORT_JSON}`);
    })
    .catch((err) => {
      console.error('Audit failed:', err);
      process.exit(1);
    });
}

module.exports = { runAudit, isTrustedCoordEntry, untrustedReason };
