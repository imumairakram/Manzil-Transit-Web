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
const ROAD_REACH_THRESHOLD_KM = 0.35;
const MAX_INTERMEDIATE_STOP_DIST_DEG = 0.012; // ~1.3km

export interface VerifiedStopCoordLike {
  slug: string;
  name: string;
  nameUr: string | null;
  coord: [number, number];
}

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
  source?: string;
  approximate?: boolean;
  /** True when automated geometry audit flagged this route's path as unreliable (render dashed). */
  unverifiedPath?: boolean;
  unreliableReasons?: string[];
}

export interface RouteMapStopMarker {
  name: string;
  nameUr: string | null;
  coord: [number, number];
  kind: 'start' | 'end' | 'intermediate';
  unverified?: boolean;
  approximate?: boolean;
}

export interface RouteMapUnverifiedLink {
  from: [number, number];
  to: [number, number];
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
  /** True when the route's road path is unreliable and must be drawn dashed as "unverified". */
  unverifiedPath: boolean;
  /** Dashed connectors where the road path does not reach a trusted global stop coordinate. */
  unverifiedLinks: RouteMapUnverifiedLink[];
  /** Boundary stop names lacking verified coordinates (never interpolated; pins omitted). */
  unverifiedBoundaryStops: string[];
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

function haversineKm(a: [number, number], b: [number, number]): number {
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

function findVerifiedGlobalStop(
  stopName: string,
  verifiedStops?: VerifiedStopCoordLike[]
): VerifiedStopCoordLike | null {
  if (!verifiedStops || verifiedStops.length === 0) return null;
  const slug = toStopSlug(stopName);
  const exact = verifiedStops.find((s) => s.slug === slug);
  if (exact) return exact;
  const norm = normalizeKey(stopName);
  if (!norm) return null;
  return (
    verifiedStops.find(
      (s) => normalizeKey(s.name) === norm || normalizeKey(s.slug) === norm
    ) ?? null
  );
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
  return projectOntoPathRange(target, path, 0, Math.max(0, path.length - 1));
}

/**
 * Projects a coordinate onto a bounded `[minPos, maxPos]` span of `path`
 * so self-crossing or backtracking routes never snap an endpoint to a pass
 * outside the boarding -> alighting window.
 */
export function projectOntoPathRange(
  target: [number, number],
  path: [number, number][],
  minPos: number,
  maxPos: number
): PathProjection {
  const pathMax = Math.max(0, path.length - 1);
  const lo = Math.max(0, Math.min(pathMax, Math.min(minPos, maxPos)));
  const hi = Math.max(0, Math.min(pathMax, Math.max(minPos, maxPos)));

  const startCoord = pointAtPos(lo, path);
  let best: PathProjection = {
    segIdx: Math.min(Math.floor(lo), Math.max(0, path.length - 2)),
    t: lo - Math.floor(lo),
    pos: lo,
    coord: startCoord,
    distDeg: distDegScaled(target, startCoord)
  };

  const firstSeg = Math.max(0, Math.floor(lo));
  const lastSeg = Math.min(path.length - 2, Math.floor(hi));

  for (let i = firstSeg; i <= lastSeg; i++) {
    const a = path[i];
    const b = path[i + 1];
    const dLat = b[0] - a[0];
    const dLngScaled = (b[1] - a[1]) * LNG_SCALE;
    const lenSq = dLat * dLat + dLngScaled * dLngScaled;

    const tMin = i === firstSeg ? Math.max(0, lo - i) : 0;
    const tMax = i === lastSeg ? Math.min(1, hi - i) : 1;

    let t =
      lenSq === 0
        ? tMin
        : ((target[0] - a[0]) * dLat + (target[1] - a[1]) * LNG_SCALE * dLngScaled) / lenSq;
    t = Math.max(tMin, Math.min(tMax, t));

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
  if (maxPos <= 0) return path[0];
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

interface ResolvedSliceStop {
  stop: RouteStop;
  pos: number;
  roadCoord: [number, number];
  pinCoord: [number, number];
  nameUr: string | null;
  needsUnverifiedLink: boolean;
  estimated: boolean;
  approximate: boolean;
  unverified: boolean;
}

/**
 * Resolves a single stop strictly from verified data (dataset point or trusted global coord).
 * NEVER interpolates a missing stop coordinate.
 */
function resolveStopWithoutInterpolation(
  stop: RouteStop,
  mapRoute: MapDatasetRoute,
  rawPath: [number, number][],
  verifiedStops?: VerifiedStopCoordLike[],
  range?: [number, number]
): ResolvedSliceStop | null {
  const project = (coord: [number, number]) =>
    range
      ? projectOntoPathRange(coord, rawPath, range[0], range[1])
      : projectOntoPath(coord, rawPath);

  const pt = findMatchingDatasetPoint(stop.name, mapRoute.points);
  const globalStop = findVerifiedGlobalStop(stop.name, verifiedStops);

  if (pt && !pt.unverified) {
    const proj = project(pt.coord);
    const distKm = haversineKm(pt.coord, proj.coord);
    if (distKm <= ROAD_REACH_THRESHOLD_KM || !globalStop) {
      const offRoad = proj.distDeg > OFF_ROAD_ESTIMATE_THRESHOLD_DEG;
      return {
        stop,
        pos: proj.pos,
        roadCoord: proj.coord,
        pinCoord: proj.coord,
        nameUr: pt.nameUr ?? globalStop?.nameUr ?? null,
        needsUnverifiedLink: false,
        estimated: Boolean(pt.approximate) || offRoad,
        approximate: Boolean(pt.approximate),
        unverified: false
      };
    }
  }

  if (globalStop) {
    const proj = project(globalStop.coord);
    const distKm = haversineKm(globalStop.coord, proj.coord);
    const pathReachesStop = distKm <= ROAD_REACH_THRESHOLD_KM;
    return {
      stop,
      pos: proj.pos,
      roadCoord: proj.coord,
      pinCoord: pathReachesStop ? proj.coord : globalStop.coord,
      nameUr: pt?.nameUr ?? globalStop.nameUr,
      needsUnverifiedLink: !pathReachesStop,
      estimated: !pathReachesStop,
      approximate: false,
      unverified: !pathReachesStop
    };
  }

  return null;
}

/**
 * Determines the dominant direction (`+1` forward along `rawPath`, `-1` reverse)
 * of `slicedStops` so monotonic bracketing prevents jumping onto a backtracking loop.
 */
function inferSliceDirection(
  slicedStops: RouteStop[],
  mapRoute: MapDatasetRoute,
  rawPath: [number, number][],
  verifiedStops?: VerifiedStopCoordLike[]
): 1 | -1 {
  const positions: number[] = [];
  for (const s of slicedStops) {
    const r = resolveStopWithoutInterpolation(s, mapRoute, rawPath, verifiedStops);
    if (r) positions.push(r.pos);
  }
  if (positions.length < 2) return 1;
  let inc = 0;
  let dec = 0;
  for (let i = 1; i < positions.length; i++) {
    if (positions[i] > positions[i - 1] + 0.05) inc++;
    else if (positions[i] < positions[i - 1] - 0.05) dec++;
  }
  if (inc !== dec) return inc > dec ? 1 : -1;
  return positions[positions.length - 1] >= positions[0] ? 1 : -1;
}

export function buildSlicedRouteMap(options: {
  mapRoute: MapDatasetRoute;
  fullStops: RouteStop[];
  slicedStops: RouteStop[];
  isSliced: boolean;
  verifiedStops?: VerifiedStopCoordLike[];
}): SlicedRouteMapData | null {
  const { mapRoute, fullStops, slicedStops, isSliced, verifiedStops } = options;
  const rawPath =
    mapRoute.path && mapRoute.path.length >= 2
      ? mapRoute.path
      : mapRoute.points.map((p) => p.coord);

  if (rawPath.length < 2) {
    return null;
  }

  const routeColor = getRouteColor(mapRoute);
  const unverifiedPath = Boolean(mapRoute.unverifiedPath);

  // Full route mode (when user opens /routes/<slug> directly without ?from=...&to=...)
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
      } else if (!pt.unverified) {
        // Never silently drop a verified stop far from the line — show it honestly at its real coord marked unverified
        markers.push({
          name: pt.name,
          nameUr: pt.nameUr,
          coord: pt.coord,
          kind: 'intermediate',
          unverified: true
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
      ),
      unverifiedPath,
      unverifiedLinks: [],
      unverifiedBoundaryStops: []
    };
  }

  // Sliced mode: strictly between boarding (slicedStops[0]) and alighting (slicedStops[last]).
  // NEVER interpolate missing stops and NEVER draw beyond boarding/alighting!
  const startStop = slicedStops[0];
  const endStop = slicedStops[slicedStops.length - 1];
  const unverifiedBoundaryStops: string[] = [];

  const dir = inferSliceDirection(slicedStops, mapRoute, rawPath, verifiedStops);
  const pathMax = rawPath.length - 1;

  // Resolve exact start/end stops without interpolation
  let startResolved = resolveStopWithoutInterpolation(startStop, mapRoute, rawPath, verifiedStops);
  let endResolved = resolveStopWithoutInterpolation(endStop, mapRoute, rawPath, verifiedStops);
  const startWasMissing = !startResolved;
  const endWasMissing = !endResolved;

  if (startWasMissing) {
    unverifiedBoundaryStops.push(startStop.name);
    // Clamp strictly to the first verified stop INSIDE slicedStops (never extend before boarding)
    for (let i = 1; i < slicedStops.length; i++) {
      const cand = resolveStopWithoutInterpolation(
        slicedStops[i],
        mapRoute,
        rawPath,
        verifiedStops
      );
      if (cand) {
        startResolved = cand;
        break;
      }
    }
  }

  if (endWasMissing) {
    unverifiedBoundaryStops.push(endStop.name);
    // Clamp strictly to the last verified stop INSIDE slicedStops (never extend past alighting)
    for (let i = slicedStops.length - 2; i >= 0; i--) {
      const cand = resolveStopWithoutInterpolation(
        slicedStops[i],
        mapRoute,
        rawPath,
        verifiedStops
      );
      if (cand) {
        endResolved = cand;
        break;
      }
    }
  }

  if (!startResolved || !endResolved) {
    return null;
  }

  // Monotonic guard: if backtracking caused startPos/endPos to invert vs dominant slice direction,
  // re-project the secondary endpoint strictly on the valid side of the primary endpoint.
  if (dir === 1 && endResolved.pos < startResolved.pos) {
    const retryEnd = resolveStopWithoutInterpolation(
      endResolved.stop,
      mapRoute,
      rawPath,
      verifiedStops,
      [startResolved.pos, pathMax]
    );
    if (retryEnd && retryEnd.pos >= startResolved.pos) {
      endResolved = retryEnd;
    }
  } else if (dir === -1 && endResolved.pos > startResolved.pos) {
    const retryEnd = resolveStopWithoutInterpolation(
      endResolved.stop,
      mapRoute,
      rawPath,
      verifiedStops,
      [0, startResolved.pos]
    );
    if (retryEnd && retryEnd.pos <= startResolved.pos) {
      endResolved = retryEnd;
    }
  }

  // Slice strictly along the road polyline between startResolved and endResolved
  const segmentPath = slicePathByPositions(rawPath, startResolved.pos, endResolved.pos);
  if (segmentPath.length < 2) {
    return null;
  }

  const unverifiedLinks: RouteMapUnverifiedLink[] = [];
  const markers: RouteMapStopMarker[] = [];

  // Only emit start pin when the actual start stop has verified coordinates (never fabricate!)
  if (!startWasMissing) {
    if (startResolved.needsUnverifiedLink) {
      unverifiedLinks.push({ from: startResolved.pinCoord, to: segmentPath[0] });
    }
    markers.push({
      name: startStop.name,
      nameUr: startResolved.nameUr,
      coord: startResolved.needsUnverifiedLink ? startResolved.pinCoord : segmentPath[0],
      kind: 'start',
      ...(startResolved.unverified ? { unverified: true } : {}),
      ...(startResolved.approximate ? { approximate: true } : {})
    });
  }

  // Intermediate stops strictly inside slicedStops (excluding any stop already used as clamped boundary)
  const clampedStartSlug = toStopSlug(startResolved.stop.name);
  const clampedEndSlug = toStopSlug(endResolved.stop.name);

  for (let i = 1; i < slicedStops.length - 1; i++) {
    const midStop = slicedStops[i];
    const midSlug = toStopSlug(midStop.name);
    if (
      (startWasMissing && midSlug === clampedStartSlug) ||
      (endWasMissing && midSlug === clampedEndSlug)
    ) {
      // Show clamped boundary stop honestly as an intermediate verified marker
    }
    const pt = findMatchingDatasetPoint(midStop.name, mapRoute.points);
    const gStop = !pt ? findVerifiedGlobalStop(midStop.name, verifiedStops) : null;
    const coord = pt?.coord ?? gStop?.coord;
    if (!coord) continue;
    const projection = projectOntoPath(coord, segmentPath);
    if (projection.distDeg <= MAX_INTERMEDIATE_STOP_DIST_DEG) {
      markers.push({
        name: midStop.name,
        nameUr: pt?.nameUr ?? gStop?.nameUr ?? null,
        coord: projection.coord,
        kind: 'intermediate',
        ...(pt?.unverified ? { unverified: true } : {}),
        ...(pt?.approximate ? { approximate: true } : {})
      });
    }
  }

  // Only emit end pin when the actual end stop has verified coordinates (never fabricate!)
  if (!endWasMissing) {
    if (endResolved.needsUnverifiedLink) {
      unverifiedLinks.push({
        from: segmentPath[segmentPath.length - 1],
        to: endResolved.pinCoord
      });
    }
    markers.push({
      name: endStop.name,
      nameUr: endResolved.nameUr,
      coord: endResolved.needsUnverifiedLink
        ? endResolved.pinCoord
        : segmentPath[segmentPath.length - 1],
      kind: 'end',
      ...(endResolved.unverified ? { unverified: true } : {}),
      ...(endResolved.approximate ? { approximate: true } : {})
    });
  }

  return {
    routeCode: mapRoute.code,
    routeColor,
    path: segmentPath,
    startName: startStop.name,
    endName: endStop.name,
    stops: markers,
    isSliced: true,
    hasEstimatedEndpoint:
      startResolved.estimated ||
      endResolved.estimated ||
      startWasMissing ||
      endWasMissing ||
      unverifiedLinks.length > 0,
    unverifiedPath,
    unverifiedLinks,
    unverifiedBoundaryStops
  };
}
