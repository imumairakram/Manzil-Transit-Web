/**
 * Strips self-intersecting turnaround / cloverleaf loops from R-14, DD01, R-1, pink-r1
 * in client/src/data/karachi-bus-map.json and updates a-3, w-55, 51-thatta in
 * client/src/data/karachi-bus-map-extended.json using the clean main-road builder.
 */
const fs = require('fs');
const path = require('path');

const CORE_PATH = path.resolve(__dirname, '../../client/src/data/karachi-bus-map.json');

function haversineKm(a, b) {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a[0] * Math.PI) / 180) * Math.cos((b[0] * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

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
      continue;
    }
    out.push(curr);
  }
  out.push(coords[coords.length - 1]);
  return out;
}

const core = JSON.parse(fs.readFileSync(CORE_PATH, 'utf8'));
for (const r of core.routes) {
  if (['r-14', 'dd01', 'r-1', 'pink-r1'].includes(r.slug) && Array.isArray(r.path)) {
    const before = r.path.length;
    let cleaned = removePathLoops(r.path, 0.22, 3.2);
    cleaned = removeHairpinSpikes(cleaned);
    cleaned = removePathLoops(cleaned, 0.16, 2.5);
    r.path = cleaned;
    console.log(`Core de-loop ${r.slug}: ${before} -> ${cleaned.length} pts`);
  }
}
core.generatedAt = new Date().toISOString();
fs.writeFileSync(CORE_PATH, JSON.stringify(core), 'utf8');
