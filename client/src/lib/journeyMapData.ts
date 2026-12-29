import {
  buildSlicedRouteMap,
  findMapRouteForDetail,
  findMatchingDatasetPoint,
  projectOntoPath,
  slicePathByPositions,
  type MapDatasetPoint,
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
  unverified?: boolean;
  approximate?: boolean;
}

export interface JourneyUnverifiedLink {
  from: [number, number];
  to: [number, number];
  color: string;
  routeCode: string;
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
  /** True when `path` is a direct stop-to-stop unverified fallback (render dashed, never solid). */
  isUnverifiedDirect?: boolean;
  /** Dashed unverified connector(s) when the road path does not reach a trusted boarding/alighting pin. */
  unverifiedLinks: JourneyUnverifiedLink[];
}

export interface JourneyMapPin {
  name: string;
  nameUr: string | null;
  coord: [number, number];
  kind: 'start' | 'transfer' | 'end';
  approximate?: boolean;
}

export interface JourneyMapData {
  segments: JourneyMapSegment[];
  pins: JourneyMapPin[];
  unmappedCodes: string[];
  hasApproximateSegment: boolean;
  hasUnverifiedLink: boolean;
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
const ROAD_REACH_THRESHOLD_KM = 0.35;
const MIN_SOLID_ROAD_SPAN_KM = 0.08;
const MAX_INTERMEDIATE_STOP_DIST_KM = 1.3;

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

function polylineLengthKm(coords: [number, number][]): number {
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    total += haversineKm(coords[i - 1], coords[i]);
  }
  return total;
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
 * for the same transfer stop (only when neither leg has a trusted-coord unverified link),
 * snap both legs cleanly onto their real road intersection so transfer lines stay
 * visually connected with zero gap.
 */
function snapConsecutiveTransferJoin(
  segA: JourneyMapSegment,
  fullPathA: [number, number][] | null,
  segB: JourneyMapSegment,
  fullPathB: [number, number][] | null
): [number, number] | null {
  if (segA.isUnverifiedDirect || segB.isUnverifiedDirect) return null;
  if (!fullPathA || fullPathA.length < 2 || !fullPathB || fullPathB.length < 2) return null;
  if (segA.path.length < 2 || segB.path.length < 2) return null;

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

interface ResolvedLegEndpoint {
  roadPos: number;
  roadCoord: [number, number];
  pinCoord: [number, number];
  nameUr: string | null;
  needsUnverifiedLink: boolean;
  isEstimated: boolean;
  approximate: boolean;
}

function matchDatasetPointBySlugOrName(
  slug: string | undefined,
  name: string,
  points: MapDatasetPoint[]
): MapDatasetPoint | null {
  if (slug) {
    const bySlug = points.find((p) => p.slug === slug);
    if (bySlug) return bySlug;
  }
  return findMatchingDatasetPoint(name, points);
}

/**
 * Resolves a boarding or alighting endpoint against a route's road polyline:
 * 1. If the route has a verified point for this stop reachable by the road path,
 *    snap cleanly to that road point.
 * 2. Otherwise, if a trusted global coordinate exists in `verifiedStops`, NEVER
 *    interpolate — place the pin at the trusted global coordinate (or on-road if
 *    the path reaches within `ROAD_REACH_THRESHOLD_KM`) and flag an unverified
 *    dashed link when the road path does not reach it.
 * 3. Only when no trusted global coordinate exists, return null so the caller can
 *    fall back to corridor interpolation.
 */
function resolveEndpointWithoutInterpolation(options: {
  stopSlug?: string;
  stopName: string;
  mapRoute: MapDatasetRoute;
  rawPath: [number, number][];
  verifiedStop: VerifiedStopCoord | null;
}): ResolvedLegEndpoint | null {
  const { stopSlug, stopName, mapRoute, rawPath, verifiedStop } = options;
  const matchedPt = matchDatasetPointBySlugOrName(stopSlug, stopName, mapRoute.points);

  if (matchedPt && !matchedPt.unverified) {
    const proj = projectOntoPath(matchedPt.coord, rawPath);
    const distKm = haversineKm(matchedPt.coord, proj.coord);
    if (distKm <= ROAD_REACH_THRESHOLD_KM) {
      const isApprox = Boolean(matchedPt.approximate);
      return {
        roadPos: proj.pos,
        roadCoord: proj.coord,
        pinCoord: proj.coord,
        nameUr: matchedPt.nameUr ?? verifiedStop?.nameUr ?? null,
        needsUnverifiedLink: false,
        isEstimated: isApprox,
        approximate: isApprox
      };
    }
  }

  if (verifiedStop) {
    const proj = projectOntoPath(verifiedStop.coord, rawPath);
    const distKm = haversineKm(verifiedStop.coord, proj.coord);
    const pathReachesStop = distKm <= ROAD_REACH_THRESHOLD_KM;
    return {
      roadPos: proj.pos,
      roadCoord: proj.coord,
      pinCoord: pathReachesStop ? proj.coord : verifiedStop.coord,
      nameUr: matchedPt?.nameUr ?? verifiedStop.nameUr,
      needsUnverifiedLink: !pathReachesStop,
      isEstimated: !pathReachesStop,
      approximate: false
    };
  }

  return null;
}

interface BuiltLegResult {
  segment: JourneyMapSegment | null;
  startUr: string | null;
  endUr: string | null;
  boardPinCoord: [number, number] | null;
  alightPinCoord: [number, number] | null;
  boardApproximate: boolean;
  alightApproximate: boolean;
  boardHasUnverifiedLink: boolean;
  alightHasUnverifiedLink: boolean;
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
}): BuiltLegResult {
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

  const verifiedStart = findVerifiedStop(boardAtSlug, boardAtName, verifiedStops);
  const verifiedEnd = findVerifiedStop(alightAtSlug, alightAtName, verifiedStops);
  const mapRoute = findMapRouteForDetail(route, datasetRoutes);
  const routeColor = getFleetLineColor(route.category, route.code);

  if (mapRoute && mapRoute.points.length >= 2) {
    const rawPath =
      mapRoute.path && mapRoute.path.length >= 2
        ? mapRoute.path
        : mapRoute.points.map((p) => p.coord);

    const resolvedStart =
      rawPath.length >= 2
        ? resolveEndpointWithoutInterpolation({
            stopSlug: boardAtSlug,
            stopName: boardAtName,
            mapRoute,
            rawPath,
            verifiedStop: verifiedStart
          })
        : null;
    const resolvedEnd =
      rawPath.length >= 2
        ? resolveEndpointWithoutInterpolation({
            stopSlug: alightAtSlug,
            stopName: alightAtName,
            mapRoute,
            rawPath,
            verifiedStop: verifiedEnd
          })
        : null;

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
        (boardAtSlug && (s.stopId === boardAtSlug || toStopSlug(s.name) === boardAtSlug)) ||
        normalizeLookup(s.name) === normalizeLookup(boardAtName) ||
        toStopSlug(s.name) === toStopSlug(boardAtName)
    );
    const alightIdx = fullStops.findIndex(
      (s) =>
        (alightAtSlug && (s.stopId === alightAtSlug || toStopSlug(s.name) === alightAtSlug)) ||
        normalizeLookup(s.name) === normalizeLookup(alightAtName) ||
        toStopSlug(s.name) === toStopSlug(alightAtName)
    );

    const legStops =
      boardIdx !== -1 && alightIdx !== -1 && boardIdx !== alightIdx
        ? boardIdx < alightIdx
          ? fullStops.slice(boardIdx, alightIdx + 1)
          : fullStops.slice(alightIdx, boardIdx + 1).reverse()
        : null;

    // Fast path: neither endpoint needs an unverified trusted-coord link and both
    // are either verified on-route points or lack global trusted coordinates.
    const needsTrustedOverride = Boolean(
      resolvedStart?.needsUnverifiedLink ||
        resolvedEnd?.needsUnverifiedLink ||
        (resolvedStart && !matchDatasetPointBySlugOrName(boardAtSlug, boardAtName, mapRoute.points)) ||
        (resolvedEnd && !matchDatasetPointBySlugOrName(alightAtSlug, alightAtName, mapRoute.points))
    );

    if (!needsTrustedOverride && legStops) {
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
          .map((m) => ({
            name: m.name,
            nameUr: m.nameUr,
            coord: m.coord,
            ...(m.unverified ? { unverified: true } : {}),
            ...(m.approximate ? { approximate: true } : {})
          }));
        const segColor = sliced.routeColor || routeColor;
        return {
          segment: {
            routeCode: route.code,
            category: route.category,
            color: segColor,
            path: sliced.path,
            stops: intermediateStops,
            isApproximate: sliced.hasEstimatedEndpoint,
            boardName: boardAtName,
            alightName: alightAtName,
            unverifiedLinks: []
          },
          startUr: startMarker?.nameUr ?? verifiedStart?.nameUr ?? null,
          endUr: endMarker?.nameUr ?? verifiedEnd?.nameUr ?? null,
          boardPinCoord: sliced.path[0],
          alightPinCoord: sliced.path[sliced.path.length - 1],
          boardApproximate: Boolean(startMarker?.approximate),
          alightApproximate: Boolean(endMarker?.approximate),
          boardHasUnverifiedLink: false,
          alightHasUnverifiedLink: false
        };
      }
    }

    // Trusted-endpoint override path: at least one endpoint has a trusted global
    // coordinate that is missing from route.points (or unverified/off-road).
    // Never interpolate that endpoint; slice the solid road only where the route
    // actually runs and add dashed unverified link(s) to any unreached trusted pin.
    if (rawPath.length >= 2 && (resolvedStart || resolvedEnd)) {
      let startEp = resolvedStart;
      let endEp = resolvedEnd;

      // If one endpoint has no trusted global coordinate (e.g. unresolved stop),
      // use buildSlicedRouteMap ONLY for that unverified endpoint.
      if ((!startEp || !endEp) && legStops) {
        const sliced = buildSlicedRouteMap({
          mapRoute,
          fullStops,
          slicedStops: legStops,
          isSliced: legStops.length < fullStops.length
        });
        if (sliced && sliced.path.length >= 2) {
          if (!startEp) {
            const p = projectOntoPath(sliced.path[0], rawPath);
            startEp = {
              roadPos: p.pos,
              roadCoord: sliced.path[0],
              pinCoord: sliced.path[0],
              nameUr: sliced.stops.find((m) => m.kind === 'start')?.nameUr ?? null,
              needsUnverifiedLink: false,
              isEstimated: true,
              approximate: true
            };
          }
          if (!endEp) {
            const lastCoord = sliced.path[sliced.path.length - 1];
            const p = projectOntoPath(lastCoord, rawPath);
            endEp = {
              roadPos: p.pos,
              roadCoord: lastCoord,
              pinCoord: lastCoord,
              nameUr: sliced.stops.find((m) => m.kind === 'end')?.nameUr ?? null,
              needsUnverifiedLink: false,
              isEstimated: true,
              approximate: true
            };
          }
        }
      }

      if (startEp && endEp) {
        const segColor = routeColor;
        const segmentPath = slicePathByPositions(rawPath, startEp.roadPos, endEp.roadPos);
        const roadSpanKm = segmentPath.length >= 2 ? polylineLengthKm(segmentPath) : 0;

        if (
          segmentPath.length < 2 ||
          ((startEp.needsUnverifiedLink || endEp.needsUnverifiedLink) &&
            roadSpanKm < MIN_SOLID_ROAD_SPAN_KM)
        ) {
          return {
            segment: {
              routeCode: route.code,
              category: route.category,
              color: segColor,
              path: [startEp.pinCoord, endEp.pinCoord],
              stops: [],
              isApproximate: true,
              isUnverifiedDirect: true,
              boardName: boardAtName,
              alightName: alightAtName,
              unverifiedLinks: [
                {
                  from: startEp.pinCoord,
                  to: endEp.pinCoord,
                  color: segColor,
                  routeCode: route.code
                }
              ]
            },
            startUr: startEp.nameUr,
            endUr: endEp.nameUr,
            boardPinCoord: startEp.pinCoord,
            alightPinCoord: endEp.pinCoord,
            boardApproximate: startEp.approximate,
            alightApproximate: endEp.approximate,
            boardHasUnverifiedLink: true,
            alightHasUnverifiedLink: true
          };
        }

        const unverifiedLinks: JourneyUnverifiedLink[] = [];
        if (startEp.needsUnverifiedLink) {
          unverifiedLinks.push({
            from: startEp.pinCoord,
            to: segmentPath[0],
            color: segColor,
            routeCode: route.code
          });
        }
        if (endEp.needsUnverifiedLink) {
          unverifiedLinks.push({
            from: segmentPath[segmentPath.length - 1],
            to: endEp.pinCoord,
            color: segColor,
            routeCode: route.code
          });
        }

        const intermediateStops: JourneyMapStopPoint[] = [];
        const lowPos = Math.min(startEp.roadPos, endEp.roadPos);
        const highPos = Math.max(startEp.roadPos, endEp.roadPos);
        const seenSlugs = new Set<string>([
          toStopSlug(boardAtSlug || boardAtName),
          toStopSlug(alightAtSlug || alightAtName)
        ]);

        const candidatePoints: MapDatasetPoint[] = legStops
          ? legStops
              .slice(1, -1)
              .map((s) => findMatchingDatasetPoint(s.name, mapRoute.points))
              .filter((p): p is MapDatasetPoint => p !== null)
          : mapRoute.points;

        for (const pt of candidatePoints) {
          if (seenSlugs.has(pt.slug)) continue;
          const fullProj = projectOntoPath(pt.coord, rawPath);
          if (fullProj.pos <= lowPos + 0.01 || fullProj.pos >= highPos - 0.01) continue;
          const segProj = projectOntoPath(pt.coord, segmentPath);
          if (haversineKm(pt.coord, segProj.coord) <= MAX_INTERMEDIATE_STOP_DIST_KM) {
            seenSlugs.add(pt.slug);
            intermediateStops.push({
              name: pt.name,
              nameUr: pt.nameUr,
              coord: segProj.coord,
              ...(pt.unverified ? { unverified: true } : {}),
              ...(pt.approximate ? { approximate: true } : {})
            });
          }
        }

        return {
          segment: {
            routeCode: route.code,
            category: route.category,
            color: segColor,
            path: segmentPath,
            stops: intermediateStops,
            isApproximate:
              startEp.isEstimated || endEp.isEstimated || unverifiedLinks.length > 0,
            boardName: boardAtName,
            alightName: alightAtName,
            unverifiedLinks
          },
          startUr: startEp.nameUr,
          endUr: endEp.nameUr,
          boardPinCoord: startEp.pinCoord,
          alightPinCoord: endEp.pinCoord,
          boardApproximate: startEp.approximate,
          alightApproximate: endEp.approximate,
          boardHasUnverifiedLink: startEp.needsUnverifiedLink,
          alightHasUnverifiedLink: endEp.needsUnverifiedLink
        };
      }
    }
  }

  // Honest unverified dashed fallback ONLY when both endpoints have trusted global coordinates.
  // Never invent or guess coordinates, and never render an unverified link as a solid road.
  if (verifiedStart && verifiedEnd && verifiedStart.slug !== verifiedEnd.slug) {
    return {
      segment: {
        routeCode: route.code,
        category: route.category,
        color: routeColor,
        path: [verifiedStart.coord, verifiedEnd.coord],
        stops: [],
        isApproximate: true,
        isUnverifiedDirect: true,
        boardName: boardAtName,
        alightName: alightAtName,
        unverifiedLinks: [
          {
            from: verifiedStart.coord,
            to: verifiedEnd.coord,
            color: routeColor,
            routeCode: route.code
          }
        ]
      },
      startUr: verifiedStart.nameUr,
      endUr: verifiedEnd.nameUr,
      boardPinCoord: verifiedStart.coord,
      alightPinCoord: verifiedEnd.coord,
      boardApproximate: false,
      alightApproximate: false,
      boardHasUnverifiedLink: true,
      alightHasUnverifiedLink: true
    };
  }

  return {
    segment: null,
    startUr: null,
    endUr: null,
    boardPinCoord: null,
    alightPinCoord: null,
    boardApproximate: false,
    alightApproximate: false,
    boardHasUnverifiedLink: false,
    alightHasUnverifiedLink: false
  };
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
    const built = buildLegSegment({
      route: entry.route,
      boardAtName: entry.boardAt,
      boardAtSlug: entry.boardAtSlug,
      alightAtName: entry.alightAt,
      alightAtSlug: entry.alightAtSlug,
      datasetRoutes,
      verifiedStops,
      fullStopsBySlug
    });

    if (built.segment && built.boardPinCoord && built.alightPinCoord) {
      segments.push(built.segment);
      pins.push({
        name: entry.boardAt,
        nameUr: built.startUr,
        coord: built.boardPinCoord,
        kind: 'start',
        ...(built.boardApproximate ? { approximate: true } : {})
      });
      pins.push({
        name: entry.alightAt,
        nameUr: built.endUr,
        coord: built.alightPinCoord,
        kind: 'end',
        ...(built.alightApproximate ? { approximate: true } : {})
      });
    } else {
      unmappedCodes.push(entry.route.code);
    }

    return {
      segments,
      pins,
      unmappedCodes,
      hasApproximateSegment: segments.some((s) => s.isApproximate),
      hasUnverifiedLink: segments.some(
        (s) => Boolean(s.isUnverifiedDirect) || s.unverifiedLinks.length > 0
      )
    };
  }

  const busLegs = option.journey.legs.filter((l) => l.type === 'bus');
  const fullPaths: ([number, number][] | null)[] = [];
  const builtMeta: { boardHasUnverifiedLink: boolean; alightHasUnverifiedLink: boolean }[] = [];
  const segTransferPinIdx: number[] = [];

  busLegs.forEach((leg, idx) => {
    const mapRoute = findMapRouteForDetail(leg.route, datasetRoutes);
    const fullPath =
      mapRoute?.path && mapRoute.path.length >= 2
        ? mapRoute.path
        : mapRoute?.points.length && mapRoute.points.length >= 2
          ? mapRoute.points.map((p) => p.coord)
          : null;

    const built = buildLegSegment({
      route: leg.route,
      boardAtName: leg.boardAt.name,
      boardAtSlug: leg.boardAt.slug,
      alightAtName: leg.alightAt.name,
      alightAtSlug: leg.alightAt.slug,
      datasetRoutes,
      verifiedStops,
      fullStopsBySlug
    });

    if (!built.segment || !built.boardPinCoord || !built.alightPinCoord) {
      unmappedCodes.push(leg.route.code);
      return;
    }

    segments.push(built.segment);
    fullPaths.push(fullPath);
    builtMeta.push({
      boardHasUnverifiedLink: built.boardHasUnverifiedLink,
      alightHasUnverifiedLink: built.alightHasUnverifiedLink
    });

    if (pins.length === 0) {
      pins.push({
        name: leg.boardAt.name,
        nameUr: built.startUr,
        coord: built.boardPinCoord,
        kind: 'start',
        ...(built.boardApproximate ? { approximate: true } : {})
      });
    }

    const isLast = idx === busLegs.length - 1;
    if (!isLast) {
      segTransferPinIdx.push(pins.length);
      pins.push({
        name: leg.alightAt.name,
        nameUr: built.endUr,
        coord: built.alightPinCoord,
        kind: 'transfer',
        ...(built.alightApproximate ? { approximate: true } : {})
      });
    } else {
      segTransferPinIdx.push(-1);
      pins.push({
        name: leg.alightAt.name,
        nameUr: built.endUr,
        coord: built.alightPinCoord,
        kind: 'end',
        ...(built.alightApproximate ? { approximate: true } : {})
      });
    }
  });

  // Snap consecutive interpolated transfer legs onto their real shared road intersection (0m gap!)
  // only when neither leg anchors that transfer stop via a trusted global unverified link.
  for (let i = 0; i < segments.length - 1; i++) {
    if (builtMeta[i]?.alightHasUnverifiedLink || builtMeta[i + 1]?.boardHasUnverifiedLink) {
      continue;
    }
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
    hasApproximateSegment: segments.some((s) => s.isApproximate),
    hasUnverifiedLink: segments.some(
      (s) => Boolean(s.isUnverifiedDirect) || s.unverifiedLinks.length > 0
    )
  };
}
