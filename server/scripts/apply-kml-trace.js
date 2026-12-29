/**
 * Applies a hand-traced KML LineString directly to a single route in
 * client/src/data/karachi-bus-map-extended.json without running OSRM,
 * pruning, simplification, or distance filters on the traced path.
 *
 * Places every DB stop onto the verified traced line in DB order:
 * - First DB stop is pinned to the start of the line, last DB stop to the end.
 * - Stops with coordinates are placed at the nearest point on the line (no 300 m
 *   exclusion); any stop that would fall out of DB order is placed at the nearest
 *   point on the line strictly between its neighbours.
 * - Stops without coordinates are spaced evenly by arc length along the line
 *   between their previous and next stops.
 * - Any stop > 300 m from the traced line or without coordinates is marked
 *   `approximate: true` (for this route's map only; global coordinates and
 *   nearest-stops.json are never modified).
 *
 * Usage:
 *   node scripts/apply-kml-trace.js <route-slug> <kml-path>
 */

const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const STOP_COORDS_PATH = path.resolve(__dirname, 'data/stop-coordinates.json');
const EXT_MAP_PATH = path.resolve(__dirname, '../../client/src/data/karachi-bus-map-extended.json');
const APPROXIMATE_THRESHOLD_METERS = 300;
const MIN_MONOTONIC_GAP_METERS = 80;

function haversineMeters(a, b) {
  const R = 6371000;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a[0] * Math.PI) / 180) *
      Math.cos((b[0] * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function buildCumArcMeters(line) {
  const cum = [0];
  for (let i = 1; i < line.length; i++) {
    cum.push(cum[i - 1] + haversineMeters(line[i - 1], line[i]));
  }
  return cum;
}

function pointAtArcMeters(line, cum, sMeters) {
  const total = cum[cum.length - 1];
  const clamped = Math.max(0, Math.min(total, sMeters));
  if (clamped <= 0) return [line[0][0], line[0][1]];
  if (clamped >= total) return [line[line.length - 1][0], line[line.length - 1][1]];

  for (let i = 0; i < line.length - 1; i++) {
    const s0 = cum[i];
    const s1 = cum[i + 1];
    if (clamped >= s0 && clamped <= s1) {
      const segLen = s1 - s0;
      const t = segLen > 0 ? (clamped - s0) / segLen : 0;
      const lat = line[i][0] + t * (line[i + 1][0] - line[i][0]);
      const lng = line[i][1] + t * (line[i + 1][1] - line[i][1]);
      return [Number(lat.toFixed(6)), Number(lng.toFixed(6))];
    }
  }
  return [line[line.length - 1][0], line[line.length - 1][1]];
}

function projectOntoArcRange(target, line, cum, minS, maxS) {
  const cosLat = Math.cos((target[0] * Math.PI) / 180);
  let bestDistM = Infinity;
  let bestS = minS;
  let bestCoord = pointAtArcMeters(line, cum, minS);

  for (let i = 0; i < line.length - 1; i++) {
    const s0 = cum[i];
    const s1 = cum[i + 1];
    if (s1 < minS || s0 > maxS) continue;

    const segLen = s1 - s0;
    const a = line[i];
    const b = line[i + 1];
    const ax = a[1] * cosLat;
    const ay = a[0];
    const bx = b[1] * cosLat;
    const by = b[0];
    const tx = target[1] * cosLat;
    const ty = target[0];
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;

    let t = lenSq > 0 ? ((tx - ax) * dx + (ty - ay) * dy) / lenSq : 0;
    const tMin = segLen > 0 ? Math.max(0, (minS - s0) / segLen) : 0;
    const tMax = segLen > 0 ? Math.min(1, (maxS - s0) / segLen) : 1;
    t = Math.max(tMin, Math.min(tMax, t));

    const pLat = ay + t * dy;
    const pLng = (ax + t * dx) / cosLat;
    const distM = haversineMeters(target, [pLat, pLng]);
    if (distM < bestDistM) {
      bestDistM = distM;
      bestS = s0 + t * segLen;
      bestCoord = [Number(pLat.toFixed(6)), Number(pLng.toFixed(6))];
    }
  }

  return { s: bestS, distMeters: bestDistM, coord: bestCoord };
}

function parseSingleLineKml(kmlText) {
  const matches = [
    ...kmlText.matchAll(
      /<LineString[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>[\s\S]*?<\/LineString>/g
    )
  ];
  if (matches.length !== 1) {
    throw new Error(`Expected exactly 1 <LineString> in KML, found ${matches.length}`);
  }
  const coords = matches[0][1]
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => {
      const parts = tok.split(',').map(Number);
      if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
        throw new Error(`Invalid coordinate token in KML: ${tok}`);
      }
      // KML order is lng,lat[,alt] -> convert verbatim to [lat, lng]
      return [parts[1], parts[0]];
    });

  if (coords.length < 2) {
    throw new Error(`KML LineString has too few coordinates (${coords.length})`);
  }
  return coords;
}

/**
 * Selects the longest strictly-increasing subsequence of interior coordinated
 * stops along `(0, totalM)`, breaking equal-length ties by lowest sum of
 * distance-to-line (so on-route stops like Manzoor Colony always beat
 * off-route stops like Mehmoodabad).
 */
function selectMonotoneAnchorIndices(items, totalM) {
  const interior = items.filter(
    (it) =>
      it.idx > 0 &&
      it.idx < items.length - 1 &&
      it.hasCoord &&
      it.rawS > 0 &&
      it.rawS < totalM
  );
  const m = interior.length;
  if (m === 0) return [0, items.length - 1];

  const dpLen = new Array(m).fill(1);
  const dpCost = interior.map((it) => it.rawDistM);
  const prev = new Array(m).fill(-1);

  for (let i = 0; i < m; i++) {
    for (let j = 0; j < i; j++) {
      if (interior[j].rawS < interior[i].rawS) {
        const candLen = dpLen[j] + 1;
        const candCost = dpCost[j] + interior[i].rawDistM;
        if (candLen > dpLen[i] || (candLen === dpLen[i] && candCost < dpCost[i])) {
          dpLen[i] = candLen;
          dpCost[i] = candCost;
          prev[i] = j;
        }
      }
    }
  }

  let best = 0;
  for (let i = 1; i < m; i++) {
    if (dpLen[i] > dpLen[best] || (dpLen[i] === dpLen[best] && dpCost[i] < dpCost[best])) {
      best = i;
    }
  }

  const chosen = [];
  for (let cur = best; cur !== -1; cur = prev[cur]) {
    chosen.push(interior[cur].idx);
  }
  chosen.reverse();
  return [0, ...chosen, items.length - 1];
}

async function main() {
  const [routeSlug, kmlArg] = process.argv.slice(2);
  if (!routeSlug || !kmlArg) {
    console.error('Usage: node scripts/apply-kml-trace.js <route-slug> <kml-path>');
    process.exit(1);
  }

  const kmlPath = path.resolve(process.cwd(), kmlArg);
  const kmlText = fs.readFileSync(kmlPath, 'utf8');
  const rawTrace = parseSingleLineKml(kmlText);
  const rawCum = buildCumArcMeters(rawTrace);
  const totalM = rawCum[rawCum.length - 1];

  console.log(
    `KML verified: 1 LineString, ${rawTrace.length} vertices, ${(totalM / 1000).toFixed(2)} km`
  );
  console.log(`  Raw KML start [lat, lng]: ${JSON.stringify(rawTrace[0])}`);
  console.log(`  Raw KML end   [lat, lng]: ${JSON.stringify(rawTrace[rawTrace.length - 1])}`);

  const scRaw = JSON.parse(fs.readFileSync(STOP_COORDS_PATH, 'utf8'));
  const scBySlug = new Map(scRaw.stops.map((s) => [s.slug, s]));
  const extMap = JSON.parse(fs.readFileSync(EXT_MAP_PATH, 'utf8'));

  const client = new MongoClient(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  await client.connect();

  try {
    const db = client.db(process.env.DB_NAME || 'manzil_db');
    const dbRoute = await db
      .collection(process.env.ROUTES_COLLECTION || 'bus_routes_v2')
      .findOne({ slug: routeSlug });
    if (!dbRoute) {
      throw new Error(`Route "${routeSlug}" not found in DB`);
    }

    const stopDocs = await db
      .collection('stops')
      .find({})
      .project({ slug: 1, name: 1, nameUr: 1 })
      .toArray();
    const stopById = new Map(stopDocs.map((s) => [String(s._id), s]));

    const orderedStops = (dbRoute.stops || [])
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((st, idx) => {
        const sd = stopById.get(String(st.stopId));
        return {
          idx,
          dbOrder: idx + 1,
          slug: sd ? sd.slug : null,
          name: sd ? sd.name : st.name,
          nameUr: sd ? sd.nameUr || null : null
        };
      });

    // Reverse traced line if drawn destination -> origin
    const firstWithCoord = orderedStops.find((s) => {
      const e = s.slug && scBySlug.get(s.slug);
      return e && typeof e.lat === 'number' && typeof e.lng === 'number';
    });
    const lastWithCoord = [...orderedStops].reverse().find((s) => {
      const e = s.slug && scBySlug.get(s.slug);
      return e && typeof e.lat === 'number' && typeof e.lng === 'number';
    });

    let finalPath = rawTrace;
    let reversed = false;
    if (firstWithCoord && lastWithCoord) {
      const oE = scBySlug.get(firstWithCoord.slug);
      const dE = scBySlug.get(lastWithCoord.slug);
      const originCoord = [oE.lat, oE.lng];
      const destCoord = [dE.lat, dE.lng];
      const forwardScore =
        haversineMeters(rawTrace[0], originCoord) +
        haversineMeters(rawTrace[rawTrace.length - 1], destCoord);
      const reverseScore =
        haversineMeters(rawTrace[0], destCoord) +
        haversineMeters(rawTrace[rawTrace.length - 1], originCoord);
      if (reverseScore < forwardScore) {
        finalPath = [...rawTrace].reverse();
        reversed = true;
      }
    }

    const cum = buildCumArcMeters(finalPath);
    console.log(
      `  Direction vs DB (${orderedStops[0]?.name} -> ${orderedStops[orderedStops.length - 1]?.name}): ${reversed ? 'REVERSED to match DB order' : 'ALREADY in DB order'}`
    );

    // Step 1: Gather raw unconstrained projections for every stop with coordinates
    const items = orderedStops.map((st) => {
      const ce = st.slug ? scBySlug.get(st.slug) : null;
      const hasCoord = Boolean(ce && typeof ce.lat === 'number' && typeof ce.lng === 'number');
      if (!hasCoord) {
        return {
          ...st,
          hasCoord: false,
          globalCoord: null,
          rawS: null,
          rawDistM: null,
          rawCoord: null,
          isInterpolated: false,
          placedS: null,
          placedCoord: null,
          reordered: false,
          approximate: true
        };
      }
      const globalCoord = [ce.lat, ce.lng];
      const proj = projectOntoArcRange(globalCoord, finalPath, cum, 0, totalM);
      const isInterpolated = ce.source === 'interpolated' || ce.confidence === 'estimated';
      return {
        ...st,
        hasCoord: true,
        globalCoord,
        rawS: proj.s,
        rawDistM: proj.distMeters,
        rawCoord: proj.coord,
        isInterpolated,
        placedS: null,
        placedCoord: null,
        reordered: false,
        approximate: proj.distMeters > APPROXIMATE_THRESHOLD_METERS || isInterpolated
      };
    });

    // Step 2: Pin start and end of line, and lock in the monotone coordinated anchor backbone
    const anchorIndices = selectMonotoneAnchorIndices(items, totalM);
    const anchorSet = new Set(anchorIndices);

    items[0].placedS = 0;
    items[0].placedCoord = [finalPath[0][0], finalPath[0][1]];

    const lastIdx = items.length - 1;
    items[lastIdx].placedS = totalM;
    items[lastIdx].placedCoord = [
      finalPath[finalPath.length - 1][0],
      finalPath[finalPath.length - 1][1]
    ];

    for (const aIdx of anchorIndices) {
      if (aIdx === 0 || aIdx === lastIdx) continue;
      items[aIdx].placedS = items[aIdx].rawS;
      items[aIdx].placedCoord = items[aIdx].rawCoord;
    }

    // Step 3: Place out-of-order / tied coordinated stops at the nearest point
    // strictly between their neighbours along the line
    for (let a = 0; a < anchorIndices.length - 1; a++) {
      const leftIdx = anchorIndices[a];
      const rightIdx = anchorIndices[a + 1];
      const spanM = items[rightIdx].placedS - items[leftIdx].placedS;
      const totalSlots = rightIdx - leftIdx;
      const slotUnit = Math.min(MIN_MONOTONIC_GAP_METERS, spanM / (totalSlots + 1));

      let prevPlacedIdx = leftIdx;
      for (let i = leftIdx + 1; i < rightIdx; i++) {
        if (!items[i].hasCoord || anchorSet.has(i)) continue;
        const stopsAfterPrev = i - prevPlacedIdx;
        const stopsBeforeRight = rightIdx - i;
        const minS = items[prevPlacedIdx].placedS + stopsAfterPrev * slotUnit;
        const maxS = items[rightIdx].placedS - stopsBeforeRight * slotUnit;
        const proj = projectOntoArcRange(items[i].globalCoord, finalPath, cum, minS, maxS);
        items[i].placedS = proj.s;
        items[i].placedCoord = proj.coord;
        items[i].reordered = true;
        prevPlacedIdx = i;
      }
    }

    // Step 4: Evenly space stops without coordinates along the line between
    // their previous and next placed stops
    let i = 0;
    while (i < items.length) {
      if (items[i].placedS !== null) {
        i += 1;
        continue;
      }
      const runStart = i;
      while (i < items.length && items[i].placedS === null) i += 1;
      const runEnd = i - 1;
      const prevIdx = runStart - 1;
      const nextIdx = runEnd + 1;
      const prevS = items[prevIdx].placedS;
      const nextS = items[nextIdx].placedS;
      const count = runEnd - runStart + 1;

      for (let j = 0; j < count; j++) {
        const s = prevS + ((j + 1) / (count + 1)) * (nextS - prevS);
        items[runStart + j].placedS = s;
        items[runStart + j].placedCoord = pointAtArcMeters(finalPath, cum, s);
        items[runStart + j].approximate = true;
      }
    }

    // Step 5: Verify strict monotonicity and build route points array
    const placedPoints = [];
    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      if (idx > 0 && !(it.placedS > items[idx - 1].placedS)) {
        throw new Error(
          `Monotonic order violated at #${it.dbOrder} ${it.slug}: ${it.placedS} <= ${items[idx - 1].placedS}`
        );
      }
      const pt = {
        name: it.name,
        nameUr: it.nameUr,
        slug: it.slug,
        coord: it.placedCoord
      };
      if (it.approximate) {
        pt.approximate = true;
      }
      placedPoints.push(pt);

      const note = !it.hasCoord
        ? 'NO_COORD -> evenly spaced'
        : it.idx === 0
          ? `START (raw dist ${Math.round(it.rawDistM)}m)`
          : it.idx === lastIdx
            ? `END (raw dist ${Math.round(it.rawDistM)}m)`
            : it.reordered
              ? `REORDERED between neighbours (raw dist ${Math.round(it.rawDistM)}m)`
              : `snapped (dist ${Math.round(it.rawDistM)}m)`;
      console.log(
        `  #${String(it.dbOrder).padStart(2, ' ')} ${it.name.padEnd(18)} (${String(it.slug).padEnd(16)}) | s=${(it.placedS / 1000).toFixed(3).padStart(6)}km | ${it.approximate ? 'APPROX' : 'EXACT '} | ${JSON.stringify(it.placedCoord).padEnd(24)} | ${note}`
      );
    }

    const routeIdx = extMap.routes.findIndex((r) => r.slug === routeSlug);
    if (routeIdx === -1) {
      throw new Error(`Route "${routeSlug}" not found in ${EXT_MAP_PATH}`);
    }

    const prevRoute = extMap.routes[routeIdx];
    extMap.routes[routeIdx] = {
      ...prevRoute,
      stopCount: placedPoints.length,
      approximate: false,
      points: placedPoints,
      path: finalPath,
      source: 'manual-kml-trace'
    };

    fs.writeFileSync(EXT_MAP_PATH, JSON.stringify(extMap), 'utf8');
    console.log(
      `\nPatched ONLY "${routeSlug}" (${placedPoints.length} stops on ${finalPath.length}-pt KML trace; other ${extMap.routes.length - 1} routes untouched).`
    );
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
