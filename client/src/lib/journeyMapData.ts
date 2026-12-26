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
  busLegs.forEach((leg, idx) => {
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
      pins.push({
        name: leg.alightAt.name,
        nameUr: endUr,
        coord: segment.path[segment.path.length - 1],
        kind: 'transfer'
      });
    } else {
      pins.push({
        name: leg.alightAt.name,
        nameUr: endUr,
        coord: segment.path[segment.path.length - 1],
        kind: 'end'
      });
    }
  });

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
