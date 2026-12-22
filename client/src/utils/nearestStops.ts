export const EARTH_RADIUS_METERS = 6_371_000;
export const MAX_NEAREST_STOP_DISTANCE_METERS = 10_000;
export const POOR_ACCURACY_THRESHOLD_METERS = 200;

export interface MapStopPointInput {
  name: string;
  nameUr: string | null;
  slug: string;
  coord: [number, number];
}

export interface MapRouteInput {
  code: string;
  category: string;
  points: MapStopPointInput[];
}

export interface ExtraStopInput {
  slug: string;
  name: string;
  nameUr: string | null;
  coord: [number, number];
  routeCodes: string[];
}

export interface UniqueMapStop {
  slug: string;
  name: string;
  nameUr: string | null;
  coords: [number, number][];
  routeCodes: string[];
}

export interface NearestStopMatch {
  slug: string;
  name: string;
  nameUr: string | null;
  routeCodes: string[];
  distanceMeters: number;
  coord: [number, number];
}

export interface NearestStopsResult {
  stops: NearestStopMatch[];
  closestDistanceMeters: number | null;
  isTooFar: boolean;
}

export interface FormattedDistance {
  value: string;
  unit: 'm' | 'km';
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Great-circle (straight-line) distance between two WGS-84 coordinates in meters.
 */
export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const phi1 = toRadians(lat1);
  const phi2 = toRadians(lat2);

  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLng = Math.sin(dLng / 2);

  const rawA =
    sinHalfLat * sinHalfLat +
    Math.cos(phi1) * Math.cos(phi2) * sinHalfLng * sinHalfLng;
  const a = Math.min(1, Math.max(0, rawA));
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return EARTH_RADIUS_METERS * c;
}

function formatRouteCode(route: MapRouteInput): string {
  return route.category === 'pink_bus' ? `Pink ${route.code}` : route.code;
}

/**
 * Deduplicates route stop points by `slug`, preserving the first non-empty
 * Urdu label (`nameUr`), all seen coordinates (for closest-point matching),
 * and unique serving route codes.
 *
 * Optionally merges verified local bus stops (`extraStops`) so mini-bus and
 * coach stops like Veta Chorangi are discoverable without changing map lines.
 * For slugs already present in `routes`, curated map coordinates and Urdu
 * labels take precedence and only additional unique route codes are appended.
 */
export function extractUniqueStops(
  routes: MapRouteInput[],
  extraStops: ExtraStopInput[] = []
): UniqueMapStop[] {
  const bySlug = new Map<
    string,
    {
      slug: string;
      name: string;
      nameUr: string | null;
      coords: [number, number][];
      coordKeys: Set<string>;
      routeSet: Set<string>;
      routeKeys: Set<string>;
    }
  >();

  for (const route of routes) {
    const codeLabel = formatRouteCode(route);
    const codeKey = codeLabel.toLowerCase();
    for (const point of route.points) {
      if (!point.slug) continue;
      let entry = bySlug.get(point.slug);
      if (!entry) {
        entry = {
          slug: point.slug,
          name: point.name,
          nameUr: point.nameUr ?? null,
          coords: [],
          coordKeys: new Set<string>(),
          routeSet: new Set<string>(),
          routeKeys: new Set<string>()
        };
        bySlug.set(point.slug, entry);
      }

      if (!entry.nameUr && point.nameUr) {
        entry.nameUr = point.nameUr;
      }

      const coordKey = `${point.coord[0]},${point.coord[1]}`;
      if (!entry.coordKeys.has(coordKey)) {
        entry.coordKeys.add(coordKey);
        entry.coords.push(point.coord);
      }

      if (!entry.routeKeys.has(codeKey)) {
        entry.routeKeys.add(codeKey);
        entry.routeSet.add(codeLabel);
      }
    }
  }

  for (const extra of extraStops) {
    if (!extra.slug) continue;
    let entry = bySlug.get(extra.slug);
    if (!entry) {
      entry = {
        slug: extra.slug,
        name: extra.name,
        nameUr: extra.nameUr ?? null,
        coords: [extra.coord],
        coordKeys: new Set<string>([`${extra.coord[0]},${extra.coord[1]}`]),
        routeSet: new Set<string>(),
        routeKeys: new Set<string>()
      };
      bySlug.set(extra.slug, entry);
    } else if (!entry.nameUr && extra.nameUr) {
      entry.nameUr = extra.nameUr;
    }

    for (const code of extra.routeCodes) {
      const trimmed = code.trim();
      if (!trimmed) continue;
      const codeKey = trimmed.toLowerCase();
      if (!entry.routeKeys.has(codeKey)) {
        entry.routeKeys.add(codeKey);
        entry.routeSet.add(trimmed);
      }
    }
  }

  return Array.from(bySlug.values()).map((entry) => ({
    slug: entry.slug,
    name: entry.name,
    nameUr: entry.nameUr,
    coords: entry.coords,
    routeCodes: Array.from(entry.routeSet)
  }));
}

/**
 * Finds the nearest unique stops to `userCoord` sorted by straight-line
 * haversine distance. Returns an empty `stops` array with `isTooFar: true`
 * when the closest mapped stop is further than `maxDistanceMeters` (default 10 km).
 */
export function findNearestStops(
  userCoord: [number, number],
  stops: UniqueMapStop[],
  options?: {
    limit?: number;
    maxDistanceMeters?: number;
  }
): NearestStopsResult {
  const limit = options?.limit ?? 3;
  const maxDistanceMeters = options?.maxDistanceMeters ?? MAX_NEAREST_STOP_DISTANCE_METERS;

  if (stops.length === 0) {
    return {
      stops: [],
      closestDistanceMeters: null,
      isTooFar: false
    };
  }

  const [userLat, userLng] = userCoord;
  const ranked: NearestStopMatch[] = [];

  for (const stop of stops) {
    if (stop.coords.length === 0) continue;

    let bestDist = Infinity;
    let bestCoord = stop.coords[0];
    for (const coord of stop.coords) {
      const d = haversineDistanceMeters(userLat, userLng, coord[0], coord[1]);
      if (d < bestDist) {
        bestDist = d;
        bestCoord = coord;
      }
    }

    ranked.push({
      slug: stop.slug,
      name: stop.name,
      nameUr: stop.nameUr,
      routeCodes: stop.routeCodes,
      distanceMeters: bestDist,
      coord: bestCoord
    });
  }

  if (ranked.length === 0) {
    return {
      stops: [],
      closestDistanceMeters: null,
      isTooFar: false
    };
  }

  ranked.sort((a, b) => {
    if (a.distanceMeters !== b.distanceMeters) {
      return a.distanceMeters - b.distanceMeters;
    }
    return a.slug.localeCompare(b.slug);
  });

  const closestDistanceMeters = ranked[0].distanceMeters;
  if (closestDistanceMeters > maxDistanceMeters) {
    return {
      stops: [],
      closestDistanceMeters,
      isTooFar: true
    };
  }

  return {
    stops: ranked.filter((s) => s.distanceMeters <= maxDistanceMeters).slice(0, limit),
    closestDistanceMeters,
    isTooFar: false
  };
}

/**
 * Formats a distance in meters into a value + unit pair for localized rendering.
 */
export function formatDistanceValue(meters: number): FormattedDistance {
  if (meters < 1000) {
    return {
      value: String(Math.max(0, Math.round(meters))),
      unit: 'm'
    };
  }
  return {
    value: (meters / 1000).toFixed(1),
    unit: 'km'
  };
}
