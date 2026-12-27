import {
  buildSlicedRouteMap,
  findMapRouteForDetail,
  type MapDatasetRoute
} from '@/lib/routeMapSlice';
import { toStopSlug } from '@/utils/routeSlice';
import type { JourneyOption, PlanResultEntry, RouteStop } from '@/types/transit';

export interface VerifiedStopCoord {
  slug: string;
  name: string;
  nameUr: string | null;
  coord: [number, number];
}

export interface JourneyMapStopPoint {
  name: string;
  nameUr: string | null;
  coord: [number, number];
}

export interface JourneyMapSegment {
  routeCode: string;
  category: string;
  color: string;
  path: [number, number][];
  stops: JourneyMapStopPoint[];
  isApproximate: boolean;
  boardName: string;
  alightName: string;
}

export interface JourneyMapPin {
  name: string;
  nameUr: string | null;
  coord: [number, number];
  kind: 'start' | 'transfer' | 'end';
}

export interface JourneyMapData {
  segments: JourneyMapSegment[];
  pins: JourneyMapPin[];
  unmappedCodes: string[];
  hasApproximateSegment: boolean;
}

export const FLEET_LINE_COLOR: Record<string, string> = {
  red_bus: '#dc2626',
  ev_bus: '#059669',
  pink_bus: '#db2777',
  brt: '#0284c7',
  double_decker: '#7c3aed',
  mini_bus: '#d97706',
  coach: '#4f46e5',
  named_route: '#334155',
  other: '#475569'
};

export function getFleetLineColor(category: string, code?: string): string {
  if (category === 'brt' && code) {
    return code.toLowerCase().includes('orange') ? '#f97316' : '#16a34a';
  }
  return FLEET_LINE_COLOR[category] || '#0476af';
}

export type UnifiedJourneyOption =
  | { kind: 'direct'; entry: PlanResultEntry; colors: string[]; codes: string[] }
  | { kind: 'transfer'; journey: JourneyOption; colors: string[]; codes: string[] };

const TRANSFER_SNAP_THRESHOLD_KM = 0.08;
const MAX_INTERSECTION_SEARCH_KM = 0.5;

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

function closestVertexIndex(path: [number, number][], target: [number, number]): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < path.length; i++) {
    const d = haversineKm(path[i], target);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function slicePolylineBetweenIndices(
  path: [number, number][],
  fromIdx: number,
  toIdx: number
): [number, number][] {
  if (fromIdx <= toIdx) {
    return path.slice(fromIdx, toIdx + 1);
  }
  return path.slice(toIdx, fromIdx + 1).reverse();
}

function isStopNearPath(coord: [number, number], path: [number, number][], maxKm = 0.65): boolean {
  for (let i = 0; i < path.length; i++) {
    if (haversineKm(coord, path[i]) <= maxKm) return true;
  }
  return false;
}

/**
 * When two consecutive transfer legs end/start at different interpolated positions
 * for the same transfer stop, snap both legs cleanly onto their real road intersection
 * so transfer lines stay visually connected with zero gap.
 */
function snapConsecutiveTransferJoin(
  segA: JourneyMapSegment,
  fullPathA: [number, number][] | null,
  segB: JourneyMapSegment,
  fullPathB: [number, number][] | null
): [number, number] | null {
  if (!fullPathA || fullPathA.length < 2 || !fullPathB || fullPathB.length < 2) return null;
  const endA = segA.path[segA.path.length - 1];
  const startB = segB.path[0];
  if (haversineKm(endA, startB) <= TRANSFER_SNAP_THRESHOLD_KM) return null;

  let bestDist = Infinity;
  let bestI = -1;
  let bestJ = -1;
  for (let i = 0; i < fullPathA.length; i++) {
    for (let j = 0; j < fullPathB.length; j++) {
      const d = haversineKm(fullPathA[i], fullPathB[j]);
      if (d < bestDist) {
        bestDist = d;
        bestI = i;
        bestJ = j;
      }
    }
  }

  if (bestI === -1 || bestJ === -1 || bestDist > MAX_INTERSECTION_SEARCH_KM) {
    return null;
  }

  const joinCoord: [number, number] = [
    Number(((fullPathA[bestI][0] + fullPathB[bestJ][0]) / 2).toFixed(5)),
    Number(((fullPathA[bestI][1] + fullPathB[bestJ][1]) / 2).toFixed(5))
  ];

  const startIdxA = closestVertexIndex(fullPathA, segA.path[0]);
  const endIdxB = closestVertexIndex(fullPathB, segB.path[segB.path.length - 1]);

  const nextPathA = slicePolylineBetweenIndices(fullPathA, startIdxA, bestI);
  if (nextPathA.length >= 1) {
    nextPathA.push(joinCoord);
    segA.path = nextPathA.length >= 2 ? nextPathA : [segA.path[0], joinCoord];
    segA.stops = segA.stops.filter(
      (s) => isStopNearPath(s.coord, segA.path) && haversineKm(s.coord, joinCoord) > 0.2
    );
  }

  const nextPathB = slicePolylineBetweenIndices(fullPathB, bestJ, endIdxB);
  if (nextPathB.length >= 1) {
    nextPathB.unshift(joinCoord);
    segB.path = nextPathB.length >= 2 ? nextPathB : [joinCoord, segB.path[segB.path.length - 1]];
    segB.stops = segB.stops.filter(
      (s) => isStopNearPath(s.coord, segB.path) && haversineKm(s.coord, joinCoord) > 0.2
    );
  }

  return joinCoord;
}

function normalizeLookup(value: string): string {
  return value
    .toLowerCase()
    .replace(/chowrangi|chorangi|chourangi/g, 'chorangi')
    .replace(/[^a-z0-9]/g, '');
}

function findVerifiedStop(
  slugOrName: string | undefined,
  fallbackName: string,
  verifiedStops: VerifiedStopCoord[]
): VerifiedStopCoord | null {
  const candidates = [slugOrName, fallbackName].filter(Boolean) as string[];
  for (const c of candidates) {
    const slug = toStopSlug(c);
    const exact = verifiedStops.find((s) => s.slug === slug);
    if (exact) return exact;
  }
  const targetNorm = normalizeLookup(fallbackName);
  if (!targetNorm) return null;
  return (
    verifiedStops.find(
      (s) => normalizeLookup(s.name) === targetNorm || normalizeLookup(s.slug) === targetNorm
    ) ?? null
  );
}

function buildLegSegment(options: {
  route: { slug: string; code: string; category: string };
  boardAtName: string;
  boardAtSlug?: string;
  alightAtName: string;
  alightAtSlug?: string;
  datasetRoutes: MapDatasetRoute[];
  verifiedStops: VerifiedStopCoord[];
  fullStopsBySlug?: Record<string, RouteStop[]>;
}): { segment: JourneyMapSegment | null; startUr: string | null; endUr: string | null } {
  const {
    route,
    boardAtName,
    boardAtSlug,
    alightAtName,
    alightAtSlug,
    datasetRoutes,
    verifiedStops,
    fullStopsBySlug
  } = options;

  const mapRoute = findMapRouteForDetail(route, datasetRoutes);
  if (mapRoute && mapRoute.points.length >= 2) {
    const providedFullStops = fullStopsBySlug?.[route.slug];
    const fullStops: RouteStop[] =
      providedFullStops && providedFullStops.length >= 2
        ? providedFullStops
        : mapRoute.points.map((pt, idx) => ({
            stopId: pt.slug,
            name: pt.name,
            order: idx + 1
          }));

    const boardIdx = fullStops.findIndex(
      (s) =>
        (boardAtSlug &&
          (s.stopId === boardAtSlug || toStopSlug(s.name) === boardAtSlug)) ||
        normalizeLookup(s.name) === normalizeLookup(boardAtName) ||
        toStopSlug(s.name) === toStopSlug(boardAtName)
    );
    const alightIdx = fullStops.findIndex(
      (s) =>
        (alightAtSlug &&
          (s.stopId === alightAtSlug || toStopSlug(s.name) === alightAtSlug)) ||
        normalizeLookup(s.name) === normalizeLookup(alightAtName) ||
        toStopSlug(s.name) === toStopSlug(alightAtName)
    );

    if (boardIdx !== -1 && alightIdx !== -1 && boardIdx !== alightIdx) {
      const legStops =
        boardIdx < alightIdx
          ? fullStops.slice(boardIdx, alightIdx + 1)
          : fullStops.slice(alightIdx, boardIdx + 1).reverse();
      const sliced = buildSlicedRouteMap({
        mapRoute,
        fullStops,
        slicedStops: legStops,
        isSliced: legStops.length < fullStops.length
      });
      if (sliced && sliced.path.length >= 2) {
        const startMarker = sliced.stops.find((m) => m.kind === 'start');
        const endMarker = sliced.stops.find((m) => m.kind === 'end');
        const intermediateStops: JourneyMapStopPoint[] = sliced.stops
          .filter((m) => m.kind === 'intermediate')
          .map((m) => ({ name: m.name, nameUr: m.nameUr, coord: m.coord }));
        return {
          segment: {
            routeCode: route.code,
            category: route.category,
            color: sliced.routeColor || getFleetLineColor(route.category, route.code),
            path: sliced.path,
            stops: intermediateStops,
            isApproximate: sliced.hasEstimatedEndpoint,
            boardName: boardAtName,
            alightName: alightAtName
          },
          startUr: startMarker?.nameUr ?? null,
          endUr: endMarker?.nameUr ?? null
        };
      }
    }
  }

  // Honest fallback ONLY when both endpoints have verified coordinates in nearest-stops.json.
  // Never invent or guess coordinates or intermediate stops.
  const verifiedStart = findVerifiedStop(boardAtSlug, boardAtName, verifiedStops);
  const verifiedEnd = findVerifiedStop(alightAtSlug, alightAtName, verifiedStops);
  if (verifiedStart && verifiedEnd && verifiedStart.slug !== verifiedEnd.slug) {
    return {
      segment: {
        routeCode: route.code,
        category: route.category,
        color: getFleetLineColor(route.category, route.code),
        path: [verifiedStart.coord, verifiedEnd.coord],
        stops: [],
        isApproximate: true,
        boardName: boardAtName,
        alightName: alightAtName
      },
      startUr: verifiedStart.nameUr,
      endUr: verifiedEnd.nameUr
    };
  }

  return { segment: null, startUr: null, endUr: null };
}

export function buildJourneyMapData(
  option: UnifiedJourneyOption,
  datasetRoutes: MapDatasetRoute[],
  verifiedStops: VerifiedStopCoord[],
  fullStopsBySlug?: Record<string, RouteStop[]>
): JourneyMapData {
  const segments: JourneyMapSegment[] = [];
  const pins: JourneyMapPin[] = [];
  const unmappedCodes: string[] = [];

  if (option.kind === 'direct') {
    const { entry } = option;
    const { segment, startUr, endUr } = buildLegSegment({
      route: entry.route,
      boardAtName: entry.boardAt,
      boardAtSlug: entry.boardAtSlug,
      alightAtName: entry.alightAt,
      alightAtSlug: entry.alightAtSlug,
      datasetRoutes,
      verifiedStops,
      fullStopsBySlug
    });

    if (segment) {
      segments.push(segment);
      pins.push({
        name: entry.boardAt,
        nameUr: startUr,
        coord: segment.path[0],
        kind: 'start'
      });
      pins.push({
        name: entry.alightAt,
        nameUr: endUr,
        coord: segment.path[segment.path.length - 1],
        kind: 'end'
      });
    } else {
      unmappedCodes.push(entry.route.code);
    }

    return {
      segments,
      pins,
      unmappedCodes,
      hasApproximateSegment: segments.some((s) => s.isApproximate)
    };
  }

  const busLegs = option.journey.legs.filter((l) => l.type === 'bus');
  const fullPaths: ([number, number][] | null)[] = [];
  const segTransferPinIdx: number[] = [];

  busLegs.forEach((leg, idx) => {
    const mapRoute = findMapRouteForDetail(leg.route, datasetRoutes);
    const fullPath =
      mapRoute?.path && mapRoute.path.length >= 2
        ? mapRoute.path
        : mapRoute?.points.length && mapRoute.points.length >= 2
          ? mapRoute.points.map((p) => p.coord)
          : null;

    const { segment, startUr, endUr } = buildLegSegment({
      route: leg.route,
      boardAtName: leg.boardAt.name,
      boardAtSlug: leg.boardAt.slug,
      alightAtName: leg.alightAt.name,
      alightAtSlug: leg.alightAt.slug,
      datasetRoutes,
      verifiedStops,
      fullStopsBySlug
    });

    if (!segment) {
      unmappedCodes.push(leg.route.code);
      return;
    }

    segments.push(segment);
    fullPaths.push(fullPath);

    if (pins.length === 0) {
      pins.push({
        name: leg.boardAt.name,
        nameUr: startUr,
        coord: segment.path[0],
        kind: 'start'
      });
    }

    const isLast = idx === busLegs.length - 1;
    if (!isLast) {
      segTransferPinIdx.push(pins.length);
      pins.push({
        name: leg.alightAt.name,
        nameUr: endUr,
        coord: segment.path[segment.path.length - 1],
        kind: 'transfer'
      });
    } else {
      segTransferPinIdx.push(-1);
      pins.push({
        name: leg.alightAt.name,
        nameUr: endUr,
        coord: segment.path[segment.path.length - 1],
        kind: 'end'
      });
    }
  });

  // Snap consecutive transfer legs onto their real shared road intersection (0m gap!)
  for (let i = 0; i < segments.length - 1; i++) {
    const joinCoord = snapConsecutiveTransferJoin(
      segments[i],
      fullPaths[i],
      segments[i + 1],
      fullPaths[i + 1]
    );
    const pinIdx = segTransferPinIdx[i];
    if (joinCoord && pinIdx !== undefined && pinIdx >= 0 && pins[pinIdx]) {
      pins[pinIdx] = { ...pins[pinIdx], coord: joinCoord };
    }
  }

  // If a transfer leg failed after the first leg succeeded, make the last pin 'end'
  if (pins.length >= 2 && pins[pins.length - 1].kind !== 'end') {
    const lastSeg = segments[segments.length - 1];
    if (lastSeg) {
      pins[pins.length - 1] = {
        ...pins[pins.length - 1],
        kind: 'end'
      };
    }
  }

  return {
    segments,
    pins,
    unmappedCodes,
    hasApproximateSegment: segments.some((s) => s.isApproximate)
  };
}
