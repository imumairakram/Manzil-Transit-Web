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

function isGenericTransferStop(stop, computedRouteCount = 0) {
  const norm = stop.normalized || normalize(stop.name);
  if (!norm) return false;
  const rc = typeof stop.routeCount === 'number' ? stop.routeCount : computedRouteCount;
  if (rc < 3) return false;
  return GENERIC_TRANSFER_NAMES.has(norm) || /^\d+$/.test(norm);
}

/**
 * Build an in-memory route-based transit graph from Route and Stop documents.
 * Pure function (no DB access).
 */
function buildGraph(routes = [], stops = []) {
  const stopsById = new Map();
  const stopToRoutes = new Map();
  const stopRouteSet = new Map();
  const relatedMap = new Map();

  for (const s of stops) {
    if (s.isActive === false) continue;
    const id = String(s._id ?? s.id ?? s.slug);
    stopsById.set(id, {
      id,
      slug: s.slug,
      name: s.name,
      normalized: s.normalized || normalize(s.name),
      routeCount: typeof s.routeCount === 'number' ? s.routeCount : undefined,
      relatedStopIds: (s.relatedStopIds || []).map((rid) => String(rid)),
      verifyLocation: false
    });
    stopToRoutes.set(id, []);
    stopRouteSet.set(id, new Set());
    relatedMap.set(id, new Set());
  }

  // Populate symmetric related stops (only among active stops in graph)
  for (const [id, stop] of stopsById.entries()) {
    for (const relId of stop.relatedStopIds) {
      if (relId === id || !stopsById.has(relId)) continue;
      relatedMap.get(id).add(relId);
      relatedMap.get(relId).add(id);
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

    graphRoutes.push({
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
      stopPosMap
    });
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
    stopsById,
    stopToRoutes,
    relatedMap,
    routes: graphRoutes
  };
}

function makeBusLeg(graph, route, boardStopId, alightStopId, stopsBetween, direction) {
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
  return leg;
}

function makeWalkLeg(graph, fromStopId, toStopId) {
  const fromStop = graph.stopsById.get(fromStopId);
  const toStop = graph.stopsById.get(toStopId);
  return {
    type: 'walk',
    from: { slug: fromStop.slug, name: fromStop.name },
    to: { slug: toStop.slug, name: toStop.name }
  };
}

function buildJourneyObject(graph, busSpecs, walkSpecs) {
  // busSpecs: array of { route, boardId, alightId, stopsBetween, direction }
  // walkSpecs: array (aligned by transfer index, null if same-stop, or { fromId, toId })
  const legs = [];
  const transferPoints = [];
  let totalStops = 0;
  let fareMin = 0;
  let fareMax = 0;
  let walks = 0;

  for (let i = 0; i < busSpecs.length; i++) {
    const b = busSpecs[i];
    legs.push(makeBusLeg(graph, b.route, b.boardId, b.alightId, b.stopsBetween, b.direction));
    totalStops += b.stopsBetween;
    fareMin += b.route.fare.min;
    fareMax += b.route.fare.max;

    if (i < busSpecs.length - 1) {
      const w = walkSpecs[i];
      const alightStop = graph.stopsById.get(b.alightId);
      if (w) {
        walks += 1;
        legs.push(makeWalkLeg(graph, w.fromId, w.toId));
        const toStop = graph.stopsById.get(w.toId);
        transferPoints.push({
          stop: { slug: alightStop.slug, name: alightStop.name },
          verifyLocation: Boolean(alightStop.verifyLocation || toStop.verifyLocation)
        });
      } else {
        transferPoints.push({
          stop: { slug: alightStop.slug, name: alightStop.name },
          verifyLocation: Boolean(alightStop.verifyLocation)
        });
      }
    }
  }

  return {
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
    _routeSeqKey: busSpecs.map((b) => b.route.id).join('>')
  };
}

function compareJourneys(a, b, preferNonPink = true) {
  if (preferNonPink && a._hasWomenOnly !== b._hasWomenOnly) {
    return a._hasWomenOnly ? 1 : -1;
  }
  if (a.buses !== b.buses) return a.buses - b.buses;
  if (a._walks !== b._walks) return a._walks - b._walks;
  if (a.totalStops !== b.totalStops) return a.totalStops - b.totalStops;
  return a.fare.min - b.fare.min;
}

function stripInternal(journey) {
  const { _walks, _hasWomenOnly, _routeSeqKey, ...pub } = journey;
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
 * Find multi-bus journeys from fromStopId to toStopId using route-based BFS.
 */
function findJourneys(graph, fromStopId, toStopId, options = {}) {
  const { maxTransfers = 2, womenOnly = false, limit = 2 } = options;
  const fromId = String(fromStopId);
  const toId = String(toStopId);

  if (!graph.stopsById.has(fromId) || !graph.stopsById.has(toId) || fromId === toId || limit <= 0) {
    return [];
  }

  const maxBuses = Math.max(0, maxTransfers) + 1;
  const preferNonPink = !womenOnly;
  const rawResults = [];
  const seenRouteSeqs = new Set();
  let nonPinkCount = 0;
  let pinkCount = 0;

  function commitLevel(candidates) {
    candidates.sort((a, b) => compareJourneys(a, b, preferNonPink));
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
    rawResults.sort((a, b) => compareJourneys(a, b, preferNonPink));
    return rawResults.slice(0, limit).map(stripInternal);
  }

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
            [{ route, boardId: fromId, alightId: toId, stopsBetween: alightPos - boardPos, direction: 'forward' }],
            []
          )
        );
      } else if (route.isBidirectional) {
        level1.push(
          buildJourneyObject(
            graph,
            [{ route, boardId: fromId, alightId: toId, stopsBetween: boardPos - alightPos, direction: 'reverse' }],
            []
          )
        );
      }
    }
  }

  commitLevel(level1);
  if (hasEnough() || maxBuses < 2) {
    return finalizeResults();
  }

  // Precompute destination access map: stopId -> [{ routeIdx, boardPos, alightPos, direction, stopsBetween }]
  const destAccess = new Map();
  const toRoutes = graph.stopToRoutes.get(toId) || [];

  for (const { routeIdx, pos: alightPos } of toRoutes) {
    const route = graph.routes[routeIdx];
    if (womenOnly && !route.womenOnly) continue;

    // Stops before alightPos can ride forward to alightPos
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
        stopsBetween: alightPos - p
      });
    }

    // Stops after alightPos can ride reverse if bidirectional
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
          stopsBetween: p - alightPos
        });
      }
    }
  }

  // Collect best 1-bus prefixes: Map<`${routeIdx}:${x1}`, { routeIdx, route, x1, stopsBetween, direction }>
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

  // Level 2: 2 buses (1 transfer)
  const level2 = [];
  for (const p1 of prefixes1.values()) {
    // Same-stop transfer at x1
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
            [null]
          )
        );
      }
    }

    // Walking transfer x1 -> y1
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
              [{ fromId: p1.x1, toId: y1 }]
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

  // Level 3: 3 buses (2 transfers, at most 1 walk total)
  const level3 = [];

  for (const p1 of prefixes1.values()) {
    // Case A: Same-stop transfer at x1 (0 walks used so far)
    const routesAtX1 = graph.stopToRoutes.get(p1.x1) || [];
    for (const { routeIdx: r2Idx, pos: boardPos2 } of routesAtX1) {
      if (r2Idx === p1.routeIdx) continue;
      const r2 = graph.routes[r2Idx];
      if (womenOnly && !r2.womenOnly) continue;

      for (const { pos: alightPos2, direction: dir2, stopsBetween: stops2 } of reachablePositions(r2, boardPos2)) {
        const x2 = r2.stopIds[alightPos2];
        if (x2 === fromId || x2 === toId || x2 === p1.x1 || !graph.stopsById.has(x2)) continue;

        // Same-stop transfer at x2 (0 walks)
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
                [null, null]
              )
            );
          }
        }

        // Walking transfer x2 -> y2 (1 walk)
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
                  [null, { fromId: x2, toId: y2 }]
                )
              );
            }
          }
        }
      }
    }

    // Case B: Walking transfer at x1 -> y1 (1 walk used, so transfer 2 must be same-stop)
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
                  [{ fromId: p1.x1, toId: y1 }, null]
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
  isGenericTransferStop,
  buildGraph,
  findJourneys
};
