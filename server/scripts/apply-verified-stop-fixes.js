/**
 * Applies verified 1-to-1 BRT / OSM stop coordinate corrections across:
 *   - client/src/data/karachi-bus-map.json
 *   - client/src/data/karachi-bus-map-extended.json
 *   - client/src/data/nearest-stops.json
 *   - server/scripts/data/stop-coordinates.json
 *
 * Every coordinate is verified against either official Green/Orange Line BRT
 * station coordinates already in karachi-bus-map.json or exact OSM intersections
 * matching the bus route polyline within ~40m.
 */
const fs = require('fs');
const path = require('path');

const VERIFIED_COORDS = {
  '5-star-chorangi': [24.94609, 67.05032],       // Green Line Five Star Chowrangi station
  'five-star-chorangi': [24.94609, 67.05032],    // alias slug
  'board-office': [24.92797, 67.03424],          // Green/Orange Line Board Office station
  'power-house': [24.98349, 67.06574],           // Green Line Power House Chowrangi station
  'power-house-chorangi': [24.98349, 67.06574],  // Green Line Power House Chowrangi station
  'sakhi-hasan': [24.95916, 67.06194],           // Green Line Erum Shopping Mall / Sakhi Hasan
  '2-minute-chorangi': [24.9982, 67.06483],      // Green Line 2 Minute Chowrangi station
  'nishan-e-haider': [24.93402, 67.01249],       // Orange Line Nishan-e-Haider station
  'hyderi-station': [24.93758, 67.04277],        // Green Line Hyderi station (fixes nearest-stops drift)
  'kda-chorangi': [24.93141, 67.03751],          // OSM KDA roundabout (37m from R-3 polyline!)
  'veta-chorangi': [24.84151, 67.13394],         // OSM Vita Chowrangi (17m from nearest-stops!)
  'brooks-chorangi': [24.83452, 67.09958]        // OSM Brooks Chowrangi (30m from R-3 polyline!)
};

const CORE_PATH = path.resolve(__dirname, '../../client/src/data/karachi-bus-map.json');
const EXT_PATH = path.resolve(__dirname, '../../client/src/data/karachi-bus-map-extended.json');
const NS_PATH = path.resolve(__dirname, '../../client/src/data/nearest-stops.json');
const SC_PATH = path.resolve(__dirname, 'data/stop-coordinates.json');

// 1. karachi-bus-map.json
const core = JSON.parse(fs.readFileSync(CORE_PATH, 'utf8'));
let coreUpdated = 0;
for (const r of core.routes || []) {
  for (const p of r.points || []) {
    if (VERIFIED_COORDS[p.slug]) {
      p.coord = VERIFIED_COORDS[p.slug];
      coreUpdated++;
    }
  }
  // Ensure verified brooks-chorangi sits between kpt-interchange and nasir-jump on R-3
  if (r.slug === 'r-3' && !(r.points || []).some((p) => p.slug === 'brooks-chorangi')) {
    const kptIdx = r.points.findIndex((p) => p.slug === 'kpt-interchange');
    if (kptIdx !== -1) {
      r.points.splice(kptIdx + 1, 0, {
        name: 'Brooks Chorangi',
        nameUr: null,
        slug: 'brooks-chorangi',
        coord: VERIFIED_COORDS['brooks-chorangi']
      });
      r.stopCount = r.points.length;
      coreUpdated++;
    }
  }
}
core.generatedAt = new Date().toISOString();
fs.writeFileSync(CORE_PATH, JSON.stringify(core), 'utf8');

// 2. karachi-bus-map-extended.json
const ext = JSON.parse(fs.readFileSync(EXT_PATH, 'utf8'));
let extUpdated = 0;
for (const r of ext.routes || []) {
  for (const p of r.points || []) {
    if (VERIFIED_COORDS[p.slug]) {
      p.coord = VERIFIED_COORDS[p.slug];
      extUpdated++;
    }
  }
}
ext.generatedAt = new Date().toISOString();
fs.writeFileSync(EXT_PATH, JSON.stringify(ext), 'utf8');

// 3. nearest-stops.json
const ns = JSON.parse(fs.readFileSync(NS_PATH, 'utf8'));
let nsUpdated = 0;
for (const s of ns.stops || []) {
  if (VERIFIED_COORDS[s.slug]) {
    s.coord = VERIFIED_COORDS[s.slug];
    nsUpdated++;
  }
}
fs.writeFileSync(NS_PATH, JSON.stringify(ns), 'utf8');

// 4. server/scripts/data/stop-coordinates.json
const sc = JSON.parse(fs.readFileSync(SC_PATH, 'utf8'));
let scUpdated = 0;
for (const s of sc.stops || []) {
  if (VERIFIED_COORDS[s.slug]) {
    s.lat = VERIFIED_COORDS[s.slug][0];
    s.lng = VERIFIED_COORDS[s.slug][1];
    s.source = 'manual';
    s.confidence = 'high';
    s.status = 'ok';
    scUpdated++;
  }
}
fs.writeFileSync(SC_PATH, JSON.stringify(sc, null, 2), 'utf8');

console.log({ coreUpdated, extUpdated, nsUpdated, scUpdated });
