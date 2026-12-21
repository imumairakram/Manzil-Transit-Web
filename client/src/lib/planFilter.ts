import type {
  JourneyOption,
  PlanResponse,
  PlanResultEntry,
  RouteItem,
  StopDetail
} from '@/types/transit';
import { toStopSlug } from '@/utils/routeSlice';

export const MAX_PLAN_OPTIONS = 2;

export function isPinkRoute(route?: {
  womenOnly?: boolean;
  category?: string;
} | null): boolean {
  if (!route) return false;
  return Boolean(route.womenOnly || route.category === 'pink_bus');
}

export function isPinkJourney(journey: JourneyOption): boolean {
  return journey.legs.some(
    (leg) =>
      leg.type === 'bus' &&
      (Boolean(leg.womenOnly) || isPinkRoute(leg.route))
  );
}

function comparePlanEntries(
  a: PlanResultEntry,
  b: PlanResultEntry,
  sort: 'stops' | 'fare'
): number {
  if (sort === 'fare') {
    return (
      (a.fare?.min || 0) - (b.fare?.min || 0) ||
      a.stopsBetween - b.stopsBetween
    );
  }
  return (
    a.stopsBetween - b.stopsBetween ||
    (a.fare?.min || 0) - (b.fare?.min || 0)
  );
}

/**
 * Ensures at most 1 Red Bus appears in the top results when another non-pink
 * (e.g. local) bus is available, matching the user's display preference.
 */
export function selectPreferredNonPinkResults(
  entries: PlanResultEntry[],
  sort: 'stops' | 'fare',
  maxOptions = MAX_PLAN_OPTIONS
): PlanResultEntry[] {
  const nonPink = entries
    .filter((entry) => !isPinkRoute(entry.route))
    .sort((a, b) => comparePlanEntries(a, b, sort));

  if (nonPink.length <= 1 || maxOptions <= 1) {
    return nonPink.slice(0, maxOptions);
  }

  const chosen: PlanResultEntry[] = [nonPink[0]];
  const firstIsRed = nonPink[0].route.category === 'red_bus';

  for (let i = 1; i < nonPink.length && chosen.length < maxOptions; i++) {
    const candidate = nonPink[i];
    if (firstIsRed && candidate.route.category === 'red_bus') {
      continue;
    }
    chosen.push(candidate);
  }

  // If no non-red alternative existed, fill remaining slots with the next best routes.
  if (chosen.length < maxOptions) {
    const usedIds = new Set(chosen.map((e) => e.route.slug));
    for (const candidate of nonPink) {
      if (chosen.length >= maxOptions) break;
      if (usedIds.has(candidate.route.slug)) continue;
      chosen.push(candidate);
      usedIds.add(candidate.route.slug);
    }
  }

  return chosen;
}

export function filterPlanDataByPinkMode(
  data: PlanResponse,
  womenOnly: boolean,
  sort: 'stops' | 'fare' = 'stops'
): { filtered: PlanResponse; removedPinkDirect: boolean } {
  if (womenOnly) {
    return { filtered: data, removedPinkDirect: false };
  }

  const rawResults = data.results || [];
  const filteredResults = selectPreferredNonPinkResults(
    rawResults,
    sort,
    MAX_PLAN_OPTIONS
  );
  const removedPinkDirect = rawResults.some((entry) => isPinkRoute(entry.route));

  const filteredRelated = (data.viaRelatedStops || []).filter(
    (entry) => !isPinkRoute(entry.route)
  );
  const filteredJourneys = (data.journeys || []).filter(
    (journey) => !isPinkJourney(journey)
  );

  const nextReason =
    filteredResults.length === 0 && filteredJourneys.length === 0
      ? 'no_connection_found'
      : data.reason;

  return {
    removedPinkDirect,
    filtered: {
      ...data,
      count: filteredResults.length,
      results: filteredResults,
      viaRelatedStops: filteredRelated,
      journeys: filteredJourneys,
      ...(nextReason ? { reason: nextReason } : {})
    }
  };
}

export function evaluateDirectRouteEntry(
  route: RouteItem,
  fromStop: { _id: string; slug: string; name: string },
  toStop: { _id: string; slug: string; name: string }
): PlanResultEntry | null {
  if (!route.isActive || isPinkRoute(route) || !Array.isArray(route.stops)) {
    return null;
  }

  const findIndex = (target: { _id: string; slug: string }) => {
    const byId = route.stops.findIndex(
      (s) => String(s.stopId) === String(target._id)
    );
    if (byId !== -1) return byId;
    return route.stops.findIndex((s) => toStopSlug(s.name) === target.slug);
  };

  const fromIdx = findIndex(fromStop);
  const toIdx = findIndex(toStop);
  if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return null;

  let direction: 'forward' | 'reverse' | null = null;
  let stopsBetween = 0;

  if (fromIdx < toIdx) {
    direction = 'forward';
    stopsBetween = toIdx - fromIdx;
  } else if (route.isBidirectional && fromIdx > toIdx) {
    direction = 'reverse';
    stopsBetween = fromIdx - toIdx;
  }

  if (!direction) return null;

  return {
    route: {
      _id: route._id,
      code: route.code,
      slug: route.slug,
      category: route.category,
      categoryName: route.categoryName,
      categoryShort: route.categoryShort,
      womenOnly: route.womenOnly,
      isBidirectional: route.isBidirectional,
      stopCount: route.stopCount
    },
    boardAt: route.stops[fromIdx]?.name || fromStop.name,
    alightAt: route.stops[toIdx]?.name || toStop.name,
    boardAtSlug: fromStop.slug,
    alightAtSlug: toStop.slug,
    stopsBetween,
    direction,
    fare: route.fare
  };
}

/**
 * When the Express API returns a Pink Bus inside its MAX_OPTIONS=2 slice while
 * the Pink Bus filter is OFF, we recover alternative non-pink (e.g. local) direct
 * routes using the existing read-only /stops/:slug and /routes/:slug endpoints.
 */
export async function applyPinkFilterWithReplacements(
  rawData: PlanResponse,
  options: {
    apiBase: string;
    womenOnly: boolean;
    sort: 'stops' | 'fare';
    fetchImpl?: typeof fetch;
  }
): Promise<PlanResponse> {
  const { apiBase, womenOnly, sort, fetchImpl = fetch } = options;
  const { filtered, removedPinkDirect } = filterPlanDataByPinkMode(
    rawData,
    womenOnly,
    sort
  );

  const needsMore = filtered.results.length < MAX_PLAN_OPTIONS;
  const needsNonRedCheck =
    filtered.results.length === MAX_PLAN_OPTIONS &&
    filtered.results.every((entry) => entry.route.category === 'red_bus');

  if (womenOnly || (!removedPinkDirect && !needsNonRedCheck)) {
    return filtered;
  }

  const hasRedAlready = filtered.results.some(
    (entry) => entry.route.category === 'red_bus'
  );

  if (!needsMore && !needsNonRedCheck) {
    return filtered;
  }

  try {
    const [fromRes, toRes] = await Promise.all([
      fetchImpl(`${apiBase}/stops/${encodeURIComponent(rawData.from.slug)}`),
      fetchImpl(`${apiBase}/stops/${encodeURIComponent(rawData.to.slug)}`)
    ]);
    if (!fromRes.ok || !toRes.ok) return filtered;

    const fromDetail = (await fromRes.json()) as StopDetail;
    const toDetail = (await toRes.json()) as StopDetail;

    const toSlugs = new Set(
      (toDetail.routes || [])
        .filter((r) => !isPinkRoute(r))
        .map((r) => r.slug)
    );
    const existingSlugs = new Set(filtered.results.map((e) => e.route.slug));

    const matchingCandidates = (fromDetail.routes || []).filter(
      (r) =>
        !isPinkRoute(r) &&
        toSlugs.has(r.slug) &&
        !existingSlugs.has(r.slug)
    );

    // Prioritize non-Red (e.g. local) buses first when a Red Bus is already present.
    if (hasRedAlready) {
      matchingCandidates.sort((a, b) => {
        const aRed = a.category === 'red_bus' ? 1 : 0;
        const bRed = b.category === 'red_bus' ? 1 : 0;
        return aRed - bRed;
      });
    }

    const candidateSlugs = matchingCandidates.map((r) => r.slug).slice(0, 16);

    if (candidateSlugs.length === 0) return filtered;

    const detailResponses = await Promise.all(
      candidateSlugs.map(async (slug) => {
        try {
          const res = await fetchImpl(
            `${apiBase}/routes/${encodeURIComponent(slug)}`
          );
          if (!res.ok) return null;
          return (await res.json()) as RouteItem;
        } catch {
          return null;
        }
      })
    );

    const replacements: PlanResultEntry[] = [];
    for (const routeDoc of detailResponses) {
      if (!routeDoc) continue;
      const entry = evaluateDirectRouteEntry(
        routeDoc,
        rawData.from,
        rawData.to
      );
      if (entry) replacements.push(entry);
    }

    if (replacements.length === 0) return filtered;

    const combined = selectPreferredNonPinkResults(
      [...filtered.results, ...replacements],
      sort,
      MAX_PLAN_OPTIONS
    );

    const stillNoConnection =
      combined.length === 0 && (filtered.journeys?.length || 0) === 0;

    return {
      ...filtered,
      count: combined.length,
      results: combined,
      reason: stillNoConnection ? 'no_connection_found' : undefined
    };
  } catch {
    return filtered;
  }
}
