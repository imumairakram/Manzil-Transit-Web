import {
  buildSlicedRouteMap,
  findMapRouteForDetail,
  findMatchingDatasetPoint,
  projectOntoPath,
  projectOntoPathRange,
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

export interface JourneyWalkLink {
  from: [number, number];
  to: [number, number];
  fromName: string;
  toName: string;
  walkDistance?: string;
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
  /** True when the route's road path failed reliability audit (render dashed as "unverified"). */
  isUnverifiedPath?: boolean;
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
  walkLinks: JourneyWalkLink[];
  unmappedCodes: string[];
  /** Names of transfer stops lacking trusted coordinates (no interpolated pin placed). */
  unverifiedTransferNames: string[];
  /** Names of any boarding/alighting stops lacking verified coordinates (no interpolated pin placed). */
  unverifiedStopNames: string[];
  hasApproximateSegment: boolean;
  hasUnverifiedLink: boolean;
  /** True when any segment's route path is unreliable and rendered dashed as "unverified". */
  hasUnverifiedPath: boolean;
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
 * 3. Only when no trusted global coordinate exists, return null.
 */
function resolveEndpointWithoutInterpolation(options: {
  stopSlug?: string;
  stopName: string;
  mapRoute: MapDatasetRoute;
  rawPath: [number, number][];
  verifiedStop: VerifiedStopCoord | null;
  requireTrustedForTransfer?: boolean;
  range?: [number, number];
}): ResolvedLegEndpoint | null {
  const {
    stopSlug,
    stopName,
    mapRoute,
    rawPath,
    verifiedStop,
    requireTrustedForTransfer = false,
    range
  } = options;
  const project = (coord: [number, number]) =>
    range
      ? projectOntoPathRange(coord, rawPath, range[0], range[1])
      : projectOntoPath(coord, rawPath);
  const matchedPt = matchDatasetPointBySlugOrName(stopSlug, stopName, mapRoute.points);

  // For transfer endpoints, require a trusted global coordinate (verifiedStop).
  // Never trust unverified/interpolated points.
  if (matchedPt && !matchedPt.unverified && (!requireTrustedForTransfer || Boolean(verifiedStop))) {
    const proj = project(matchedPt.coord);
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
    const proj = project(verifiedStop.coord);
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

/**
 * Finds the nearest verified stop strictly inside a leg's stop slice so a leg with an
 * unverified endpoint stops cleanly at its nearest verified stop strictly between
 * boarding and alighting instead of interpolating a marker or extending beyond the leg.
 */
function findNearestVerifiedStopInLeg(
  legStops: RouteStop[],
  fromEnd: 'start' | 'end',
  mapRoute: MapDatasetRoute,
  rawPath: [number, number][],
  verifiedStops: VerifiedStopCoord[],
  requireTrustedGlobal = false
): ResolvedLegEndpoint | null {
  const startIdx = fromEnd === 'start' ? 1 : legStops.length - 2;
  const endIdx = fromEnd === 'start' ? legStops.length - 1 : 0;
  const step = fromEnd === 'start' ? 1 : -1;

  for (let i = startIdx; fromEnd === 'start' ? i <= endIdx : i >= endIdx; i += step) {
    const st = legStops[i];
    const slug = toStopSlug(st.name);
    const v = findVerifiedStop(slug, st.name, verifiedStops);
    if (requireTrustedGlobal && !v) continue;
    const ep = resolveEndpointWithoutInterpolation({
      stopSlug: v?.slug || slug,
      stopName: st.name,
      mapRoute,
      rawPath,
      verifiedStop: v,
      requireTrustedForTransfer: requireTrustedGlobal
    });
    if (ep) return ep;
  }
  return null;
}

function inferLegDirection(
  legStops: RouteStop[],
  mapRoute: MapDatasetRoute,
  rawPath: [number, number][],
  verifiedStops: VerifiedStopCoord[]
): 1 | -1 {
  const positions: number[] = [];
  for (const st of legStops) {
    const slug = toStopSlug(st.name);
    const v = findVerifiedStop(slug, st.name, verifiedStops);
    const ep = resolveEndpointWithoutInterpolation({
      stopSlug: v?.slug || slug,
      stopName: st.name,
      mapRoute,
      rawPath,
      verifiedStop: v
    });
    if (ep) positions.push(ep.roadPos);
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
  boardIsUnverifiedTransfer: boolean;
  alightIsUnverifiedTransfer: boolean;
  boardIsUnverifiedStop: boolean;
  alightIsUnverifiedStop: boolean;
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
  isTransferBoard?: boolean;
  isTransferAlight?: boolean;
}): BuiltLegResult {
  const {
    route,
    boardAtName,
    boardAtSlug,
    alightAtName,
    alightAtSlug,
    datasetRoutes,
    verifiedStops,
    fullStopsBySlug,
    isTransferBoard = false,
    isTransferAlight = false
  } = options;

  const verifiedStart = findVerifiedStop(boardAtSlug, boardAtName, verifiedStops);
  const verifiedEnd = findVerifiedStop(alightAtSlug, alightAtName, verifiedStops);
  const boardIsUnverifiedTransfer = isTransferBoard && !verifiedStart;
  const alightIsUnverifiedTransfer = isTransferAlight && !verifiedEnd;

  const mapRoute = findMapRouteForDetail(route, datasetRoutes);
  const routeColor = getFleetLineColor(route.category, route.code);

  if (mapRoute && mapRoute.points.length >= 2) {
    const isUnverifiedPath = Boolean(mapRoute.unverifiedPath);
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
            verifiedStop: verifiedStart,
            requireTrustedForTransfer: isTransferBoard
          })
        : null;
    const resolvedEnd =
      rawPath.length >= 2
        ? resolveEndpointWithoutInterpolation({
            stopSlug: alightAtSlug,
            stopName: alightAtName,
            mapRoute,
            rawPath,
            verifiedStop: verifiedEnd,
            requireTrustedForTransfer: isTransferAlight
          })
        : null;

    const boardIsUnverifiedStop = boardIsUnverifiedTransfer || !resolvedStart;
    const alightIsUnverifiedStop = alightIsUnverifiedTransfer || !resolvedEnd;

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

    // Fast path: both endpoints resolved cleanly on the route dataset with no unverified links
    const needsCustomSlice = Boolean(
      boardIsUnverifiedStop ||
        alightIsUnverifiedStop ||
        resolvedStart?.needsUnverifiedLink ||
        resolvedEnd?.needsUnverifiedLink ||
        (resolvedStart &&
          !matchDatasetPointBySlugOrName(boardAtSlug, boardAtName, mapRoute.points)) ||
        (resolvedEnd &&
          !matchDatasetPointBySlugOrName(alightAtSlug, alightAtName, mapRoute.points))
    );

    if (!needsCustomSlice && legStops) {
      const sliced = buildSlicedRouteMap({
        mapRoute,
        fullStops,
        slicedStops: legStops,
        isSliced: true,
        verifiedStops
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
            ...(isUnverifiedPath ? { isUnverifiedPath: true } : {}),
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
          alightHasUnverifiedLink: false,
          boardIsUnverifiedTransfer: false,
          alightIsUnverifiedTransfer: false,
          boardIsUnverifiedStop: false,
          alightIsUnverifiedStop: false
        };
      }
    }

    // Verified-endpoint path:
    // - NEVER interpolate ANY stop marker (start, transfer, or destination).
    // - Clamp any unverified endpoint strictly to the nearest verified stop INSIDE `legStops`.
    // - Always slice strictly from boarding to alighting (never beyond).
    if (rawPath.length >= 2) {
      let startEp = resolvedStart;
      let endEp = resolvedEnd;

      if (!startEp && legStops && legStops.length >= 2) {
        startEp = findNearestVerifiedStopInLeg(
          legStops,
          'start',
          mapRoute,
          rawPath,
          verifiedStops,
          isTransferBoard
        );
      }
      if (!endEp && legStops && legStops.length >= 2) {
        endEp = findNearestVerifiedStopInLeg(
          legStops,
          'end',
          mapRoute,
          rawPath,
          verifiedStops,
          isTransferAlight
        );
      }

      // Monotonic guard: prevent backtracking routes from slicing backwards beyond boarding/alighting
      if (startEp && endEp && legStops && legStops.length >= 2) {
        const dir = inferLegDirection(legStops, mapRoute, rawPath, verifiedStops);
        const pathMax = rawPath.length - 1;
        if (dir === 1 && endEp.roadPos < startEp.roadPos && !alightIsUnverifiedStop) {
          const retry = resolveEndpointWithoutInterpolation({
            stopSlug: alightAtSlug,
            stopName: alightAtName,
            mapRoute,
            rawPath,
            verifiedStop: verifiedEnd,
            requireTrustedForTransfer: isTransferAlight,
            range: [startEp.roadPos, pathMax]
          });
          if (retry && retry.roadPos >= startEp.roadPos) endEp = retry;
        } else if (dir === -1 && endEp.roadPos > startEp.roadPos && !alightIsUnverifiedStop) {
          const retry = resolveEndpointWithoutInterpolation({
            stopSlug: alightAtSlug,
            stopName: alightAtName,
            mapRoute,
            rawPath,
            verifiedStop: verifiedEnd,
            requireTrustedForTransfer: isTransferAlight,
            range: [0, startEp.roadPos]
          });
          if (retry && retry.roadPos <= startEp.roadPos) endEp = retry;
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
          // Never draw a straight unverified direct line to an unverified stop
          if (boardIsUnverifiedStop || alightIsUnverifiedStop) {
            return {
              segment: null,
              startUr: startEp.nameUr,
              endUr: endEp.nameUr,
              boardPinCoord: boardIsUnverifiedStop ? null : startEp.pinCoord,
              alightPinCoord: alightIsUnverifiedStop ? null : endEp.pinCoord,
              boardApproximate: startEp.approximate,
              alightApproximate: endEp.approximate,
              boardHasUnverifiedLink: false,
              alightHasUnverifiedLink: false,
              boardIsUnverifiedTransfer,
              alightIsUnverifiedTransfer,
              boardIsUnverifiedStop,
              alightIsUnverifiedStop
            };
          }

          return {
            segment: {
              routeCode: route.code,
              category: route.category,
              color: segColor,
              path: [startEp.pinCoord, endEp.pinCoord],
              stops: [],
              isApproximate: true,
              ...(isUnverifiedPath ? { isUnverifiedPath: true } : {}),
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
            alightHasUnverifiedLink: true,
            boardIsUnverifiedTransfer,
            alightIsUnverifiedTransfer,
            boardIsUnverifiedStop,
            alightIsUnverifiedStop
          };
        }

        const unverifiedLinks: JourneyUnverifiedLink[] = [];
        if (startEp.needsUnverifiedLink && !boardIsUnverifiedStop) {
          unverifiedLinks.push({
            from: startEp.pinCoord,
            to: segmentPath[0],
            color: segColor,
            routeCode: route.code
          });
        }
        if (endEp.needsUnverifiedLink && !alightIsUnverifiedStop) {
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
              startEp.isEstimated ||
              endEp.isEstimated ||
              unverifiedLinks.length > 0 ||
              boardIsUnverifiedStop ||
              alightIsUnverifiedStop,
            ...(isUnverifiedPath ? { isUnverifiedPath: true } : {}),
            boardName: boardAtName,
            alightName: alightAtName,
            unverifiedLinks
          },
          startUr: startEp.nameUr,
          endUr: endEp.nameUr,
          boardPinCoord: boardIsUnverifiedStop ? null : startEp.pinCoord,
          alightPinCoord: alightIsUnverifiedStop ? null : endEp.pinCoord,
          boardApproximate: startEp.approximate,
          alightApproximate: endEp.approximate,
          boardHasUnverifiedLink: startEp.needsUnverifiedLink,
          alightHasUnverifiedLink: endEp.needsUnverifiedLink,
          boardIsUnverifiedTransfer,
          alightIsUnverifiedTransfer,
          boardIsUnverifiedStop,
          alightIsUnverifiedStop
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
      alightHasUnverifiedLink: true,
      boardIsUnverifiedTransfer: false,
      alightIsUnverifiedTransfer: false,
      boardIsUnverifiedStop: false,
      alightIsUnverifiedStop: false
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
    alightHasUnverifiedLink: false,
    boardIsUnverifiedTransfer,
    alightIsUnverifiedTransfer,
    boardIsUnverifiedStop: !verifiedStart,
    alightIsUnverifiedStop: !verifiedEnd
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
  const walkLinks: JourneyWalkLink[] = [];
  const unmappedCodes: string[] = [];
  const unverifiedTransferSet = new Set<string>();
  const unverifiedStopSet = new Set<string>();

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

    if (built.boardIsUnverifiedStop) unverifiedStopSet.add(entry.boardAt);
    if (built.alightIsUnverifiedStop) unverifiedStopSet.add(entry.alightAt);

    if (built.segment) {
      segments.push(built.segment);
      if (built.boardPinCoord) {
        pins.push({
          name: entry.boardAt,
          nameUr: built.startUr,
          coord: built.boardPinCoord,
          kind: 'start',
          ...(built.boardApproximate ? { approximate: true } : {})
        });
      }
      if (built.alightPinCoord) {
        pins.push({
          name: entry.alightAt,
          nameUr: built.endUr,
          coord: built.alightPinCoord,
          kind: 'end',
          ...(built.alightApproximate ? { approximate: true } : {})
        });
      }
    } else {
      unmappedCodes.push(entry.route.code);
    }

    return {
      segments,
      pins,
      walkLinks,
      unmappedCodes,
      unverifiedTransferNames: [],
      unverifiedStopNames: Array.from(unverifiedStopSet),
      hasApproximateSegment: segments.some((s) => s.isApproximate),
      hasUnverifiedLink: segments.some(
        (s) => Boolean(s.isUnverifiedDirect) || s.unverifiedLinks.length > 0
      ),
      hasUnverifiedPath: segments.some((s) => Boolean(s.isUnverifiedPath))
    };
  }

  const allLegs = option.journey.legs;
  const busEntries: { leg: Extract<(typeof allLegs)[number], { type: 'bus' }>; rawIdx: number }[] =
    [];
  allLegs.forEach((leg, rawIdx) => {
    if (leg.type === 'bus') busEntries.push({ leg, rawIdx });
  });

  const builtByBusIdx: BuiltLegResult[] = [];

  busEntries.forEach(({ leg }, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === busEntries.length - 1;

    const built = buildLegSegment({
      route: leg.route,
      boardAtName: leg.boardAt.name,
      boardAtSlug: leg.boardAt.slug,
      alightAtName: leg.alightAt.name,
      alightAtSlug: leg.alightAt.slug,
      datasetRoutes,
      verifiedStops,
      fullStopsBySlug,
      isTransferBoard: !isFirst,
      isTransferAlight: !isLast
    });

    builtByBusIdx.push(built);

    if (built.boardIsUnverifiedTransfer) {
      unverifiedTransferSet.add(leg.boardAt.name);
    } else if (isFirst && built.boardIsUnverifiedStop) {
      unverifiedStopSet.add(leg.boardAt.name);
    }
    if (built.alightIsUnverifiedTransfer) {
      unverifiedTransferSet.add(leg.alightAt.name);
    } else if (isLast && built.alightIsUnverifiedStop) {
      unverifiedStopSet.add(leg.alightAt.name);
    }

    if (!built.segment) {
      if (!built.boardIsUnverifiedStop && !built.alightIsUnverifiedStop) {
        unmappedCodes.push(leg.route.code);
      }
    } else {
      segments.push(built.segment);
    }

    // Start pin (origin of journey)
    if (isFirst && built.boardPinCoord) {
      pins.push({
        name: leg.boardAt.name,
        nameUr: built.startUr,
        coord: built.boardPinCoord,
        kind: 'start',
        ...(built.boardApproximate ? { approximate: true } : {})
      });
    }

    // Transfer pin: NEVER interpolate a transfer marker!
    // Place a transfer pin ONLY when the transfer stop has a trusted coordinate.
    if (!isLast) {
      if (built.segment && !built.alightIsUnverifiedTransfer && built.alightPinCoord) {
        pins.push({
          name: leg.alightAt.name,
          nameUr: built.endUr,
          coord: built.alightPinCoord,
          kind: 'transfer',
          ...(built.alightApproximate ? { approximate: true } : {})
        });
      }
    } else if (built.alightPinCoord) {
      pins.push({
        name: leg.alightAt.name,
        nameUr: built.endUr,
        coord: built.alightPinCoord,
        kind: 'end',
        ...(built.alightApproximate ? { approximate: true } : {})
      });
    }
  });

  // Add dotted walking transfer connectors between consecutive bus legs joined by a walk leg
  // (never snap/drag route polylines onto arbitrary crossings).
  for (let i = 0; i < busEntries.length - 1; i++) {
    const curRawIdx = busEntries[i].rawIdx;
    const nextRawIdx = busEntries[i + 1].rawIdx;
    if (nextRawIdx !== curRawIdx + 2) continue;
    const midLeg = allLegs[curRawIdx + 1];
    if (!midLeg || midLeg.type !== 'walk') continue;

    const fromBuilt = builtByBusIdx[i];
    const toBuilt = builtByBusIdx[i + 1];
    if (fromBuilt?.alightPinCoord && toBuilt?.boardPinCoord) {
      walkLinks.push({
        from: fromBuilt.alightPinCoord,
        to: toBuilt.boardPinCoord,
        fromName: midLeg.from.name,
        toName: midLeg.to.name,
        ...(midLeg.walkDistance ? { walkDistance: midLeg.walkDistance } : {})
      });
    }
  }

  // Also include any transfer point explicitly flagged locationUnverified by the planner API
  for (const tp of option.journey.transferPoints || []) {
    if (tp.locationUnverified) {
      unverifiedTransferSet.add(tp.stop.name);
    }
  }

  return {
    segments,
    pins,
    walkLinks,
    unmappedCodes,
    unverifiedTransferNames: Array.from(unverifiedTransferSet),
    unverifiedStopNames: Array.from(unverifiedStopSet),
    hasApproximateSegment: segments.some((s) => s.isApproximate),
    hasUnverifiedLink: segments.some(
      (s) => Boolean(s.isUnverifiedDirect) || s.unverifiedLinks.length > 0
    ),
    hasUnverifiedPath: segments.some((s) => Boolean(s.isUnverifiedPath))
  };
}
