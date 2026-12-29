import type { RouteStop } from '@/types/transit';
import { toStopSlug } from '@/utils/routeSlice';

export const MAP_ENABLED_CATEGORIES = new Set<string>([
  'red_bus',
  'pink_bus',
  'ev_bus',
  'double_decker',
  'brt',
  'mini_bus',
  'coach',
  'named_route',
  'other'
]);

const CATEGORY_COLOR: Record<string, string> = {
  red_bus: '#dc2626',
  pink_bus: '#db2777',
  ev_bus: '#059669',
  double_decker: '#7c3aed',
  brt: '#0284c7',
  mini_bus: '#d97706',
  coach: '#4f46e5',
  named_route: '#4f46e5',
  other: '#475569'
};

// Cosine correction at Karachi's latitude (~24.86 N) for accurate Euclidean degree distances
const LNG_SCALE = Math.cos((24.86 * Math.PI) / 180);
const OFF_ROAD_ESTIMATE_THRESHOLD_DEG = 0.003; // ~330m
const MAX_INTERMEDIATE_STOP_DIST_DEG = 0.012; // ~1.3km

export interface MapDatasetPoint {
  name: string;
  nameUr: string | null;
  slug: string;
  coord: [number, number];
  unverified?: boolean;
  approximate?: boolean;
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
  unverified?: boolean;
  approximate?: boolean;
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

export interface PathProjection {
  segIdx: number;
  t: number;
  pos: number;
  coord: [number, number];
  distDeg: number;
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
 * Matches a route in the supplied map dataset (core or extended fleets).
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
    (r) => r.category === route.category && r.slug.toLowerCase() === targetSlug
  );
  if (bySlug) return bySlug;

  const targetCode = normalizeKey(route.code);
  const byCode = datasetRoutes.find(
    (r) => r.category === route.category && normalizeKey(r.code) === targetCode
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

export function findMatchingDatasetPoint(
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
    return points.find((p) => stripStopSuffix(p.name) === stripped) ?? null;
  }
  return null;
}

function distDegScaled(a: [number, number], b: [number, number]): number {
  return Math.hypot(a[0] - b[0], (a[1] - b[1]) * LNG_SCALE);
}

/**
 * Projects a lat/lng coordinate perpendicularly onto the closest road segment
 * of the polyline so pins stay strictly on the corridor instead of jumping to
 * distant vertices or creating straight-line spikes through buildings.
 */
export function projectOntoPath(
  target: [number, number],
  path: [number, number][]
): PathProjection {
  let best: PathProjection = {
    segIdx: 0,
    t: 0,
    pos: 0,
    coord: path[0],
    distDeg: distDegScaled(target, path[0])
  };

  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    const dLat = b[0] - a[0];
    const dLngScaled = (b[1] - a[1]) * LNG_SCALE;
    const lenSq = dLat * dLat + dLngScaled * dLngScaled;

    const t =
      lenSq === 0
        ? 0
        : Math.max(
            0,
            Math.min(
              1,
              ((target[0] - a[0]) * dLat + (target[1] - a[1]) * LNG_SCALE * dLngScaled) / lenSq
            )
          );

    const coord: [number, number] = [
      Number((a[0] + t * (b[0] - a[0])).toFixed(6)),
      Number((a[1] + t * (b[1] - a[1])).toFixed(6))
    ];
    const d = distDegScaled(target, coord);
    if (d < best.distDeg) {
      best = { segIdx: i, t, pos: i + t, coord, distDeg: d };
    }
  }

  return best;
}

function pointAtPos(pos: number, path: [number, number][]): [number, number] {
  const maxPos = path.length - 1;
  const clamped = Math.max(0, Math.min(maxPos, pos));
  const segIdx = Math.min(Math.floor(clamped), maxPos - 1);
  const t = clamped - segIdx;
  const a = path[segIdx];
  const b = path[segIdx + 1];
  return [
    Number((a[0] + t * (b[0] - a[0])).toFixed(6)),
    Number((a[1] + t * (b[1] - a[1])).toFixed(6))
  ];
}

export function slicePathByPositions(
  path: [number, number][],
  startPos: number,
  endPos: number
): [number, number][] {
  const maxPos = path.length - 1;
  const s = Math.max(0, Math.min(maxPos, startPos));
  const e = Math.max(0, Math.min(maxPos, endPos));
  const low = Math.min(s, e);
  const high = Math.max(s, e);

  const coords: [number, number][] = [pointAtPos(low, path)];
  const firstInterior = Math.floor(low) + 1;
  const lastInterior = Math.ceil(high) - 1;

  for (let i = firstInterior; i <= lastInterior; i++) {
    if (i >= 0 && i < path.length) {
      coords.push(path[i]);
    }
  }
  coords.push(pointAtPos(high, path));

  // Deduplicate adjacent identical coordinates
  const deduped: [number, number][] = [];
  for (const c of coords) {
    const prev = deduped[deduped.length - 1];
    if (!prev || prev[0] !== c[0] || prev[1] !== c[1]) {
      deduped.push(c);
    }
  }

  return s <= e ? deduped : deduped.reverse();
}

function resolveStopPathPos(
  stopIndexInFull: number,
  fullStops: RouteStop[],
  path: [number, number][],
  matchedByFullIdx: Map<number, { point: MapDatasetPoint; projection: PathProjection }>
): { pos: number; exactPoint: MapDatasetPoint | null; estimated: boolean } {
  const direct = matchedByFullIdx.get(stopIndexInFull);
  if (direct) {
    return {
      pos: direct.projection.pos,
      exactPoint: direct.point,
      estimated:
        Boolean(direct.point.unverified || direct.point.approximate) ||
        direct.projection.distDeg > OFF_ROAD_ESTIMATE_THRESHOLD_DEG
    };
  }

  const maxPos = path.length - 1;

  // Interpolate proportionally along the road polyline using nearest matched anchors in fullStops
  let prevIdx = -1;
  let nextIdx = -1;
  for (let i = stopIndexInFull - 1; i >= 0; i--) {
    if (matchedByFullIdx.has(i)) {
      prevIdx = i;
      break;
    }
  }
  for (let i = stopIndexInFull + 1; i < fullStops.length; i++) {
    if (matchedByFullIdx.has(i)) {
      nextIdx = i;
      break;
    }
  }

  if (prevIdx !== -1 && nextIdx !== -1) {
    const prevPos = matchedByFullIdx.get(prevIdx)!.projection.pos;
    const nextPos = matchedByFullIdx.get(nextIdx)!.projection.pos;
    const ratio = (stopIndexInFull - prevIdx) / (nextIdx - prevIdx);
    const interpolated = prevPos + (nextPos - prevPos) * ratio;
    return {
      pos: Math.max(0, Math.min(maxPos, interpolated)),
      exactPoint: null,
      estimated: true
    };
  }

  if (prevIdx !== -1) {
    const prevPos = matchedByFullIdx.get(prevIdx)!.projection.pos;
    const endTarget = prevPos < maxPos / 2 ? 0 : maxPos;
    const remainingStops = Math.max(1, fullStops.length - 1 - prevIdx);
    const ratio = (stopIndexInFull - prevIdx) / remainingStops;
    const interpolated = prevPos + (endTarget - prevPos) * ratio;
    return {
      pos: Math.max(0, Math.min(maxPos, interpolated)),
      exactPoint: null,
      estimated: true
    };
  }

  if (nextIdx !== -1) {
    const nextPos = matchedByFullIdx.get(nextIdx)!.projection.pos;
    const startTarget = nextPos > maxPos / 2 ? maxPos : 0;
    const leadingStops = Math.max(1, nextIdx);
    const ratio = stopIndexInFull / leadingStops;
    const interpolated = startTarget + (nextPos - startTarget) * ratio;
    return {
      pos: Math.max(0, Math.min(maxPos, interpolated)),
      exactPoint: null,
      estimated: true
    };
  }

  return {
    pos: stopIndexInFull === 0 ? 0 : maxPos,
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
    const startName = fullStops[0]?.name || mapRoute.origin;
    const endName = fullStops[fullStops.length - 1]?.name || mapRoute.destination;
    const originSlug = toStopSlug(startName);
    const destSlug = toStopSlug(endName);
    const markers: RouteMapStopMarker[] = [];

    for (let i = 0; i < mapRoute.points.length; i++) {
      const pt = mapRoute.points[i];
      const isFirst = i === 0;
      const isLast = i === mapRoute.points.length - 1;
      const distToPathStart = distDegScaled(pt.coord, rawPath[0]);
      const distToPathEnd = distDegScaled(pt.coord, rawPath[rawPath.length - 1]);
      const matchesOrigin =
        isFirst &&
        (pt.slug === originSlug ||
          normalizeKey(pt.name) === normalizeKey(startName) ||
          distToPathStart <= OFF_ROAD_ESTIMATE_THRESHOLD_DEG);
      const matchesDest =
        isLast &&
        (pt.slug === destSlug ||
          normalizeKey(pt.name) === normalizeKey(endName) ||
          distToPathEnd <= OFF_ROAD_ESTIMATE_THRESHOLD_DEG);

      const projection = projectOntoPath(pt.coord, rawPath);

      if (matchesOrigin) {
        markers.push({
          name: pt.name,
          nameUr: pt.nameUr,
          coord:
            distToPathStart <= OFF_ROAD_ESTIMATE_THRESHOLD_DEG
              ? rawPath[0]
              : projection.coord,
          kind: 'start',
          ...(pt.unverified ? { unverified: true } : {}),
          ...(pt.approximate ? { approximate: true } : {})
        });
      } else if (matchesDest) {
        markers.push({
          name: pt.name,
          nameUr: pt.nameUr,
          coord:
            distToPathEnd <= OFF_ROAD_ESTIMATE_THRESHOLD_DEG
              ? rawPath[rawPath.length - 1]
              : projection.coord,
          kind: 'end',
          ...(pt.unverified ? { unverified: true } : {}),
          ...(pt.approximate ? { approximate: true } : {})
        });
      } else if (projection.distDeg <= MAX_INTERMEDIATE_STOP_DIST_DEG) {
        markers.push({
          name: pt.name,
          nameUr: pt.nameUr,
          coord: projection.coord,
          kind: 'intermediate',
          ...(pt.unverified ? { unverified: true } : {}),
          ...(pt.approximate ? { approximate: true } : {})
        });
      }
    }

    return {
      routeCode: mapRoute.code,
      routeColor,
      path: rawPath,
      startName,
      endName,
      stops: markers,
      isSliced: false,
      hasEstimatedEndpoint: markers.some(
        (m) => (m.kind === 'start' || m.kind === 'end') && Boolean(m.approximate || m.unverified)
      )
    };
  }

  // Build map from fullStops index -> matched dataset point & continuous road projection
  const matchedByFullIdx = new Map<
    number,
    { point: MapDatasetPoint; projection: PathProjection }
  >();
  fullStops.forEach((stop, idx) => {
    const pt = findMatchingDatasetPoint(stop.name, mapRoute.points);
    if (!pt) return;
    matchedByFullIdx.set(idx, {
      point: pt,
      projection: projectOntoPath(pt.coord, rawPath)
    });
  });

  // Need at least 2 matched stops to reliably slice the corridor
  if (matchedByFullIdx.size < 2) {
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

  const startResolved = resolveStopPathPos(
    startFullIdx,
    fullStops,
    rawPath,
    matchedByFullIdx
  );
  const endResolved = resolveStopPathPos(
    endFullIdx,
    fullStops,
    rawPath,
    matchedByFullIdx
  );

  // Slice strictly along the road polyline between start and destination
  // (reverses automatically when user travels opposite to dataset direction).
  // Never append/prepend off-road raw coordinates that cut across buildings.
  const segmentPath = slicePathByPositions(rawPath, startResolved.pos, endResolved.pos);

  if (segmentPath.length < 2) {
    return null;
  }

  // Build markers strictly for stops inside the searched start -> destination segment,
  // all snapped cleanly onto the road polyline.
  const markers: RouteMapStopMarker[] = [
    {
      name: startStop.name,
      nameUr: startResolved.exactPoint?.nameUr ?? null,
      coord: segmentPath[0],
      kind: 'start',
      ...(startResolved.exactPoint?.unverified ? { unverified: true } : {}),
      ...(startResolved.exactPoint?.approximate ? { approximate: true } : {})
    }
  ];

  for (let i = 1; i < slicedStops.length - 1; i++) {
    const midStop = slicedStops[i];
    const pt = findMatchingDatasetPoint(midStop.name, mapRoute.points);
    if (!pt) continue;
    const projection = projectOntoPath(pt.coord, segmentPath);
    if (projection.distDeg <= MAX_INTERMEDIATE_STOP_DIST_DEG) {
      markers.push({
        name: midStop.name,
        nameUr: pt.nameUr,
        coord: projection.coord,
        kind: 'intermediate',
        ...(pt.unverified ? { unverified: true } : {}),
        ...(pt.approximate ? { approximate: true } : {})
      });
    }
  }

  markers.push({
    name: endStop.name,
    nameUr: endResolved.exactPoint?.nameUr ?? null,
    coord: segmentPath[segmentPath.length - 1],
    kind: 'end',
    ...(endResolved.exactPoint?.unverified ? { unverified: true } : {}),
    ...(endResolved.exactPoint?.approximate ? { approximate: true } : {})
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
