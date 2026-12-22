import type { RouteStop } from '@/types/transit';
import { toStopSlug } from '@/utils/routeSlice';

export const MAP_ENABLED_CATEGORIES = new Set<string>([
  'red_bus',
  'pink_bus',
  'ev_bus',
  'double_decker',
  'brt'
]);

const CATEGORY_COLOR: Record<string, string> = {
  red_bus: '#dc2626',
  pink_bus: '#db2777',
  ev_bus: '#059669',
  double_decker: '#7c3aed',
  brt: '#0284c7'
};

export interface MapDatasetPoint {
  name: string;
  nameUr: string | null;
  slug: string;
  coord: [number, number];
}

export interface MapDatasetRoute {
  id: string;
  code: string;
  slug: string;
  category: string;
  categoryName: string;
  origin: string;
  destination: string;
  stopCount: number;
  fare: { min: number; max: number; currency: string };
  womenOnly: boolean;
  points: MapDatasetPoint[];
  path?: [number, number][];
}

export interface RouteMapStopMarker {
  name: string;
  nameUr: string | null;
  coord: [number, number];
  kind: 'start' | 'end' | 'intermediate';
}

export interface SlicedRouteMapData {
  routeCode: string;
  routeColor: string;
  path: [number, number][];
  startName: string;
  endName: string;
  stops: RouteMapStopMarker[];
  isSliced: boolean;
  hasEstimatedEndpoint: boolean;
}

function normalizeKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/chowrangi|chorangi|chourangi/g, 'chorangi')
    .replace(/[^a-z0-9]/g, '');
}

function getRouteColor(route: MapDatasetRoute): string {
  if (route.category === 'brt') {
    return route.code.toLowerCase().includes('orange') ? '#f97316' : '#16a34a';
  }
  return CATEGORY_COLOR[route.category] || '#0476af';
}

/**
 * Only returns a map route for the 5 supported fleets:
 * red_bus, pink_bus, ev_bus, double_decker, and brt.
 */
export function findMapRouteForDetail(
  route: { slug: string; code: string; category: string },
  datasetRoutes: MapDatasetRoute[]
): MapDatasetRoute | null {
  if (!MAP_ENABLED_CATEGORIES.has(route.category)) {
    return null;
  }

  const targetSlug = route.slug.toLowerCase();
  const bySlug = datasetRoutes.find(
    (r) =>
      r.category === route.category && r.slug.toLowerCase() === targetSlug
  );
  if (bySlug) return bySlug;

  const targetCode = normalizeKey(route.code);
  const byCode = datasetRoutes.find(
    (r) =>
      r.category === route.category && normalizeKey(r.code) === targetCode
  );
  if (byCode) return byCode;

  // Handle descriptive BRT slugs such as "green-line-brt" or "orange-line-brt"
  if (route.category === 'brt') {
    const byBrtName = datasetRoutes.find((r) => {
      if (r.category !== 'brt') return false;
      const key = normalizeKey(r.code);
      return targetSlug.replace(/[^a-z0-9]/g, '').includes(key) || targetCode.includes(key);
    });
    if (byBrtName) return byBrtName;
  }

  return null;
}

function findMatchingDatasetPoint(
  stopName: string,
  points: MapDatasetPoint[]
): MapDatasetPoint | null {
  const slug = toStopSlug(stopName);
  const exactSlug = points.find((p) => p.slug === slug);
  if (exactSlug) return exactSlug;

  const loose = normalizeKey(stopName);
  if (!loose) return null;

  const byLoose = points.find(
    (p) => normalizeKey(p.name) === loose || normalizeKey(p.slug) === loose
  );
  if (byLoose) return byLoose;

  // Subtle fallback for short stop names like "Numaish" vs "Numaish Chowrangi"
  const stripStopSuffix = (s: string) =>
    normalizeKey(s).replace(/(chorangi|station|stop|terminal|chowk|mor)$/, '');
  const stripped = stripStopSuffix(stopName);
  if (stripped.length >= 5) {
    return (
      points.find((p) => stripStopSuffix(p.name) === stripped) ?? null
    );
  }
  return null;
}

function nearestPathIndex(
  coord: [number, number],
  path: [number, number][]
): { idx: number; dist: number } {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < path.length; i++) {
    const d = Math.hypot(coord[0] - path[i][0], coord[1] - path[i][1]);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return { idx: bestIdx, dist: bestDist };
}

function resolveStopPathIndex(
  stopIndexInFull: number,
  fullStops: RouteStop[],
  path: [number, number][],
  matchedIndexByFullIdx: Map<number, { point: MapDatasetPoint; pathIdx: number; dist: number }>
): { pathIdx: number; exactPoint: MapDatasetPoint | null; estimated: boolean } {
  const direct = matchedIndexByFullIdx.get(stopIndexInFull);
  if (direct) {
    return { pathIdx: direct.pathIdx, exactPoint: direct.point, estimated: false };
  }

  // Interpolate proportionally along the road polyline using nearest matched anchors in fullStops
  let prevIdx = -1;
  let nextIdx = -1;
  for (let i = stopIndexInFull - 1; i >= 0; i--) {
    if (matchedIndexByFullIdx.has(i)) {
      prevIdx = i;
      break;
    }
  }
  for (let i = stopIndexInFull + 1; i < fullStops.length; i++) {
    if (matchedIndexByFullIdx.has(i)) {
      nextIdx = i;
      break;
    }
  }

  if (prevIdx !== -1 && nextIdx !== -1) {
    const prevPath = matchedIndexByFullIdx.get(prevIdx)!.pathIdx;
    const nextPath = matchedIndexByFullIdx.get(nextIdx)!.pathIdx;
    const ratio = (stopIndexInFull - prevIdx) / (nextIdx - prevIdx);
    const interpolated = Math.round(prevPath + (nextPath - prevPath) * ratio);
    return {
      pathIdx: Math.max(0, Math.min(path.length - 1, interpolated)),
      exactPoint: null,
      estimated: true
    };
  }

  if (prevIdx !== -1) {
    const prevMatch = matchedIndexByFullIdx.get(prevIdx)!;
    const isNearStartOfPath = prevMatch.pathIdx < path.length / 2;
    const endTarget = isNearStartOfPath ? 0 : path.length - 1;
    const remainingStops = Math.max(1, fullStops.length - 1 - prevIdx);
    const ratio = (stopIndexInFull - prevIdx) / remainingStops;
    const interpolated = Math.round(prevMatch.pathIdx + (endTarget - prevMatch.pathIdx) * ratio);
    return {
      pathIdx: Math.max(0, Math.min(path.length - 1, interpolated)),
      exactPoint: null,
      estimated: true
    };
  }

  if (nextIdx !== -1) {
    const nextMatch = matchedIndexByFullIdx.get(nextIdx)!;
    const isNearEndOfPath = nextMatch.pathIdx > path.length / 2;
    const startTarget = isNearEndOfPath ? path.length - 1 : 0;
    const leadingStops = Math.max(1, nextIdx);
    const ratio = stopIndexInFull / leadingStops;
    const interpolated = Math.round(startTarget + (nextMatch.pathIdx - startTarget) * ratio);
    return {
      pathIdx: Math.max(0, Math.min(path.length - 1, interpolated)),
      exactPoint: null,
      estimated: true
    };
  }

  return {
    pathIdx: stopIndexInFull === 0 ? 0 : path.length - 1,
    exactPoint: null,
    estimated: true
  };
}

export function buildSlicedRouteMap(options: {
  mapRoute: MapDatasetRoute;
  fullStops: RouteStop[];
  slicedStops: RouteStop[];
  isSliced: boolean;
}): SlicedRouteMapData | null {
  const { mapRoute, fullStops, slicedStops, isSliced } = options;
  const rawPath =
    mapRoute.path && mapRoute.path.length >= 2
      ? mapRoute.path
      : mapRoute.points.map((p) => p.coord);

  if (rawPath.length < 2) {
    return null;
  }

  const routeColor = getRouteColor(mapRoute);

  // Full route mode (when user opens /routes/r-3 directly without ?from=...&to=...)
  if (!isSliced || slicedStops.length < 2) {
    const firstPt = mapRoute.points[0];
    const lastPt = mapRoute.points[mapRoute.points.length - 1];
    const markers: RouteMapStopMarker[] = [];

    if (firstPt) {
      markers.push({
        name: firstPt.name,
        nameUr: firstPt.nameUr,
        coord: rawPath[0],
        kind: 'start'
      });
    }
    for (let i = 1; i < mapRoute.points.length - 1; i++) {
      const pt = mapRoute.points[i];
      if (nearestPathIndex(pt.coord, rawPath).dist <= 0.012) {
        markers.push({
          name: pt.name,
          nameUr: pt.nameUr,
          coord: pt.coord,
          kind: 'intermediate'
        });
      }
    }
    if (lastPt) {
      markers.push({
        name: lastPt.name,
        nameUr: lastPt.nameUr,
        coord: rawPath[rawPath.length - 1],
        kind: 'end'
      });
    }

    return {
      routeCode: mapRoute.code,
      routeColor,
      path: rawPath,
      startName: fullStops[0]?.name || mapRoute.origin,
      endName: fullStops[fullStops.length - 1]?.name || mapRoute.destination,
      stops: markers,
      isSliced: false,
      hasEstimatedEndpoint: false
    };
  }

  // Build map from fullStops index -> matched dataset point & nearest path vertex
  const matchedIndexByFullIdx = new Map<
    number,
    { point: MapDatasetPoint; pathIdx: number; dist: number }
  >();
  fullStops.forEach((stop, idx) => {
    const pt = findMatchingDatasetPoint(stop.name, mapRoute.points);
    if (!pt) return;
    const { idx: pathIdx, dist } = nearestPathIndex(pt.coord, rawPath);
    matchedIndexByFullIdx.set(idx, { point: pt, pathIdx, dist });
  });

  // Need at least 2 matched stops to reliably slice the corridor
  if (matchedIndexByFullIdx.size < 2) {
    return null;
  }

  const findFullIdx = (target: RouteStop): number => {
    const byId = fullStops.findIndex((s) => String(s.stopId) === String(target.stopId));
    if (byId !== -1) return byId;
    const targetSlug = toStopSlug(target.name);
    return fullStops.findIndex((s) => toStopSlug(s.name) === targetSlug);
  };

  const startStop = slicedStops[0];
  const endStop = slicedStops[slicedStops.length - 1];
  const startFullIdx = findFullIdx(startStop);
  const endFullIdx = findFullIdx(endStop);

  if (startFullIdx === -1 || endFullIdx === -1) {
    return null;
  }

  const startResolved = resolveStopPathIndex(
    startFullIdx,
    fullStops,
    rawPath,
    matchedIndexByFullIdx
  );
  const endResolved = resolveStopPathIndex(
    endFullIdx,
    fullStops,
    rawPath,
    matchedIndexByFullIdx
  );

  // Slice ONLY between start and destination (reverse if user travels opposite to polyline order)
  const low = Math.min(startResolved.pathIdx, endResolved.pathIdx);
  const high = Math.max(startResolved.pathIdx, endResolved.pathIdx);
  let segmentPath = rawPath.slice(low, high + 1);

  if (startResolved.pathIdx > endResolved.pathIdx) {
    segmentPath = [...segmentPath].reverse();
  }

  if (segmentPath.length < 2) {
    segmentPath = [
      startResolved.exactPoint?.coord ?? rawPath[startResolved.pathIdx],
      endResolved.exactPoint?.coord ?? rawPath[endResolved.pathIdx]
    ];
  }

  // Connect endpoint pin directly if its verified coordinate sits just off the simplified polyline
  if (startResolved.exactPoint) {
    const first = segmentPath[0];
    const d = Math.hypot(
      startResolved.exactPoint.coord[0] - first[0],
      startResolved.exactPoint.coord[1] - first[1]
    );
    if (d > 0.0008 && d <= 0.015) {
      segmentPath = [startResolved.exactPoint.coord, ...segmentPath];
    }
  }
  if (endResolved.exactPoint) {
    const last = segmentPath[segmentPath.length - 1];
    const d = Math.hypot(
      endResolved.exactPoint.coord[0] - last[0],
      endResolved.exactPoint.coord[1] - last[1]
    );
    if (d > 0.0008 && d <= 0.015) {
      segmentPath = [...segmentPath, endResolved.exactPoint.coord];
    }
  }

  // Build markers strictly for stops inside the searched start -> destination segment
  const markers: RouteMapStopMarker[] = [
    {
      name: startStop.name,
      nameUr: startResolved.exactPoint?.nameUr ?? null,
      coord: segmentPath[0],
      kind: 'start'
    }
  ];

  for (let i = 1; i < slicedStops.length - 1; i++) {
    const midStop = slicedStops[i];
    const pt = findMatchingDatasetPoint(midStop.name, mapRoute.points);
    if (!pt) continue;
    if (nearestPathIndex(pt.coord, segmentPath).dist <= 0.012) {
      markers.push({
        name: midStop.name,
        nameUr: pt.nameUr,
        coord: pt.coord,
        kind: 'intermediate'
      });
    }
  }

  markers.push({
    name: endStop.name,
    nameUr: endResolved.exactPoint?.nameUr ?? null,
    coord: segmentPath[segmentPath.length - 1],
    kind: 'end'
  });

  return {
    routeCode: mapRoute.code,
    routeColor,
    path: segmentPath,
    startName: startStop.name,
    endName: endStop.name,
    stops: markers,
    isSliced: true,
    hasEstimatedEndpoint: startResolved.estimated || endResolved.estimated
  };
}
