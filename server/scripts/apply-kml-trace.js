/**
 * Applies a hand-traced KML LineString directly to a single route in
 * client/src/data/karachi-bus-map-extended.json without running OSRM,
 * pruning, simplification, or distance filters on the traced path.
 *
 * Usage:
 *   node scripts/apply-kml-trace.js <route-slug> <kml-path>
 * Example:
 *   node scripts/apply-kml-trace.js x-23 scripts/data/traces/X-23.kml
 */

const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const STOP_COORDS_PATH = path.resolve(__dirname, 'data/stop-coordinates.json');
const EXT_MAP_PATH = path.resolve(__dirname, '../../client/src/data/karachi-bus-map-extended.json');
const MAX_SNAP_DIST_METERS = 300;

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

function projectOntoLine(target, line) {
  const cosLat = Math.cos((target[0] * Math.PI) / 180);
  let bestDistKm = Infinity;
  let bestCoord = line[0];
  let bestPos = 0;

  for (let i = 0; i < line.length - 1; i++) {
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
    const t =
      lenSq > 0 ? Math.max(0, Math.min(1, ((tx - ax) * dx + (ty - ay) * dy) / lenSq)) : 0;
    const pLat = ay + t * dy;
    const pLng = (ax + t * dx) / cosLat;
    const distKm = haversineKm(target, [pLat, pLng]);
    if (distKm < bestDistKm) {
      bestDistKm = distKm;
      bestCoord = [Number(pLat.toFixed(6)), Number(pLng.toFixed(6))];
      bestPos = i + t;
    }
  }

  return { coord: bestCoord, distMeters: bestDistKm * 1000, pos: bestPos };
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

async function main() {
  const [routeSlug, kmlArg] = process.argv.slice(2);
  if (!routeSlug || !kmlArg) {
    console.error('Usage: node scripts/apply-kml-trace.js <route-slug> <kml-path>');
    process.exit(1);
  }

  const kmlPath = path.resolve(process.cwd(), kmlArg);
  const kmlText = fs.readFileSync(kmlPath, 'utf8');
  const rawTrace = parseSingleLineKml(kmlText);
  const lengthKm = polylineLenKm(rawTrace);

  console.log(`KML verified: 1 LineString, ${rawTrace.length} vertices, ${lengthKm.toFixed(2)} km`);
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
          dbOrder: idx + 1,
          slug: sd ? sd.slug : null,
          name: sd ? sd.name : st.name,
          nameUr: sd ? sd.nameUr || null : null
        };
      });

    // Determine direction by comparing DB origin/destination coords to rawTrace start/end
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
        haversineKm(rawTrace[0], originCoord) +
        haversineKm(rawTrace[rawTrace.length - 1], destCoord);
      const reverseScore =
        haversineKm(rawTrace[0], destCoord) +
        haversineKm(rawTrace[rawTrace.length - 1], originCoord);
      if (reverseScore < forwardScore) {
        finalPath = [...rawTrace].reverse();
        reversed = true;
      }
    }

    console.log(
      `  Direction vs DB (${orderedStops[0]?.name} -> ${orderedStops[orderedStops.length - 1]?.name}): ${reversed ? 'REVERSED to match DB order' : 'ALREADY in DB order'}`
    );

    const snappedPoints = [];
    const overThreshold = [];
    const noCoords = [];

    for (const st of orderedStops) {
      const ce = st.slug ? scBySlug.get(st.slug) : null;
      if (!ce || typeof ce.lat !== 'number' || typeof ce.lng !== 'number') {
        noCoords.push({ dbOrder: st.dbOrder, name: st.name, slug: st.slug, status: ce?.status || 'none' });
        continue;
      }

      const proj = projectOntoLine([ce.lat, ce.lng], finalPath);
      const isInterpolated = ce.source === 'interpolated' || ce.confidence === 'estimated';

      if (proj.distMeters <= MAX_SNAP_DIST_METERS) {
        const pt = {
          name: st.name,
          nameUr: st.nameUr,
          slug: st.slug,
          coord: proj.coord
        };
        if (isInterpolated) pt.unverified = true;
        snappedPoints.push(pt);
        console.log(
          `  [MARKER <=300m] #${String(st.dbOrder).padStart(2, ' ')} ${st.name.padEnd(18)} (${st.slug}) dist=${proj.distMeters.toFixed(0)}m pos=${proj.pos.toFixed(2)} -> ${JSON.stringify(proj.coord)}`
        );
      } else {
        overThreshold.push({
          dbOrder: st.dbOrder,
          name: st.name,
          slug: st.slug,
          distMeters: Math.round(proj.distMeters),
          source: ce.source,
          confidence: ce.confidence,
          coord: [ce.lat, ce.lng]
        });
      }
    }

    console.log(`\nStops > ${MAX_SNAP_DIST_METERS}m away (NOT moved, reported only: ${overThreshold.length}):`);
    for (const o of overThreshold) {
      console.log(
        `  #${String(o.dbOrder).padStart(2, ' ')} ${o.name.padEnd(18)} (${o.slug.padEnd(16)}) dist=${String(o.distMeters).padStart(4)}m | ${o.source}/${o.confidence}`
      );
    }

    console.log(`\nStops without coordinates (NO marker: ${noCoords.length}):`);
    for (const n of noCoords) {
      console.log(`  #${String(n.dbOrder).padStart(2, ' ')} ${n.name} (${n.slug}) [${n.status}]`);
    }

    const idx = extMap.routes.findIndex((r) => r.slug === routeSlug);
    if (idx === -1) {
      throw new Error(`Route "${routeSlug}" not found in ${EXT_MAP_PATH}`);
    }

    const prev = extMap.routes[idx];
    extMap.routes[idx] = {
      ...prev,
      stopCount: snappedPoints.length,
      approximate: false,
      points: snappedPoints,
      path: finalPath,
      source: 'manual-kml-trace'
    };

    fs.writeFileSync(EXT_MAP_PATH, JSON.stringify(extMap), 'utf8');
    console.log(
      `\nPatched ONLY "${routeSlug}" in ${EXT_MAP_PATH} (other ${extMap.routes.length - 1} routes untouched).`
    );
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
