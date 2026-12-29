export interface GoogleMapsStopPoint {
  name: string;
  coord?: [number, number] | null;
}

export interface GoogleMapsDirectionsOptions {
  origin: GoogleMapsStopPoint;
  destination: GoogleMapsStopPoint;
  waypoints?: GoogleMapsStopPoint[];
}

function formatStopLocation(stop: GoogleMapsStopPoint): string {
  if (
    stop.coord &&
    Number.isFinite(stop.coord[0]) &&
    Number.isFinite(stop.coord[1])
  ) {
    return `${Number(stop.coord[0].toFixed(6))},${Number(stop.coord[1].toFixed(6))}`;
  }
  const trimmed = stop.name.trim();
  if (!trimmed) return 'Karachi, Pakistan';
  return /karachi/i.test(trimmed) ? `${trimmed}, Pakistan` : `${trimmed}, Karachi, Pakistan`;
}

/**
 * Builds an official Google Maps Directions URL (`api=1`) that launches
 * turn-by-turn road navigation in the Google Maps app (mobile) or web (desktop).
 * Prefers trusted lat/lng coordinates when available and falls back to stop names in Karachi.
 */
export function buildGoogleMapsDirectionsUrl(
  options: GoogleMapsDirectionsOptions
): string {
  const params = new URLSearchParams({
    api: '1',
    origin: formatStopLocation(options.origin),
    destination: formatStopLocation(options.destination),
    travelmode: 'driving'
  });

  const cleanWaypoints = (options.waypoints ?? [])
    .filter((wp) => Boolean(wp.coord || wp.name.trim()))
    .slice(0, 8)
    .map(formatStopLocation);

  if (cleanWaypoints.length > 0) {
    params.set('waypoints', cleanWaypoints.join('|'));
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
