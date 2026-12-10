const { normalize } = require('../utils/normalize');

const BBOX = {
  minLon: 66.80,
  maxLon: 67.50,
  minLat: 24.70,
  maxLat: 25.35
};

const GENERIC_EXACT = new Set([
  'petrol pump',
  'habib bank',
  'station',
  'gate',
  'bus stop',
  'stop',
  'police station',
  'crossing',
  'chungi',
  'hotel',
  'masjid',
  'school'
]);

function isGenericStopName(name) {
  const raw = String(name || '').trim();
  const norm = normalize(raw);
  if (!norm) return true;
  if (GENERIC_EXACT.has(norm)) return true;
  if (/^\d+([½¼¾])?$/.test(norm)) return true;
  if (/^no\s*\d+$/.test(norm)) return true;
  if (/^\d+\s+number(\s+stop)?$/.test(norm)) return true;
  return false;
}

function inKarachiBbox(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= BBOX.minLat &&
    lat <= BBOX.maxLat &&
    lng >= BBOX.minLon &&
    lng <= BBOX.maxLon
  );
}

function haversineKm(a, b) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

function median(arr) {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function nameMatches(stopName, osmResult) {
  const normStop = normalize(stopName);
  const osmName = normalize(osmResult.name || '');
  const displayFirst = normalize(String(osmResult.display_name || '').split(',')[0] || '');
  if (!normStop) return false;
  if (osmName && (osmName === normStop || osmName.includes(normStop) || normStop.includes(osmName))) {
    return true;
  }
  if (displayFirst && (displayFirst === normStop || displayFirst.includes(normStop) || normStop.includes(displayFirst))) {
    return true;
  }
  const stopTokens = normStop.split(' ').filter((t) => t.length >= 2);
  if (stopTokens.length === 0) return false;
  const hay = normalize(osmResult.display_name || '');
  const matched = stopTokens.filter((t) => hay.includes(t));
  return matched.length === stopTokens.length;
}

function isTransitStopResult(r) {
  const cat = String(r.category || '').toLowerCase();
  const type = String(r.type || '').toLowerCase();
  if (cat === 'highway' && type === 'bus_stop') return true;
  if (cat === 'public_transport') return true;
  if (cat === 'railway' && ['station', 'halt', 'tram_stop', 'subway_entrance'].includes(type)) return true;
  if (cat === 'amenity' && type === 'bus_station') return true;
  return false;
}

function isNamedPlaceOrRoadResult(r) {
  const cat = String(r.category || '').toLowerCase();
  return ['place', 'highway', 'landuse', 'boundary', 'amenity', 'building'].includes(cat);
}

function makeOsmUrl(r, lat, lng) {
  if (r && r.osm_type && r.osm_id) {
    return `https://www.openstreetmap.org/${r.osm_type}/${r.osm_id}`;
  }
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;
}

function scoreCandidates(stopName, results) {
  if (!Array.isArray(results) || results.length === 0) {
    return { best: { lat: null, lng: null, confidence: 'low', osmUrl: '' }, validCandidates: [] };
  }

  const validCandidates = [];
  let best = null;

  for (const r of results) {
    const lat = Number(r.lat);
    const lng = Number(r.lon ?? r.lng);
    if (!inKarachiBbox(lat, lng)) continue;

    const matches = nameMatches(stopName, r);
    let conf = 'low';
    if (isTransitStopResult(r) && matches) {
      conf = 'high';
    } else if (isNamedPlaceOrRoadResult(r) && matches) {
      conf = 'medium';
    }

    const osmUrl = makeOsmUrl(r, lat, lng);
    const cand = { lat, lng, confidence: conf, osmUrl, rank: conf === 'high' ? 3 : conf === 'medium' ? 2 : 1 };
    validCandidates.push(cand);

    if (!best || cand.rank > best.rank) {
      best = cand;
    }
  }

  return {
    best: best || { lat: null, lng: null, confidence: 'low', osmUrl: '' },
    validCandidates
  };
}

/**
 * Culprit detection:
 * For each stop with coordinates, compute median distance to its route neighbours.
 * A stop is a culprit if its neighbours are consistently far (> 8 km or > 3x route median)
 * while those neighbours are close to their own other neighbours.
 * Returns array of culprit details and marks culprit records status='rejected', confidence='rejected'.
 */
function detectCulprits(recordsBySlug, routes) {
  const neighborEdges = new Map(); // slug -> [{ routeCode, neighborSlug, km, routeMedian }]

  for (const rec of recordsBySlug.values()) {
    neighborEdges.set(rec.slug, []);
  }

  for (const r of routes) {
    const rStops = (r.stops || []).map((st) => recordsBySlug.get(st.slug)).filter(Boolean);
    const segDists = [];
    for (let i = 0; i < rStops.length - 1; i++) {
      const a = rStops[i];
      const b = rStops[i + 1];
      if (a.lat !== null && a.lng !== null && b.lat !== null && b.lng !== null) {
        segDists.push(haversineKm(a, b));
      }
    }
    const routeMedian = median(segDists);

    for (let i = 0; i < rStops.length - 1; i++) {
      const a = rStops[i];
      const b = rStops[i + 1];
      if (a.lat === null || a.lng === null || b.lat === null || b.lng === null) continue;
      const km = haversineKm(a, b);
      neighborEdges.get(a.slug).push({ routeCode: r.code, neighborSlug: b.slug, km, routeMedian });
      neighborEdges.get(b.slug).push({ routeCode: r.code, neighborSlug: a.slug, km, routeMedian });
    }
  }

  const medianDistBySlug = new Map();
  for (const [slug, edges] of neighborEdges.entries()) {
    medianDistBySlug.set(slug, median(edges.map((e) => e.km)));
  }

  // Also check interior triplets (prev -> s -> next) for single-route culprits
  const interiorCulpritSlugs = new Set();
  for (const r of routes) {
    const rStops = (r.stops || []).map((st) => recordsBySlug.get(st.slug)).filter(Boolean);
    for (let i = 1; i < rStops.length - 1; i++) {
      const prev = rStops[i - 1];
      const cur = rStops[i];
      const nxt = rStops[i + 1];
      if (
        prev.lat === null ||
        cur.lat === null ||
        nxt.lat === null
      ) {
        continue;
      }
      const d1 = haversineKm(prev, cur);
      const d2 = haversineKm(cur, nxt);
      const dSkip = haversineKm(prev, nxt);
      if (d1 > 8 && d2 > 8 && dSkip < Math.min(d1, d2) * 0.6) {
        interiorCulpritSlugs.add(cur.slug);
      }
    }
  }

  const culprits = [];
  for (const rec of recordsBySlug.values()) {
    if (rec.lat === null || rec.lng === null) continue;
    if (rec.source === 'manual' || rec.confidence === 'manual') continue;

    const edges = neighborEdges.get(rec.slug) || [];
    if (edges.length === 0) continue;

    const medDist = medianDistBySlug.get(rec.slug) || 0;
    const avgRouteMed = median(edges.map((e) => e.routeMedian).filter((m) => m > 0));
    const threshold = Math.max(8, avgRouteMed > 0 ? 3 * avgRouteMed : 8);

    // Check neighbours' median distance to their OTHER neighbours
    const neighborOtherMeds = [];
    for (const e of edges) {
      const nEdges = (neighborEdges.get(e.neighborSlug) || []).filter((ne) => ne.neighborSlug !== rec.slug);
      if (nEdges.length > 0) {
        neighborOtherMeds.push(median(nEdges.map((ne) => ne.km)));
      }
    }
    const medNeighborOther = median(neighborOtherMeds);

    const isMultiEdgeCulprit =
      medDist > threshold &&
      (neighborOtherMeds.length === 0 || medNeighborOther < medDist * 0.5);

    if (isMultiEdgeCulprit || interiorCulpritSlugs.has(rec.slug)) {
      const chosenLat = rec.lat;
      const chosenLng = rec.lng;
      const routeList = Array.from(new Set(edges.map((e) => e.routeCode)));
      culprits.push({
        slug: rec.slug,
        name: rec.name,
        routes: routeList,
        chosenCoordinate: { lat: chosenLat, lng: chosenLng },
        medianNeighborKm: Number(medDist.toFixed(2)),
        maxNeighborKm: Number(Math.max(...edges.map((e) => e.km)).toFixed(2))
      });

      rec.culprit = true;
      rec.status = 'rejected';
      rec.confidence = 'rejected';
      rec.forWalking = false;
      rec.neighbourDistanceKm = Number(medDist.toFixed(2));
      rec.lat = null;
      rec.lng = null;
    } else {
      rec.neighbourDistanceKm = Number(medDist.toFixed(2));
    }
  }

  return culprits;
}

/**
 * Route-aware disambiguation:
 * Seeds = non-culprit high-confidence + manual overrides.
 * For every other non-generic stop, pick the cached candidate in Karachi bbox
 * minimizing sum of distances to anchored route neighbours within +-2 positions,
 * accepting if average distance <= max(3 km, 3x median spacing of that route).
 * Repeats for 3 passes.
 */
function disambiguateByRouteNeighbors(recordsBySlug, routes, candidatesBySlug, passes = 3) {
  const isAnchor = (rec) =>
    rec &&
    rec.lat !== null &&
    rec.lng !== null &&
    (rec.confidence === 'manual' ||
      rec.confidence === 'high' ||
      rec.confidence === 'route-consistent');

  // Precompute route median spacing from current anchors
  function computeRouteMedians() {
    const map = new Map();
    for (const r of routes) {
      const rStops = (r.stops || []).map((st) => recordsBySlug.get(st.slug)).filter(Boolean);
      const dists = [];
      for (let i = 0; i < rStops.length - 1; i++) {
        const a = rStops[i];
        const b = rStops[i + 1];
        if (isAnchor(a) && isAnchor(b)) {
          dists.push(haversineKm(a, b));
        }
      }
      map.set(r.code, median(dists));
    }
    return map;
  }

  // Index route positions per stop slug
  const stopPositions = new Map(); // slug -> [{ route, pos, rStops }]
  for (const r of routes) {
    const rStops = (r.stops || []).map((st) => recordsBySlug.get(st.slug)).filter(Boolean);
    rStops.forEach((st, pos) => {
      if (!stopPositions.has(st.slug)) stopPositions.set(st.slug, []);
      stopPositions.get(st.slug).push({ route: r, pos, rStops });
    });
  }

  for (let pass = 0; pass < passes; pass++) {
    const routeMedians = computeRouteMedians();
    const newlyAccepted = [];

    for (const rec of recordsBySlug.values()) {
      if (isAnchor(rec)) continue;
      if (rec.status === 'needsManual') continue;

      const cands = candidatesBySlug.get(rec.slug) || [];
      if (cands.length === 0) continue;

      const occs = stopPositions.get(rec.slug) || [];
      // Gather anchored neighbours within +-2 positions on each route
      const neighborRefs = [];
      for (const { route, pos, rStops } of occs) {
        const rMed = routeMedians.get(route.code) || 0;
        const maxAllowed = Math.max(3, rMed > 0 ? 3 * rMed : 3);
        for (let offset = -2; offset <= 2; offset++) {
          if (offset === 0) continue;
          const nIdx = pos + offset;
          if (nIdx < 0 || nIdx >= rStops.length) continue;
          const nRec = rStops[nIdx];
          if (isAnchor(nRec)) {
            neighborRefs.push({ nRec, maxAllowed });
          }
        }
      }

      if (neighborRefs.length === 0) continue;

      let bestCand = null;
      let bestSum = Infinity;
      let bestAvg = Infinity;

      for (const cand of cands) {
        if (!inKarachiBbox(cand.lat, cand.lng)) continue;
        let sum = 0;
        let allWithinRouteLimit = true;
        for (const { nRec, maxAllowed } of neighborRefs) {
          const d = haversineKm(cand, nRec);
          sum += d;
          // Allow slight slack for +-2 hops (2 * maxAllowed when offset is +-2, or average <= maxAllowed)
          if (d > maxAllowed * 2) {
            allWithinRouteLimit = false;
          }
        }
        const avg = sum / neighborRefs.length;
        const avgLimit = Math.max(...neighborRefs.map((nr) => nr.maxAllowed));
        if (allWithinRouteLimit && avg <= avgLimit && sum < bestSum) {
          bestSum = sum;
          bestAvg = avg;
          bestCand = cand;
        }
      }

      if (bestCand) {
        newlyAccepted.push({ rec, bestCand, bestAvg });
      }
    }

    if (newlyAccepted.length === 0) break;
    for (const { rec, bestCand, bestAvg } of newlyAccepted) {
      rec.lat = bestCand.lat;
      rec.lng = bestCand.lng;
      rec.source = 'osm';
      rec.confidence = 'route-consistent';
      rec.status = 'ok';
      rec.forWalking = true;
      rec.culprit = false;
      rec.osmUrl = bestCand.osmUrl;
      rec.neighbourDistanceKm = Number(bestAvg.toFixed(2));
    }
  }
}

/**
 * Interpolation for remaining unresolved stops:
 * When previous and next anchored stops exist on the same route (and agree across
 * all routes containing the stop within 1.5 km), place proportionally by position.
 * Marks source='interpolated', confidence='estimated', forWalking=false.
 */
function interpolateUnresolvedStops(recordsBySlug, routes) {
  const hasCoord = (rec) => rec && rec.lat !== null && rec.lng !== null && rec.status !== 'rejected';

  const estimatesBySlug = new Map();

  for (const r of routes) {
    const rStops = (r.stops || []).map((st) => recordsBySlug.get(st.slug)).filter(Boolean);
    for (let i = 0; i < rStops.length; i++) {
      const cur = rStops[i];
      if (hasCoord(cur)) continue;

      let prevIdx = -1;
      for (let p = i - 1; p >= 0; p--) {
        if (hasCoord(rStops[p])) {
          prevIdx = p;
          break;
        }
      }
      let nextIdx = -1;
      for (let n = i + 1; n < rStops.length; n++) {
        if (hasCoord(rStops[n])) {
          nextIdx = n;
          break;
        }
      }

      if (prevIdx === -1 || nextIdx === -1) continue;
      const prev = rStops[prevIdx];
      const nxt = rStops[nextIdx];
      const t = (i - prevIdx) / (nextIdx - prevIdx);
      const est = {
        lat: prev.lat + t * (nxt.lat - prev.lat),
        lng: prev.lng + t * (nxt.lng - prev.lng)
      };
      if (!inKarachiBbox(est.lat, est.lng)) continue;

      if (!estimatesBySlug.has(cur.slug)) estimatesBySlug.set(cur.slug, []);
      estimatesBySlug.get(cur.slug).push(est);
    }
  }

  for (const [slug, ests] of estimatesBySlug.entries()) {
    if (ests.length === 0) continue;
    let agrees = true;
    for (let i = 0; i < ests.length && agrees; i++) {
      for (let j = i + 1; j < ests.length; j++) {
        if (haversineKm(ests[i], ests[j]) > 1.5) {
          agrees = false;
          break;
        }
      }
    }
    if (!agrees) continue;

    const meanLat = ests.reduce((s, e) => s + e.lat, 0) / ests.length;
    const meanLng = ests.reduce((s, e) => s + e.lng, 0) / ests.length;
    const rec = recordsBySlug.get(slug);
    rec.lat = Number(meanLat.toFixed(6));
    rec.lng = Number(meanLng.toFixed(6));
    rec.source = 'interpolated';
    rec.confidence = 'estimated';
    rec.status = 'ok';
    rec.forWalking = false;
  }
}

/**
 * Merge newly fetched alias candidates into an existing candidate list,
 * deduplicating by rounded (lat, lng) and filtering to Karachi bbox.
 */
function mergeAliasCandidates(existingCandidates = [], newCandidates = []) {
  const merged = [];
  const seen = new Set();

  for (const c of [...existingCandidates, ...newCandidates]) {
    if (!c || !inKarachiBbox(Number(c.lat), Number(c.lng))) continue;
    const key = `${Number(c.lat).toFixed(5)},${Number(c.lng).toFixed(5)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push({
      lat: Number(c.lat),
      lng: Number(c.lng),
      confidence: c.confidence || 'low',
      osmUrl: c.osmUrl || '',
      rank: c.rank || 1
    });
  }
  return merged;
}

/**
 * Merge existing stop-coordinates.manual.json with UI corrections into export format:
 * { [slug]: { lat, lng } }
 */
function buildManualJsonExport(existingManual = {}, corrections = {}) {
  const out = {};
  for (const [slug, val] of Object.entries(existingManual || {})) {
    if (val && inKarachiBbox(Number(val.lat), Number(val.lng))) {
      out[slug] = { lat: Number(Number(val.lat).toFixed(6)), lng: Number(Number(val.lng).toFixed(6)) };
    }
  }
  for (const [slug, val] of Object.entries(corrections || {})) {
    if (val && inKarachiBbox(Number(val.lat), Number(val.lng))) {
      out[slug] = { lat: Number(Number(val.lat).toFixed(6)), lng: Number(Number(val.lng).toFixed(6)) };
    }
  }
  return out;
}

module.exports = {
  BBOX,
  isGenericStopName,
  inKarachiBbox,
  haversineKm,
  median,
  scoreCandidates,
  detectCulprits,
  disambiguateByRouteNeighbors,
  interpolateUnresolvedStops,
  mergeAliasCandidates,
  buildManualJsonExport
};
