const { normalize } = require('../utils/normalize');

const GENERIC_TRANSFER_NAMES = new Set([
  'petrol pump',
  'habib bank',
  'no 4',
  '89',
  'station',
  'gate',
  'bus stop'
]);

const TRUSTED_COORD_CONFIDENCES = new Set([
  'high',
  'medium',
  'route-consistent',
  'manual'
]);

// Geography-aware transfer ranking constants
const MAX_WALK_TRANSFER_KM = 0.3; // 300 m walking transfer max
const TRANSFER_PENALTY_KM = 8.0; // 8 km equivalent penalty per transfer
const WALK_BASE_PENALTY_KM = 0.5; // base penalty for any walking transfer
const WALK_DISTANCE_MULTIPLIER = 3.0; // walk distance weight (300 m -> +0.9 km)
const UNVERIFIED_REASONABLE_RATIO = 2.5; // unverified transfer never beats verified within 2.5x dist
const THREE_BUS_MIN_SAVINGS_KM = 8.0; // use 3 buses only if >= 8 km shorter than best 2-bus
const EARLIEST_TRANSFER_WEIGHT = 0.03; // monotonic tiebreaker favoring earlier sensible transfer
const OFF_ROAD_PROJECT_MAX_KM = 0.65;
const FALLBACK_KM_PER_STOP = 0.65;
const ROAD_CIRCUITY_FACTOR = 1.25;
const DEFAULT_LIMIT = 3;

const LNG_SCALE = Math.cos((24.86 * Math.PI) / 180);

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

function distDegScaled(a, b) {
  return Math.hypot(a[0] - b[0], (a[1] - b[1]) * LNG_SCALE);
}

function projectOntoPath(target, pts) {
  let best = {
    segIdx: 0,
    t: 0,
    pos: 0,
    coord: pts[0],
    distDeg: distDegScaled(target, pts[0])
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dLat = b[0] - a[0];
    const dLng = (b[1] - a[1]) * LNG_SCALE;
    const lenSq = dLat * dLat + dLng * dLng;
    const t =
      lenSq === 0
        ? 0
        : Math.max(
            0,
            Math.min(
              1,
              ((target[0] - a[0]) * dLat + (target[1] - a[1]) * LNG_SCALE * dLng) / lenSq
            )
          );
    const coord = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
    const d = distDegScaled(target, coord);
    if (d < best.distDeg) {
      best = { segIdx: i, t, pos: i + t, coord, distDeg: d };
    }
  }
  return best;
}

function buildCumulativeDist(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + haversineKm(pts[i - 1], pts[i]));
  }
  return cum;
}

function distAtPos(pts, cum, pos) {
  const maxPos = pts.length - 1;
  const clamped = Math.max(0, Math.min(maxPos, pos));
  const i = Math.min(Math.floor(clamped), maxPos - 1);
  return cum[i] + (clamped - i) * (cum[i + 1] - cum[i]);
}

function isValidCoordPair(coord) {
  return (
    Array.isArray(coord) &&
    coord.length === 2 &&
    Number.isFinite(coord[0]) &&
    Number.isFinite(coord[1]) &&
    Math.abs(coord[0]) <= 90 &&
    Math.abs(coord[1]) <= 180
  );
}

function extractTrustedStopCoord(stop, stopCoordsBySlug) {
  // 1. Explicit coordinate passed on stop object (unit tests or enriched docs)
  if (stop.trusted !== false && isValidCoordPair(stop.coord)) {
    return [Number(stop.coord[0]), Number(stop.coord[1])];
  }

  // 2. GeoJSON location on Stop document (coordinates are [lng, lat])
  if (
    stop.location &&
    Array.isArray(stop.location.coordinates) &&
    stop.location.coordinates.length === 2
  ) {
    const conf = stop.locationConfidence;
    if (!conf || TRUSTED_COORD_CONFIDENCES.has(conf)) {
      const pair = [Number(stop.location.coordinates[1]), Number(stop.location.coordinates[0])];
      if (isValidCoordPair(pair)) return pair;
    }
  }

  // 3. External trusted stop coordinates lookup (stop-coordinates.json)
  if (stopCoordsBySlug && stop.slug) {
    const entry =
      stopCoordsBySlug instanceof Map
        ? stopCoordsBySlug.get(stop.slug)
        : stopCoordsBySlug[stop.slug];
    if (entry) {
      if (isValidCoordPair(entry)) {
        return [Number(entry[0]), Number(entry[1])];
      }
      if (entry.trusted !== false && isValidCoordPair(entry.coord)) {
        return [Number(entry.coord[0]), Number(entry.coord[1])];
      }
      if (
        entry.status === 'ok' &&
        TRUSTED_COORD_CONFIDENCES.has(entry.confidence) &&
        Number.isFinite(entry.lat) &&
        Number.isFinite(entry.lng)
      ) {
        return [Number(entry.lat), Number(entry.lng)];
      }
    }
  }

  return null;
}

function findMatchingMapRoute(route, mapRoutes) {
  if (!Array.isArray(mapRoutes) || mapRoutes.length === 0) return null;
  const slugLower = String(route.slug || '').toLowerCase();
  const codeLower = String(route.code || '').toLowerCase();
  const bySlug = mapRoutes.find(
    (m) => m.category === route.category && String(m.slug || '').toLowerCase() === slugLower
  );
  if (bySlug) return bySlug;
  return (
    mapRoutes.find(
      (m) => m.category === route.category && String(m.code || '').toLowerCase() === codeLower
    ) || null
  );
}

function buildRouteGeoProfile(route, stopsById, mapRoute) {
  const pts =
    mapRoute && Array.isArray(mapRoute.path) && mapRoute.path.length >= 2
      ? mapRoute.path
      : null;
  const cum = pts ? buildCumulativeDist(pts) : null;
  const totalPolyKm = cum ? cum[cum.length - 1] : null;
  const mapPoints = Array.isArray(mapRoute?.points) ? mapRoute.points : [];

  const n = route.stopIds.length;
  const stopMeta = new Array(n);

  for (let i = 0; i < n; i++) {
    const s = stopsById.get(route.stopIds[i]);
    const slug = s?.slug || '';
    const trustedCoord = s?.coord || null;
    // Allow non-unverified map point strictly for distance estimation (never marks stop trusted)
    const mapPt = !trustedCoord
      ? mapPoints.find((p) => p.slug === slug && !p.unverified && isValidCoordPair(p.coord))
      : null;
    const estCoord = trustedCoord || (mapPt ? mapPt.coord : null);

    let onPathKm = null;
    if (estCoord && pts && cum) {
      const proj = projectOntoPath(estCoord, pts);
      if (haversineKm(estCoord, proj.coord) <= OFF_ROAD_PROJECT_MAX_KM) {
        onPathKm = distAtPos(pts, cum, proj.pos);
      }
    }

    stopMeta[i] = {
      slug,
      coord: estCoord,
      trusted: Boolean(trustedCoord),
      onPathKm
    };
  }

  // Orient polyline km along DB stop direction via concordance of anchored stops
  const anchors = [];
  for (let i = 0; i < n; i++) {
    if (stopMeta[i].onPathKm !== null) {
      anchors.push({ idx: i, km: stopMeta[i].onPathKm });
    }
  }
  let inc = 0;
  let dec = 0;
  for (let a = 0; a < anchors.length; a++) {
    for (let b = a + 1; b < anchors.length; b++) {
      if (anchors[b].km > anchors[a].km) inc++;
      else if (anchors[b].km < anchors[a].km) dec++;
    }
  }
  const reversed = dec > inc;
  const orientedPolyKm = stopMeta.map((m) =>
    m.onPathKm === null ? null : reversed ? totalPolyKm - m.onPathKm : m.onPathKm
  );

  // Build fallback cumulative along-route km for unanchored stops
  const estKm = [...orientedPolyKm];
  const validIdxs = [];
  for (let i = 0; i < n; i++) {
    if (estKm[i] !== null) validIdxs.push(i);
  }

  if (validIdxs.length === 0) {
    // No polyline anchors: compute cumulative stop-to-stop distance from stop coords
    estKm[0] = 0;
    let lastCoordIdx = stopMeta[0].coord ? 0 : -1;
    for (let i = 1; i < n; i++) {
      if (stopMeta[i].coord && lastCoordIdx !== -1) {
        const span = i - lastCoordIdx;
        const stepDist = Math.max(
          haversineKm(stopMeta[lastCoordIdx].coord, stopMeta[i].coord) * ROAD_CIRCUITY_FACTOR,
          span * 0.2
        );
        const perStop = stepDist / span;
        for (let k = lastCoordIdx + 1; k <= i; k++) {
          estKm[k] = estKm[k - 1] + perStop;
        }
        lastCoordIdx = i;
      } else if (stopMeta[i].coord) {
        estKm[i] = i * FALLBACK_KM_PER_STOP;
        for (let k = 1; k < i; k++) estKm[k] = k * FALLBACK_KM_PER_STOP;
        lastCoordIdx = i;
      } else {
        estKm[i] = estKm[i - 1] + FALLBACK_KM_PER_STOP;
      }
    }
  } else {
    const first = validIdxs[0];
    if (first > 0) {
      const leadSpan = Math.max(estKm[first], first * FALLBACK_KM_PER_STOP);
      const startKm = estKm[first] - leadSpan;
      for (let i = 0; i < first; i++) {
        estKm[i] = startKm + (i / first) * leadSpan;
      }
    }
    for (let k = 0; k < validIdxs.length - 1; k++) {
      const a = validIdxs[k];
      const b = validIdxs[k + 1];
      for (let i = a + 1; i < b; i++) {
        estKm[i] = estKm[a] + ((i - a) / (b - a)) * (estKm[b] - estKm[a]);
      }
    }
    const last = validIdxs[validIdxs.length - 1];
    const rem = n - 1 - last;
    if (rem > 0) {
      const tailSpan = Math.max(rem * FALLBACK_KM_PER_STOP, totalPolyKm - estKm[last]);
      for (let i = last + 1; i < n; i++) {
        estKm[i] = estKm[last] + ((i - last) / rem) * tailSpan;
      }
    }
  }

  return {
    hasPolyline: Boolean(pts),
    stopMeta,
    orientedPolyKm,
    estKm
  };
}

/**
 * Estimate road distance (km) along a single bus leg from boardPos to alightPos.
 * Captures road curves, route-level backtracking, and off-polyline endpoints without
 * ever collapsing below straight-line Haversine distance.
 */
function estimateLegDistanceKm(route, boardPos, alightPos) {
  const geo = route._geo;
  if (!geo) return null;

  const stopsBetween = Math.abs(alightPos - boardPos);
  const mA = geo.stopMeta[boardPos];
  const mB = geo.stopMeta[alightPos];
  const polyA = geo.orientedPolyKm[boardPos];
  const polyB = geo.orientedPolyKm[alightPos];

  let dist;
  if (polyA !== null && polyB !== null) {
    dist = Math.abs(polyB - polyA);
  } else if (geo.hasPolyline && mA?.coord && mB?.coord) {
    // At least one coordinated endpoint lies off a partial map polyline (e.g. 11-C Kala Pul)
    const step = alightPos > boardPos ? 1 : -1;
    let firstOn = -1;
    let lastOn = -1;
    for (let i = boardPos; i !== alightPos + step; i += step) {
      if (geo.orientedPolyKm[i] !== null) {
        if (firstOn === -1) firstOn = i;
        lastOn = i;
      }
    }
    if (firstOn !== -1 && lastOn !== -1 && (firstOn !== boardPos || lastOn !== alightPos)) {
      const dStart =
        firstOn === boardPos
          ? 0
          : haversineKm(mA.coord, geo.stopMeta[firstOn].coord) * ROAD_CIRCUITY_FACTOR;
      const dMid = Math.abs(geo.orientedPolyKm[lastOn] - geo.orientedPolyKm[firstOn]);
      const dEnd =
        lastOn === alightPos
          ? 0
          : haversineKm(geo.stopMeta[lastOn].coord, mB.coord) * ROAD_CIRCUITY_FACTOR;
      dist = dStart + dMid + dEnd;
    } else {
      dist = haversineKm(mA.coord, mB.coord) * ROAD_CIRCUITY_FACTOR;
    }
  } else if (!geo.hasPolyline) {
    // Pure stop-coordinate polyline (sum step-by-step along DB stop order so backtracking counts!)
    const step = alightPos > boardPos ? 1 : -1;
    let total = 0;
    let prevCoord = mA?.coord || null;
    let uncoordSteps = 0;
    for (let i = boardPos + step; i !== alightPos + step; i += step) {
      const c = geo.stopMeta[i]?.coord || null;
      if (c && prevCoord) {
        const seg = haversineKm(prevCoord, c) * ROAD_CIRCUITY_FACTOR;
        total += Math.max(seg, (uncoordSteps + 1) * 0.2);
        prevCoord = c;
        uncoordSteps = 0;
      } else if (c) {
        total += (uncoordSteps + 1) * FALLBACK_KM_PER_STOP;
        prevCoord = c;
        uncoordSteps = 0;
      } else {
        uncoordSteps++;
      }
    }
    if (uncoordSteps > 0) {
      total += uncoordSteps * FALLBACK_KM_PER_STOP;
    }
    dist = total;
  } else {
    // One or both endpoints lack coordinates on a mapped route
    dist = Math.max(
      Math.abs(geo.estKm[alightPos] - geo.estKm[boardPos]),
      stopsBetween * FALLBACK_KM_PER_STOP
    );
  }

  // Physical lower bound whenever both endpoints have coordinates
  if (mA?.coord && mB?.coord) {
    const straightKm = haversineKm(mA.coord, mB.coord);
    const floorKm = geo.hasPolyline ? straightKm : straightKm * ROAD_CIRCUITY_FACTOR;
    if (dist < floorKm) dist = floorKm;
  }

  return Math.max(dist, 0.2);
}

function isGenericTransferStop(stop, computedRouteCount = 0) {
  const norm = stop.normalized || normalize(stop.name);
  if (!norm) return false;
  const rc = typeof stop.routeCount === 'number' ? stop.routeCount : computedRouteCount;
  if (rc < 3) return false;
  return GENERIC_TRANSFER_NAMES.has(norm) || /^\d+$/.test(norm);
}

/**
 * Build an in-memory route-based transit graph from Route and Stop documents.
 * Pure function (no DB access). Optionally accepts trusted stop coordinates
 * and route polylines for geography-aware transfer evaluation and ranking.
 */
function buildGraph(routes = [], stops = [], geoOptions = {}) {
  const { stopCoordsBySlug = null, mapRoutes = null } = geoOptions || {};
  const stopsById = new Map();
  const stopToRoutes = new Map();
  const stopRouteSet = new Map();
  const relatedMap = new Map();
  const walkMap = new Map();

  let trustedCoordCount = 0;

  for (const s of stops) {
    if (s.isActive === false) continue;
    const id = String(s._id ?? s.id ?? s.slug);
    const coord = extractTrustedStopCoord(s, stopCoordsBySlug);
    if (coord) trustedCoordCount++;

    stopsById.set(id, {
      id,
      slug: s.slug,
      name: s.name,
      normalized: s.normalized || normalize(s.name),
      routeCount: typeof s.routeCount === 'number' ? s.routeCount : undefined,
      relatedStopIds: (s.relatedStopIds || []).map((rid) => String(rid)),
      coord,
      hasTrustedCoord: Boolean(coord),
      verifyLocation: false
    });
    stopToRoutes.set(id, []);
    stopRouteSet.set(id, new Set());
    relatedMap.set(id, new Set());
    walkMap.set(id, []);
  }

  const hasGeo = trustedCoordCount > 0;

  if (hasGeo) {
    // Geography-aware mode: walking transfers ONLY between stops with trusted coordinates <= 300 m.
    // Never use unverified or > 300 m name-only relatedStopIds.
    const trustedStops = [];
    for (const stop of stopsById.values()) {
      if (stop.hasTrustedCoord) trustedStops.push(stop);
    }
    for (let i = 0; i < trustedStops.length; i++) {
      const a = trustedStops[i];
      for (let j = i + 1; j < trustedStops.length; j++) {
        const b = trustedStops[j];
        const distKm = haversineKm(a.coord, b.coord);
        if (distKm <= MAX_WALK_TRANSFER_KM) {
          const distM = Math.round(distKm * 1000);
          walkMap.get(a.id).push({ toId: b.id, distKm, distM });
          walkMap.get(b.id).push({ toId: a.id, distKm, distM });
          relatedMap.get(a.id).add(b.id);
          relatedMap.get(b.id).add(a.id);
        }
      }
    }
  } else {
    // Coordinate-less fallback (pure legacy unit tests)
    for (const [id, stop] of stopsById.entries()) {
      for (const relId of stop.relatedStopIds) {
        if (relId === id || !stopsById.has(relId)) continue;
        if (!relatedMap.get(id).has(relId)) {
          relatedMap.get(id).add(relId);
          walkMap.get(id).push({ toId: relId, distKm: null, distM: null });
        }
        if (!relatedMap.get(relId).has(id)) {
          relatedMap.get(relId).add(id);
          walkMap.get(relId).push({ toId: id, distKm: null, distM: null });
        }
      }
    }
  }

  const graphRoutes = [];

  for (const r of routes) {
    if (r.isActive === false) continue;
    const rawStopIds =
      Array.isArray(r.stopIds) && r.stopIds.length > 0
        ? r.stopIds.map((id) => String(id))
        : (r.stops || []).map((st) => String(st.stopId));

    if (rawStopIds.length < 2) continue;

    const routeIdx = graphRoutes.length;
    const stopPosMap = new Map();

    for (let pos = 0; pos < rawStopIds.length; pos++) {
      const sId = rawStopIds[pos];
      if (!stopsById.has(sId)) continue;

      if (!stopPosMap.has(sId)) {
        stopPosMap.set(sId, []);
      }
      stopPosMap.get(sId).push(pos);
      stopToRoutes.get(sId).push({ routeIdx, pos });
      stopRouteSet.get(sId).add(routeIdx);
    }

    const graphRoute = {
      id: String(r._id ?? r.id ?? r.slug),
      slug: r.slug,
      code: r.code,
      category: r.category,
      categoryName: r.categoryName || r.category,
      categoryShort: r.categoryShort || null,
      womenOnly: Boolean(r.womenOnly),
      isBidirectional: r.isBidirectional !== false,
      fare: {
        min: Number(r.fare?.min ?? 0),
        max: Number(r.fare?.max ?? r.fare?.min ?? 0),
        currency: r.fare?.currency || 'PKR',
        isEstimate: r.fare?.isEstimate !== false
      },
      stopIds: rawStopIds,
      stopPosMap,
      _geo: null
    };

    if (hasGeo) {
      const mr = findMatchingMapRoute(graphRoute, mapRoutes);
      graphRoute._geo = buildRouteGeoProfile(graphRoute, stopsById, mr);
    }

    graphRoutes.push(graphRoute);
  }

  // Compute verifyLocation flag for each stop
  for (const [id, stop] of stopsById.entries()) {
    const computedCount = stopRouteSet.get(id)?.size ?? 0;
    if (stop.routeCount === undefined) {
      stop.routeCount = computedCount;
    }
    stop.verifyLocation = isGenericTransferStop(stop, computedCount);
  }

  return {
    hasGeo,
    stopsById,
    stopToRoutes,
    relatedMap,
    walkMap,
    routes: graphRoutes
  };
}

function makeBusLeg(graph, route, boardStopId, alightStopId, stopsBetween, direction, distanceKm) {
  const boardStop = graph.stopsById.get(boardStopId);
  const alightStop = graph.stopsById.get(alightStopId);
  const leg = {
    type: 'bus',
    route: {
      slug: route.slug,
      code: route.code,
      category: route.category,
      categoryName: route.categoryName,
      womenOnly: route.womenOnly
    },
    boardAt: { slug: boardStop.slug, name: boardStop.name },
    alightAt: { slug: alightStop.slug, name: alightStop.name },
    stopsBetween,
    direction
  };
  if (route.womenOnly) {
    leg.womenOnly = true;
  }
  if (graph.hasGeo && typeof distanceKm === 'number' && Number.isFinite(distanceKm)) {
    leg.estimatedDistanceKm = Number(distanceKm.toFixed(2));
  }
  return leg;
}

function makeWalkLeg(graph, fromStopId, toStopId, distM) {
  const fromStop = graph.stopsById.get(fromStopId);
  const toStop = graph.stopsById.get(toStopId);
  const leg = {
    type: 'walk',
    from: { slug: fromStop.slug, name: fromStop.name },
    to: { slug: toStop.slug, name: toStop.name }
  };
  if (typeof distM === 'number' && Number.isFinite(distM)) {
    leg.walkDistance = `${distM} m`;
    leg.walkMinutes = Math.max(1, Math.round(distM / 75));
  }
  return leg;
}

function buildJourneyObject(graph, busSpecs, walkSpecs, fromId, toId) {
  // busSpecs: array of { route, boardId, alightId, boardPos, alightPos, stopsBetween, direction, distanceKm }
  // walkSpecs: array (aligned by transfer index, null if same-stop, or { fromId, toId, distKm, distM })
  const legs = [];
  const transferPoints = [];
  let totalStops = 0;
  let fareMin = 0;
  let fareMax = 0;
  let walks = 0;
  let totalWalkKm = 0;
  let rawBusKm = 0;
  let hasUnverifiedTransfer = false;

  for (let i = 0; i < busSpecs.length; i++) {
    const b = busSpecs[i];
    const legKm =
      typeof b.distanceKm === 'number'
        ? b.distanceKm
        : graph.hasGeo && typeof b.boardPos === 'number' && typeof b.alightPos === 'number'
          ? estimateLegDistanceKm(b.route, b.boardPos, b.alightPos)
          : null;

    if (typeof legKm === 'number') rawBusKm += legKm;
    legs.push(
      makeBusLeg(graph, b.route, b.boardId, b.alightId, b.stopsBetween, b.direction, legKm)
    );
    totalStops += b.stopsBetween;
    fareMin += b.route.fare.min;
    fareMax += b.route.fare.max;

    if (i < busSpecs.length - 1) {
      const w = walkSpecs[i];
      const alightStop = graph.stopsById.get(b.alightId);
      if (w) {
        walks += 1;
        if (typeof w.distKm === 'number') totalWalkKm += w.distKm;
        legs.push(makeWalkLeg(graph, w.fromId, w.toId, w.distM));
        const toStop = graph.stopsById.get(w.toId);
        const locUnverified =
          graph.hasGeo && (!alightStop.hasTrustedCoord || !toStop.hasTrustedCoord);
        if (locUnverified) hasUnverifiedTransfer = true;
        const tp = {
          stop: { slug: alightStop.slug, name: alightStop.name },
          verifyLocation: Boolean(alightStop.verifyLocation || toStop.verifyLocation)
        };
        if (locUnverified) tp.locationUnverified = true;
        transferPoints.push(tp);
      } else {
        const locUnverified = graph.hasGeo && !alightStop.hasTrustedCoord;
        if (locUnverified) hasUnverifiedTransfer = true;
        const tp = {
          stop: { slug: alightStop.slug, name: alightStop.name },
          verifyLocation: Boolean(alightStop.verifyLocation)
        };
        if (locUnverified) tp.locationUnverified = true;
        transferPoints.push(tp);
      }
    }
  }

  let estimatedDistanceKm = null;
  let score = null;
  let rankScore = null;
  let leg1Km = 0;

  if (graph.hasGeo) {
    let totalKm = rawBusKm + totalWalkKm;
    // Journey-level triangle-inequality floor prevents uncoordinated intermediate stops
    // from collapsing total journey distance below straight-line origin -> destination.
    const fromStop = graph.stopsById.get(fromId);
    const toStop = graph.stopsById.get(toId);
    if (fromStop?.coord && toStop?.coord) {
      const straightKm = haversineKm(fromStop.coord, toStop.coord);
      if (totalKm < straightKm) totalKm = straightKm;
    }

    estimatedDistanceKm = Number(totalKm.toFixed(2));
    const transfers = busSpecs.length - 1;
    const walkPenalty =
      walks > 0 ? walks * WALK_BASE_PENALTY_KM + totalWalkKm * WALK_DISTANCE_MULTIPLIER : 0;
    score = totalKm + transfers * TRANSFER_PENALTY_KM + walkPenalty;

    const firstBusLeg = legs[0];
    leg1Km =
      firstBusLeg && typeof firstBusLeg.estimatedDistanceKm === 'number'
        ? firstBusLeg.estimatedDistanceKm
        : 0;
    // Monotonic earliest-transfer tiebreaker: prefers earlier sensible transfer on Leg 1
    rankScore = score + leg1Km * EARLIEST_TRANSFER_WEIGHT;
  }

  const journey = {
    buses: busSpecs.length,
    transfers: busSpecs.length - 1,
    totalStops,
    fare: {
      min: fareMin,
      max: fareMax,
      currency: 'PKR',
      isEstimate: true
    },
    legs,
    transferPoints,
    _walks: walks,
    _hasWomenOnly: busSpecs.some((b) => b.route.womenOnly),
    _routeSeqKey: busSpecs.map((b) => b.route.id).join('>'),
    _estimatedDistanceKm: estimatedDistanceKm,
    _score: score,
    _rankScore: rankScore,
    _leg1Km: leg1Km,
    _leg1Stops: busSpecs[0]?.stopsBetween ?? 0,
    _hasUnverifiedTransfer: hasUnverifiedTransfer
  };

  if (graph.hasGeo && estimatedDistanceKm !== null) {
    journey.estimatedDistanceKm = Number(estimatedDistanceKm.toFixed(1));
  }

  return journey;
}

function compareJourneysLegacy(a, b, preferNonPink = true) {
  if (preferNonPink && a._hasWomenOnly !== b._hasWomenOnly) {
    return a._hasWomenOnly ? 1 : -1;
  }
  if (a.buses !== b.buses) return a.buses - b.buses;
  if (a._walks !== b._walks) return a._walks - b._walks;
  if (a.totalStops !== b.totalStops) return a.totalStops - b.totalStops;
  return a.fare.min - b.fare.min;
}

function compareGeoWithinTrustTier(a, b) {
  if (Math.abs(a._rankScore - b._rankScore) > 1e-6) {
    return a._rankScore - b._rankScore;
  }
  if (a.buses !== b.buses) return a.buses - b.buses;
  if (a._walks !== b._walks) return a._walks - b._walks;
  if (a._leg1Stops !== b._leg1Stops) return a._leg1Stops - b._leg1Stops;
  if (a.totalStops !== b.totalStops) return a.totalStops - b.totalStops;
  return a.fare.min - b.fare.min;
}

/**
 * Merge verified and unverified candidate lists (each pre-sorted by compareGeoWithinTrustTier)
 * while guaranteeing: a journey with an unverified transfer NEVER ranks above any fully verified
 * journey whose distance is within 2.5x of the unverified journey's distance.
 */
function mergeVerifiedAndUnverified(verifiedSorted, unverifiedSorted) {
  if (unverifiedSorted.length === 0) return verifiedSorted;
  if (verifiedSorted.length === 0) return unverifiedSorted;

  // Suffix minimum distance of remaining verified candidates (O(n) precompute)
  const suffixMinVerifiedDist = new Array(verifiedSorted.length);
  let runningMin = Infinity;
  for (let i = verifiedSorted.length - 1; i >= 0; i--) {
    const d = verifiedSorted[i]._estimatedDistanceKm ?? Infinity;
    if (d < runningMin) runningMin = d;
    suffixMinVerifiedDist[i] = runningMin;
  }

  const merged = [];
  let vi = 0;
  let ui = 0;

  while (vi < verifiedSorted.length && ui < unverifiedSorted.length) {
    const v = verifiedSorted[vi];
    const u = unverifiedSorted[ui];
    const minRemVerified = suffixMinVerifiedDist[vi];
    const unverifiedBeatsAllRemainingVerified =
      u._rankScore < v._rankScore &&
      minRemVerified > UNVERIFIED_REASONABLE_RATIO * u._estimatedDistanceKm;

    if (unverifiedBeatsAllRemainingVerified) {
      merged.push(u);
      ui++;
    } else {
      merged.push(v);
      vi++;
    }
  }

  while (vi < verifiedSorted.length) merged.push(verifiedSorted[vi++]);
  while (ui < unverifiedSorted.length) merged.push(unverifiedSorted[ui++]);

  return merged;
}

/**
 * For each route sequence (e.g. EV-1 > 51), choose the best transfer stop(s)
 * among ALL evaluated shared stops and <= 300 m trusted walking pairs.
 */
function deduplicateByRouteSeqGeo(candidates) {
  const bySeq = new Map();
  for (const c of candidates) {
    let bucket = bySeq.get(c._routeSeqKey);
    if (!bucket) {
      bucket = { verified: [], unverified: [] };
      bySeq.set(c._routeSeqKey, bucket);
    }
    if (c._hasUnverifiedTransfer) {
      bucket.unverified.push(c);
    } else {
      bucket.verified.push(c);
    }
  }

  const winners = [];
  for (const bucket of bySeq.values()) {
    bucket.verified.sort(compareGeoWithinTrustTier);
    bucket.unverified.sort(compareGeoWithinTrustTier);
    const bestV = bucket.verified[0] || null;
    const bestU = bucket.unverified[0] || null;

    if (bestV && bestU) {
      if (
        bestU._rankScore < bestV._rankScore &&
        bestV._estimatedDistanceKm > UNVERIFIED_REASONABLE_RATIO * bestU._estimatedDistanceKm
      ) {
        winners.push(bestU);
      } else {
        winners.push(bestV);
      }
    } else if (bestV) {
      winners.push(bestV);
    } else if (bestU) {
      winners.push(bestU);
    }
  }

  return winners;
}

function rankGeoPool(candidates) {
  const verified = candidates
    .filter((c) => !c._hasUnverifiedTransfer)
    .sort(compareGeoWithinTrustTier);
  const unverified = candidates
    .filter((c) => c._hasUnverifiedTransfer)
    .sort(compareGeoWithinTrustTier);
  return mergeVerifiedAndUnverified(verified, unverified);
}

function stripInternal(journey) {
  const {
    _walks,
    _hasWomenOnly,
    _routeSeqKey,
    _estimatedDistanceKm,
    _score,
    _rankScore,
    _leg1Km,
    _leg1Stops,
    _hasUnverifiedTransfer,
    ...pub
  } = journey;
  return pub;
}

function* reachablePositions(route, boardPos) {
  const len = route.stopIds.length;
  for (let p = boardPos + 1; p < len; p++) {
    yield { pos: p, direction: 'forward', stopsBetween: p - boardPos };
  }
  if (route.isBidirectional) {
    for (let p = boardPos - 1; p >= 0; p--) {
      yield { pos: p, direction: 'reverse', stopsBetween: boardPos - p };
    }
  }
}

/**
 * Find multi-bus journeys from fromStopId to toStopId using geography-aware
 * transfer evaluation across all route pairs (shared stops + <= 300 m trusted walks).
 */
function findJourneys(graph, fromStopId, toStopId, options = {}) {
  const { maxTransfers = 2, womenOnly = false, limit = DEFAULT_LIMIT } = options;
  const fromId = String(fromStopId);
  const toId = String(toStopId);

  if (
    !graph.stopsById.has(fromId) ||
    !graph.stopsById.has(toId) ||
    fromId === toId ||
    limit <= 0
  ) {
    return [];
  }

  const maxBuses = Math.max(0, maxTransfers) + 1;
  const preferNonPink = !womenOnly;

  // Level 1: Direct (1 bus, 0 transfers)
  const level1 = [];
  const fromRoutes = graph.stopToRoutes.get(fromId) || [];

  for (const { routeIdx, pos: boardPos } of fromRoutes) {
    const route = graph.routes[routeIdx];
    if (womenOnly && !route.womenOnly) continue;
    const toPositions = route.stopPosMap.get(toId);
    if (!toPositions) continue;

    for (const alightPos of toPositions) {
      if (alightPos === boardPos) continue;
      if (boardPos < alightPos) {
        level1.push(
          buildJourneyObject(
            graph,
            [
              {
                route,
                boardId: fromId,
                alightId: toId,
                boardPos,
                alightPos,
                stopsBetween: alightPos - boardPos,
                direction: 'forward'
              }
            ],
            [],
            fromId,
            toId
          )
        );
      } else if (route.isBidirectional) {
        level1.push(
          buildJourneyObject(
            graph,
            [
              {
                route,
                boardId: fromId,
                alightId: toId,
                boardPos,
                alightPos,
                stopsBetween: boardPos - alightPos,
                direction: 'reverse'
              }
            ],
            [],
            fromId,
            toId
          )
        );
      }
    }
  }

  // Legacy coordinate-less path (preserves exact stop-count BFS behavior for pure unit tests)
  if (!graph.hasGeo) {
    return findJourneysLegacy(graph, fromId, toId, level1, {
      maxBuses,
      womenOnly,
      preferNonPink,
      limit
    });
  }

  // Geography-aware path
  const dedupedL1 = deduplicateByRouteSeqGeo(level1);
  const nonPinkL1 = preferNonPink ? dedupedL1.filter((c) => !c._hasWomenOnly) : dedupedL1;
  if (nonPinkL1.length >= limit || maxBuses < 2) {
    return finalizeGeoResults(dedupedL1, preferNonPink, limit);
  }

  // Precompute destination access map: stopId -> [{ routeIdx, route, boardPos, alightPos, direction, stopsBetween, distanceKm }]
  const destAccess = new Map();
  const toRoutes = graph.stopToRoutes.get(toId) || [];

  for (const { routeIdx, pos: alightPos } of toRoutes) {
    const route = graph.routes[routeIdx];
    if (womenOnly && !route.womenOnly) continue;

    for (let p = 0; p < alightPos; p++) {
      const sId = route.stopIds[p];
      if (sId === toId || sId === fromId || !graph.stopsById.has(sId)) continue;
      if (!destAccess.has(sId)) destAccess.set(sId, []);
      destAccess.get(sId).push({
        routeIdx,
        route,
        boardPos: p,
        alightPos,
        direction: 'forward',
        stopsBetween: alightPos - p,
        distanceKm: estimateLegDistanceKm(route, p, alightPos)
      });
    }

    if (route.isBidirectional) {
      for (let p = alightPos + 1; p < route.stopIds.length; p++) {
        const sId = route.stopIds[p];
        if (sId === toId || sId === fromId || !graph.stopsById.has(sId)) continue;
        if (!destAccess.has(sId)) destAccess.set(sId, []);
        destAccess.get(sId).push({
          routeIdx,
          route,
          boardPos: p,
          alightPos,
          direction: 'reverse',
          stopsBetween: p - alightPos,
          distanceKm: estimateLegDistanceKm(route, p, alightPos)
        });
      }
    }
  }

  // Collect best 1-bus prefixes per (routeIdx, transferStopId)
  const prefixes1 = new Map();
  for (const { routeIdx, pos: boardPos } of fromRoutes) {
    const route = graph.routes[routeIdx];
    if (womenOnly && !route.womenOnly) continue;

    for (const { pos, direction, stopsBetween } of reachablePositions(route, boardPos)) {
      const x1 = route.stopIds[pos];
      if (x1 === fromId || x1 === toId || !graph.stopsById.has(x1)) continue;
      const distanceKm = estimateLegDistanceKm(route, boardPos, pos);
      const key = `${routeIdx}:${x1}`;
      const existing = prefixes1.get(key);
      if (
        !existing ||
        distanceKm < existing.distanceKm - 1e-6 ||
        (Math.abs(distanceKm - existing.distanceKm) <= 1e-6 && stopsBetween < existing.stopsBetween)
      ) {
        prefixes1.set(key, {
          routeIdx,
          route,
          boardPos,
          alightPos: pos,
          x1,
          stopsBetween,
          direction,
          distanceKm
        });
      }
    }
  }

  // Level 2: Evaluate EVERY possible transfer (shared stop + <= 300 m trusted walk) for EVERY route pair
  const level2 = [];
  for (const p1 of prefixes1.values()) {
    // Shared stop transfer at x1
    const sameDest = destAccess.get(p1.x1);
    if (sameDest) {
      for (const d of sameDest) {
        if (d.routeIdx === p1.routeIdx) continue;
        level2.push(
          buildJourneyObject(
            graph,
            [
              {
                route: p1.route,
                boardId: fromId,
                alightId: p1.x1,
                boardPos: p1.boardPos,
                alightPos: p1.alightPos,
                stopsBetween: p1.stopsBetween,
                direction: p1.direction,
                distanceKm: p1.distanceKm
              },
              {
                route: d.route,
                boardId: p1.x1,
                alightId: toId,
                boardPos: d.boardPos,
                alightPos: d.alightPos,
                stopsBetween: d.stopsBetween,
                direction: d.direction,
                distanceKm: d.distanceKm
              }
            ],
            [null],
            fromId,
            toId
          )
        );
      }
    }

    // Walking transfer x1 -> y1 (strictly <= 300 m with trusted coordinates)
    const walks1 = graph.walkMap.get(p1.x1) || [];
    for (const w of walks1) {
      const y1 = w.toId;
      if (y1 === fromId || y1 === toId || y1 === p1.x1) continue;
      const walkDest = destAccess.get(y1);
      if (!walkDest) continue;
      for (const d of walkDest) {
        if (d.routeIdx === p1.routeIdx) continue;
        level2.push(
          buildJourneyObject(
            graph,
            [
              {
                route: p1.route,
                boardId: fromId,
                alightId: p1.x1,
                boardPos: p1.boardPos,
                alightPos: p1.alightPos,
                stopsBetween: p1.stopsBetween,
                direction: p1.direction,
                distanceKm: p1.distanceKm
              },
              {
                route: d.route,
                boardId: y1,
                alightId: toId,
                boardPos: d.boardPos,
                alightPos: d.alightPos,
                stopsBetween: d.stopsBetween,
                direction: d.direction,
                distanceKm: d.distanceKm
              }
            ],
            [{ fromId: p1.x1, toId: y1, distKm: w.distKm, distM: w.distM }],
            fromId,
            toId
          )
        );
      }
    }
  }

  const dedupedL2 = deduplicateByRouteSeqGeo(level2);

  // Determine the best 2-bus distance per pool (non-Pink vs Pink) to enforce:
  // "Use 3 buses only if it saves at least 8 km over the best 2-bus option."
  const rankedNonPinkL2 = rankGeoPool(
    preferNonPink ? dedupedL2.filter((c) => !c._hasWomenOnly) : dedupedL2
  );
  const rankedPinkL2 = preferNonPink
    ? rankGeoPool(dedupedL2.filter((c) => c._hasWomenOnly))
    : [];

  const bestNonPink2BusDistKm =
    rankedNonPinkL2.length > 0 ? rankedNonPinkL2[0]._estimatedDistanceKm : Infinity;
  const bestPink2BusDistKm =
    rankedPinkL2.length > 0 ? rankedPinkL2[0]._estimatedDistanceKm : Infinity;

  // Also skip Level 3 if we already have >= 1 direct non-Pink option OR no 3-bus could save 8 km
  const canAnyNonPink3BusQualify =
    nonPinkL1.length === 0 &&
    (bestNonPink2BusDistKm === Infinity || bestNonPink2BusDistKm > THREE_BUS_MIN_SAVINGS_KM);
  const canAnyPink3BusQualify =
    preferNonPink &&
    nonPinkL1.length === 0 &&
    rankedNonPinkL2.length < limit &&
    (bestPink2BusDistKm === Infinity || bestPink2BusDistKm > THREE_BUS_MIN_SAVINGS_KM);

  let qualifyingL3 = [];
  if (maxBuses >= 3 && (canAnyNonPink3BusQualify || canAnyPink3BusQualify)) {
    const level3 = [];
    const maxNonPink3BusDist =
      bestNonPink2BusDistKm === Infinity
        ? Infinity
        : bestNonPink2BusDistKm - THREE_BUS_MIN_SAVINGS_KM;
    const maxPink3BusDist =
      bestPink2BusDistKm === Infinity ? Infinity : bestPink2BusDistKm - THREE_BUS_MIN_SAVINGS_KM;

    for (const p1 of prefixes1.values()) {
      // Early pruning: if Leg 1 alone already exceeds allowed 3-bus budget for both pools, skip
      const maxAllowedForP1 =
        preferNonPink && !p1.route.womenOnly
          ? Math.max(maxNonPink3BusDist, maxPink3BusDist)
          : preferNonPink
            ? maxPink3BusDist
            : maxNonPink3BusDist;
      if (p1.distanceKm > maxAllowedForP1) continue;

      // Case A: Same-stop transfer at x1 (0 walks used so far)
      const routesAtX1 = graph.stopToRoutes.get(p1.x1) || [];
      for (const { routeIdx: r2Idx, pos: boardPos2 } of routesAtX1) {
        if (r2Idx === p1.routeIdx) continue;
        const r2 = graph.routes[r2Idx];
        if (womenOnly && !r2.womenOnly) continue;

        for (const { pos: alightPos2, direction: dir2, stopsBetween: stops2 } of reachablePositions(
          r2,
          boardPos2
        )) {
          const x2 = r2.stopIds[alightPos2];
          if (x2 === fromId || x2 === toId || x2 === p1.x1 || !graph.stopsById.has(x2)) continue;
          const d2 = estimateLegDistanceKm(r2, boardPos2, alightPos2);
          if (p1.distanceKm + d2 > maxAllowedForP1) continue;

          // Transfer 2: same-stop at x2
          const sameDest2 = destAccess.get(x2);
          if (sameDest2) {
            for (const d of sameDest2) {
              if (d.routeIdx === p1.routeIdx || d.routeIdx === r2Idx) continue;
              const isPink = Boolean(p1.route.womenOnly || r2.womenOnly || d.route.womenOnly);
              const budget = preferNonPink && isPink ? maxPink3BusDist : maxNonPink3BusDist;
              if (p1.distanceKm + d2 + d.distanceKm > budget + 1e-6) continue;

              level3.push(
                buildJourneyObject(
                  graph,
                  [
                    {
                      route: p1.route,
                      boardId: fromId,
                      alightId: p1.x1,
                      boardPos: p1.boardPos,
                      alightPos: p1.alightPos,
                      stopsBetween: p1.stopsBetween,
                      direction: p1.direction,
                      distanceKm: p1.distanceKm
                    },
                    {
                      route: r2,
                      boardId: p1.x1,
                      alightId: x2,
                      boardPos: boardPos2,
                      alightPos: alightPos2,
                      stopsBetween: stops2,
                      direction: dir2,
                      distanceKm: d2
                    },
                    {
                      route: d.route,
                      boardId: x2,
                      alightId: toId,
                      boardPos: d.boardPos,
                      alightPos: d.alightPos,
                      stopsBetween: d.stopsBetween,
                      direction: d.direction,
                      distanceKm: d.distanceKm
                    }
                  ],
                  [null, null],
                  fromId,
                  toId
                )
              );
            }
          }

          // Transfer 2: <= 300 m trusted walk x2 -> y2 (1 walk total)
          const walks2 = graph.walkMap.get(x2) || [];
          for (const w2 of walks2) {
            const y2 = w2.toId;
            if (y2 === fromId || y2 === toId || y2 === p1.x1 || y2 === x2) continue;
            const walkDest2 = destAccess.get(y2);
            if (!walkDest2) continue;
            for (const d of walkDest2) {
              if (d.routeIdx === p1.routeIdx || d.routeIdx === r2Idx) continue;
              const isPink = Boolean(p1.route.womenOnly || r2.womenOnly || d.route.womenOnly);
              const budget = preferNonPink && isPink ? maxPink3BusDist : maxNonPink3BusDist;
              if (p1.distanceKm + d2 + d.distanceKm + (w2.distKm || 0) > budget + 1e-6) continue;

              level3.push(
                buildJourneyObject(
                  graph,
                  [
                    {
                      route: p1.route,
                      boardId: fromId,
                      alightId: p1.x1,
                      boardPos: p1.boardPos,
                      alightPos: p1.alightPos,
                      stopsBetween: p1.stopsBetween,
                      direction: p1.direction,
                      distanceKm: p1.distanceKm
                    },
                    {
                      route: r2,
                      boardId: p1.x1,
                      alightId: x2,
                      boardPos: boardPos2,
                      alightPos: alightPos2,
                      stopsBetween: stops2,
                      direction: dir2,
                      distanceKm: d2
                    },
                    {
                      route: d.route,
                      boardId: y2,
                      alightId: toId,
                      boardPos: d.boardPos,
                      alightPos: d.alightPos,
                      stopsBetween: d.stopsBetween,
                      direction: d.direction,
                      distanceKm: d.distanceKm
                    }
                  ],
                  [null, { fromId: x2, toId: y2, distKm: w2.distKm, distM: w2.distM }],
                  fromId,
                  toId
                )
              );
            }
          }
        }
      }

      // Case B: <= 300 m trusted walk at x1 -> y1 (1 walk used, transfer 2 must be same-stop)
      const walks1 = graph.walkMap.get(p1.x1) || [];
      for (const w1 of walks1) {
        const y1 = w1.toId;
        if (y1 === fromId || y1 === toId || y1 === p1.x1) continue;
        const routesAtY1 = graph.stopToRoutes.get(y1) || [];
        for (const { routeIdx: r2Idx, pos: boardPos2 } of routesAtY1) {
          if (r2Idx === p1.routeIdx) continue;
          const r2 = graph.routes[r2Idx];
          if (womenOnly && !r2.womenOnly) continue;

          for (const { pos: alightPos2, direction: dir2, stopsBetween: stops2 } of reachablePositions(
            r2,
            boardPos2
          )) {
            const x2 = r2.stopIds[alightPos2];
            if (
              x2 === fromId ||
              x2 === toId ||
              x2 === p1.x1 ||
              x2 === y1 ||
              !graph.stopsById.has(x2)
            ) {
              continue;
            }
            const d2 = estimateLegDistanceKm(r2, boardPos2, alightPos2);
            if (p1.distanceKm + (w1.distKm || 0) + d2 > maxAllowedForP1) continue;

            const sameDest2 = destAccess.get(x2);
            if (!sameDest2) continue;
            for (const d of sameDest2) {
              if (d.routeIdx === p1.routeIdx || d.routeIdx === r2Idx) continue;
              const isPink = Boolean(p1.route.womenOnly || r2.womenOnly || d.route.womenOnly);
              const budget = preferNonPink && isPink ? maxPink3BusDist : maxNonPink3BusDist;
              if (p1.distanceKm + (w1.distKm || 0) + d2 + d.distanceKm > budget + 1e-6) continue;

              level3.push(
                buildJourneyObject(
                  graph,
                  [
                    {
                      route: p1.route,
                      boardId: fromId,
                      alightId: p1.x1,
                      boardPos: p1.boardPos,
                      alightPos: p1.alightPos,
                      stopsBetween: p1.stopsBetween,
                      direction: p1.direction,
                      distanceKm: p1.distanceKm
                    },
                    {
                      route: r2,
                      boardId: y1,
                      alightId: x2,
                      boardPos: boardPos2,
                      alightPos: alightPos2,
                      stopsBetween: stops2,
                      direction: dir2,
                      distanceKm: d2
                    },
                    {
                      route: d.route,
                      boardId: x2,
                      alightId: toId,
                      boardPos: d.boardPos,
                      alightPos: d.alightPos,
                      stopsBetween: d.stopsBetween,
                      direction: d.direction,
                      distanceKm: d.distanceKm
                    }
                  ],
                  [{ fromId: p1.x1, toId: y1, distKm: w1.distKm, distM: w1.distM }, null],
                  fromId,
                  toId
                )
              );
            }
          }
        }
      }
    }

    // Deduplicate per 3-bus route sequence AND re-verify savings after journey triangle floor
    qualifyingL3 = deduplicateByRouteSeqGeo(level3).filter((c) => {
      const budget = preferNonPink && c._hasWomenOnly ? maxPink3BusDist : maxNonPink3BusDist;
      return c._estimatedDistanceKm <= budget + 1e-6;
    });
  }

  return finalizeGeoResults([...dedupedL1, ...dedupedL2, ...qualifyingL3], preferNonPink, limit);
}

function finalizeGeoResults(allCandidates, preferNonPink, limit) {
  if (!preferNonPink) {
    return rankGeoPool(allCandidates).slice(0, limit).map(stripInternal);
  }
  const nonPinkRanked = rankGeoPool(allCandidates.filter((c) => !c._hasWomenOnly));
  const pinkRanked = rankGeoPool(allCandidates.filter((c) => c._hasWomenOnly));
  return [...nonPinkRanked, ...pinkRanked].slice(0, limit).map(stripInternal);
}

/**
 * Legacy coordinate-less BFS path (used only when no stops in graph carry coordinates,
 * e.g. abstract pure graph unit tests).
 */
function findJourneysLegacy(graph, fromId, toId, level1, { maxBuses, womenOnly, preferNonPink, limit }) {
  const rawResults = [];
  const seenRouteSeqs = new Set();
  let nonPinkCount = 0;
  let pinkCount = 0;

  function commitLevel(candidates) {
    candidates.sort((a, b) => compareJourneysLegacy(a, b, preferNonPink));
    for (const c of candidates) {
      if (seenRouteSeqs.has(c._routeSeqKey)) continue;
      if (preferNonPink) {
        if (!c._hasWomenOnly && nonPinkCount >= limit) continue;
        if (c._hasWomenOnly && pinkCount >= limit) continue;
      } else if (rawResults.length >= limit) {
        break;
      }
      seenRouteSeqs.add(c._routeSeqKey);
      rawResults.push(c);
      if (c._hasWomenOnly) pinkCount++;
      else nonPinkCount++;
    }
  }

  function hasEnough() {
    return preferNonPink ? nonPinkCount >= limit : rawResults.length >= limit;
  }

  function finalizeResults() {
    rawResults.sort((a, b) => compareJourneysLegacy(a, b, preferNonPink));
    return rawResults.slice(0, limit).map(stripInternal);
  }

  commitLevel(level1);
  if (hasEnough() || maxBuses < 2) {
    return finalizeResults();
  }

  const destAccess = new Map();
  const toRoutes = graph.stopToRoutes.get(toId) || [];
  for (const { routeIdx, pos: alightPos } of toRoutes) {
    const route = graph.routes[routeIdx];
    if (womenOnly && !route.womenOnly) continue;
    for (let p = 0; p < alightPos; p++) {
      const sId = route.stopIds[p];
      if (sId === toId || sId === fromId || !graph.stopsById.has(sId)) continue;
      if (!destAccess.has(sId)) destAccess.set(sId, []);
      destAccess.get(sId).push({ routeIdx, route, boardPos: p, alightPos, direction: 'forward', stopsBetween: alightPos - p });
    }
    if (route.isBidirectional) {
      for (let p = alightPos + 1; p < route.stopIds.length; p++) {
        const sId = route.stopIds[p];
        if (sId === toId || sId === fromId || !graph.stopsById.has(sId)) continue;
        if (!destAccess.has(sId)) destAccess.set(sId, []);
        destAccess.get(sId).push({ routeIdx, route, boardPos: p, alightPos, direction: 'reverse', stopsBetween: p - alightPos });
      }
    }
  }

  const fromRoutes = graph.stopToRoutes.get(fromId) || [];
  const prefixes1 = new Map();
  for (const { routeIdx, pos: boardPos } of fromRoutes) {
    const route = graph.routes[routeIdx];
    if (womenOnly && !route.womenOnly) continue;
    for (const { pos, direction, stopsBetween } of reachablePositions(route, boardPos)) {
      const x1 = route.stopIds[pos];
      if (x1 === fromId || x1 === toId || !graph.stopsById.has(x1)) continue;
      const key = `${routeIdx}:${x1}`;
      const existing = prefixes1.get(key);
      if (!existing || stopsBetween < existing.stopsBetween) {
        prefixes1.set(key, { routeIdx, route, x1, stopsBetween, direction });
      }
    }
  }

  const level2 = [];
  for (const p1 of prefixes1.values()) {
    const sameDest = destAccess.get(p1.x1);
    if (sameDest) {
      for (const d of sameDest) {
        if (d.routeIdx === p1.routeIdx) continue;
        level2.push(
          buildJourneyObject(
            graph,
            [
              { route: p1.route, boardId: fromId, alightId: p1.x1, stopsBetween: p1.stopsBetween, direction: p1.direction },
              { route: d.route, boardId: p1.x1, alightId: toId, stopsBetween: d.stopsBetween, direction: d.direction }
            ],
            [null],
            fromId,
            toId
          )
        );
      }
    }
    const rel1 = graph.relatedMap.get(p1.x1);
    if (rel1) {
      for (const y1 of rel1) {
        if (y1 === fromId || y1 === toId || y1 === p1.x1) continue;
        const walkDest = destAccess.get(y1);
        if (!walkDest) continue;
        for (const d of walkDest) {
          if (d.routeIdx === p1.routeIdx) continue;
          level2.push(
            buildJourneyObject(
              graph,
              [
                { route: p1.route, boardId: fromId, alightId: p1.x1, stopsBetween: p1.stopsBetween, direction: p1.direction },
                { route: d.route, boardId: y1, alightId: toId, stopsBetween: d.stopsBetween, direction: d.direction }
              ],
              [{ fromId: p1.x1, toId: y1, distKm: null, distM: null }],
              fromId,
              toId
            )
          );
        }
      }
    }
  }

  commitLevel(level2);
  if (hasEnough() || maxBuses < 3) {
    return finalizeResults();
  }

  const level3 = [];
  for (const p1 of prefixes1.values()) {
    const routesAtX1 = graph.stopToRoutes.get(p1.x1) || [];
    for (const { routeIdx: r2Idx, pos: boardPos2 } of routesAtX1) {
      if (r2Idx === p1.routeIdx) continue;
      const r2 = graph.routes[r2Idx];
      if (womenOnly && !r2.womenOnly) continue;
      for (const { pos: alightPos2, direction: dir2, stopsBetween: stops2 } of reachablePositions(r2, boardPos2)) {
        const x2 = r2.stopIds[alightPos2];
        if (x2 === fromId || x2 === toId || x2 === p1.x1 || !graph.stopsById.has(x2)) continue;
        const sameDest2 = destAccess.get(x2);
        if (sameDest2) {
          for (const d of sameDest2) {
            if (d.routeIdx === p1.routeIdx || d.routeIdx === r2Idx) continue;
            level3.push(
              buildJourneyObject(
                graph,
                [
                  { route: p1.route, boardId: fromId, alightId: p1.x1, stopsBetween: p1.stopsBetween, direction: p1.direction },
                  { route: r2, boardId: p1.x1, alightId: x2, stopsBetween: stops2, direction: dir2 },
                  { route: d.route, boardId: x2, alightId: toId, stopsBetween: d.stopsBetween, direction: d.direction }
                ],
                [null, null],
                fromId,
                toId
              )
            );
          }
        }
        const rel2 = graph.relatedMap.get(x2);
        if (rel2) {
          for (const y2 of rel2) {
            if (y2 === fromId || y2 === toId || y2 === p1.x1 || y2 === x2) continue;
            const walkDest2 = destAccess.get(y2);
            if (!walkDest2) continue;
            for (const d of walkDest2) {
              if (d.routeIdx === p1.routeIdx || d.routeIdx === r2Idx) continue;
              level3.push(
                buildJourneyObject(
                  graph,
                  [
                    { route: p1.route, boardId: fromId, alightId: p1.x1, stopsBetween: p1.stopsBetween, direction: p1.direction },
                    { route: r2, boardId: p1.x1, alightId: x2, stopsBetween: stops2, direction: dir2 },
                    { route: d.route, boardId: y2, alightId: toId, stopsBetween: d.stopsBetween, direction: d.direction }
                  ],
                  [null, { fromId: x2, toId: y2, distKm: null, distM: null }],
                  fromId,
                  toId
                )
              );
            }
          }
        }
      }
    }

    const rel1 = graph.relatedMap.get(p1.x1);
    if (rel1) {
      for (const y1 of rel1) {
        if (y1 === fromId || y1 === toId || y1 === p1.x1) continue;
        const routesAtY1 = graph.stopToRoutes.get(y1) || [];
        for (const { routeIdx: r2Idx, pos: boardPos2 } of routesAtY1) {
          if (r2Idx === p1.routeIdx) continue;
          const r2 = graph.routes[r2Idx];
          if (womenOnly && !r2.womenOnly) continue;
          for (const { pos: alightPos2, direction: dir2, stopsBetween: stops2 } of reachablePositions(r2, boardPos2)) {
            const x2 = r2.stopIds[alightPos2];
            if (x2 === fromId || x2 === toId || x2 === p1.x1 || x2 === y1 || !graph.stopsById.has(x2)) continue;
            const sameDest2 = destAccess.get(x2);
            if (!sameDest2) continue;
            for (const d of sameDest2) {
              if (d.routeIdx === p1.routeIdx || d.routeIdx === r2Idx) continue;
              level3.push(
                buildJourneyObject(
                  graph,
                  [
                    { route: p1.route, boardId: fromId, alightId: p1.x1, stopsBetween: p1.stopsBetween, direction: p1.direction },
                    { route: r2, boardId: y1, alightId: x2, stopsBetween: stops2, direction: dir2 },
                    { route: d.route, boardId: x2, alightId: toId, stopsBetween: d.stopsBetween, direction: d.direction }
                  ],
                  [{ fromId: p1.x1, toId: y1, distKm: null, distM: null }, null],
                  fromId,
                  toId
                )
              );
            }
          }
        }
      }
    }
  }

  commitLevel(level3);
  return finalizeResults();
}

module.exports = {
  GENERIC_TRANSFER_NAMES,
  TRUSTED_COORD_CONFIDENCES,
  MAX_WALK_TRANSFER_KM,
  TRANSFER_PENALTY_KM,
  WALK_BASE_PENALTY_KM,
  WALK_DISTANCE_MULTIPLIER,
  UNVERIFIED_REASONABLE_RATIO,
  THREE_BUS_MIN_SAVINGS_KM,
  DEFAULT_LIMIT,
  haversineKm,
  estimateLegDistanceKm,
  isGenericTransferStop,
  buildGraph,
  findJourneys
};
