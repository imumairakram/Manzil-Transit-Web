import { describe, expect, it } from 'vitest';
import mapDataset from '@/data/karachi-bus-map.json';
import {
  buildSlicedRouteMap,
  findMapRouteForDetail,
  type MapDatasetRoute
} from '@/lib/routeMapSlice';
import type { RouteStop } from '@/types/transit';

const datasetRoutes = mapDataset.routes as unknown as MapDatasetRoute[];

function makeStops(names: string[]): RouteStop[] {
  return names.map((name, idx) => ({
    stopId: `stop-${idx + 1}`,
    name,
    order: idx + 1
  }));
}

describe('findMapRouteForDetail', () => {
  it('matches all 5 allowed fleets (red_bus, pink_bus, ev_bus, double_decker, brt)', () => {
    expect(
      findMapRouteForDetail({ slug: 'r-3', code: 'R-3', category: 'red_bus' }, datasetRoutes)?.slug
    ).toBe('r-3');
    expect(
      findMapRouteForDetail({ slug: 'pink-r3', code: 'R-3', category: 'pink_bus' }, datasetRoutes)?.slug
    ).toBe('pink-r3');
    expect(
      findMapRouteForDetail({ slug: 'ev-1', code: 'EV-1', category: 'ev_bus' }, datasetRoutes)?.slug
    ).toBe('ev-1');
    expect(
      findMapRouteForDetail({ slug: 'dd01', code: 'DD01', category: 'double_decker' }, datasetRoutes)?.slug
    ).toBe('dd01');
    expect(
      findMapRouteForDetail({ slug: 'green-line', code: 'Green Line', category: 'brt' }, datasetRoutes)?.slug
    ).toBe('green-line');
    expect(
      findMapRouteForDetail({ slug: 'orange-line', code: 'Orange Line', category: 'brt' }, datasetRoutes)?.slug
    ).toBe('orange-line');
  });

  it('supports descriptive BRT slug fallback like green-line-brt', () => {
    expect(
      findMapRouteForDetail(
        { slug: 'green-line-brt', code: 'GL', category: 'brt' },
        datasetRoutes
      )?.slug
    ).toBe('green-line');
  });

  it('falls back to normalized code within the same category', () => {
    expect(
      findMapRouteForDetail(
        { slug: 'red-bus-r3', code: 'R3', category: 'red_bus' },
        datasetRoutes
      )?.slug
    ).toBe('r-3');
  });

  it('returns null for disallowed categories (mini_bus, coach, named_route, other)', () => {
    for (const category of ['mini_bus', 'coach', 'named_route', 'other']) {
      expect(
        findMapRouteForDetail({ slug: 'r-3', code: 'R-3', category }, datasetRoutes)
      ).toBeNull();
    }
  });

  it('returns null when an allowed category route is missing from the map dataset', () => {
    expect(
      findMapRouteForDetail({ slug: 'r-99', code: 'R-99', category: 'red_bus' }, datasetRoutes)
    ).toBeNull();
  });
});

describe('buildSlicedRouteMap', () => {
  const r3 = findMapRouteForDetail(
    { slug: 'r-3', code: 'R-3', category: 'red_bus' },
    datasetRoutes
  )!;
  const r3FullPath = r3.path!;

  it('returns the full route when isSliced is false', () => {
    const fullStops = makeStops(r3.points.map((p) => p.name));
    const result = buildSlicedRouteMap({
      mapRoute: r3,
      fullStops,
      slicedStops: fullStops,
      isSliced: false
    });

    expect(result).not.toBeNull();
    expect(result!.isSliced).toBe(false);
    expect(result!.hasEstimatedEndpoint).toBe(false);
    expect(result!.routeColor).toBe('#dc2626');
    expect(result!.path).toEqual(r3FullPath);
    expect(result!.stops[0].kind).toBe('start');
    expect(result!.stops[result!.stops.length - 1].kind).toBe('end');
  });

  it('slices forward segments strictly between start and destination stops', () => {
    const fullStops = makeStops(r3.points.map((p) => p.name));
    // Power House (0) -> Civic Centre (8)
    const slicedStops = fullStops.slice(0, 9);

    const result = buildSlicedRouteMap({
      mapRoute: r3,
      fullStops,
      slicedStops,
      isSliced: true
    });

    expect(result).not.toBeNull();
    expect(result!.isSliced).toBe(true);
    expect(result!.hasEstimatedEndpoint).toBe(false);
    expect(result!.startName).toBe('Power House');
    expect(result!.endName).toBe('Civic Centre');
    expect(result!.path.length).toBeGreaterThanOrEqual(2);
    expect(result!.path.length).toBeLessThan(r3FullPath.length);

    const stopNames = result!.stops.map((s) => s.name);
    expect(stopNames[0]).toBe('Power House');
    expect(stopNames[stopNames.length - 1]).toBe('Civic Centre');
    expect(stopNames).not.toContain('Qayyumabad');
    expect(stopNames).not.toContain('Nasir Jump');
  });

  it('reverses the polyline when the searched direction is opposite to dataset order', () => {
    const fullStops = makeStops(r3.points.map((p) => p.name));
    const forward = buildSlicedRouteMap({
      mapRoute: r3,
      fullStops,
      slicedStops: fullStops.slice(0, 9),
      isSliced: true
    })!;
    const reverse = buildSlicedRouteMap({
      mapRoute: r3,
      fullStops,
      slicedStops: [...fullStops.slice(0, 9)].reverse(),
      isSliced: true
    })!;

    expect(reverse.startName).toBe('Civic Centre');
    expect(reverse.endName).toBe('Power House');
    expect(reverse.path).toEqual([...forward.path].reverse());
    expect(reverse.stops[0].kind).toBe('start');
    expect(reverse.stops[0].name).toBe('Civic Centre');
    expect(reverse.stops[reverse.stops.length - 1].kind).toBe('end');
    expect(reverse.stops[reverse.stops.length - 1].name).toBe('Power House');
  });

  it('interpolates unmatched boundary stops like Chamra Chorangi -> 5 Star Chorangi on R-3', () => {
    const r3ApiStops = makeStops([
      'Power House',
      'Nagan Chorangi',
      'Sakhi Hasan',
      '5 Star Chorangi',
      'KDA Chorangi',
      'Board Office',
      'Nazimabad Eid Gah Ground',
      'Liaquatabad 10',
      'Essa Nagri',
      'Hasan Square',
      'Civic Centre',
      'National Stadium',
      'Karsaz',
      'Nursery',
      'FTC',
      'Korangi Road',
      'KPT Interchange',
      'Qayyumabad',
      'Brooks Chorangi',
      'Chamra Chorangi',
      'Singer Chorangi',
      'Nasir Jump'
    ]);

    // Reverse trip from Chamra Chorangi (index 19) back to 5 Star Chorangi (index 3)
    const searched = [...r3ApiStops.slice(3, 20)].reverse();

    const result = buildSlicedRouteMap({
      mapRoute: r3,
      fullStops: r3ApiStops,
      slicedStops: searched,
      isSliced: true
    });

    expect(result).not.toBeNull();
    expect(result!.isSliced).toBe(true);
    expect(result!.hasEstimatedEndpoint).toBe(true);
    expect(result!.startName).toBe('Chamra Chorangi');
    expect(result!.endName).toBe('5 Star Chorangi');
    expect(result!.path.length).toBeGreaterThanOrEqual(2);
    expect(result!.path.length).toBeLessThan(r3FullPath.length);

    const stopNames = result!.stops.map((s) => s.name);
    expect(stopNames[0]).toBe('Chamra Chorangi');
    expect(stopNames[stopNames.length - 1]).toBe('5 Star Chorangi');
    expect(stopNames).toContain('Civic Centre');
    expect(stopNames).toContain('Essa Nagri');
    expect(stopNames).not.toContain('Power House');
    expect(stopNames).not.toContain('Nasir Jump');
  });

  it('returns null when fewer than 2 stops match the dataset points', () => {
    const unknownStops = makeStops(['Unknown A', 'Unknown B', 'Unknown C']);
    expect(
      buildSlicedRouteMap({
        mapRoute: r3,
        fullStops: unknownStops,
        slicedStops: unknownStops,
        isSliced: true
      })
    ).toBeNull();
  });

  it('assigns distinct colors for Green Line, Orange Line, Pink Bus, EV, and Double Decker', () => {
    const colorOf = (slug: string, code: string, category: string) => {
      const m = findMapRouteForDetail({ slug, code, category }, datasetRoutes)!;
      return buildSlicedRouteMap({
        mapRoute: m,
        fullStops: makeStops(m.points.map((p) => p.name)),
        slicedStops: makeStops(m.points.map((p) => p.name)),
        isSliced: false
      })?.routeColor;
    };

    expect(colorOf('green-line', 'Green Line', 'brt')).toBe('#16a34a');
    expect(colorOf('orange-line', 'Orange Line', 'brt')).toBe('#f97316');
    expect(colorOf('pink-r3', 'R-3', 'pink_bus')).toBe('#db2777');
    expect(colorOf('ev-1', 'EV-1', 'ev_bus')).toBe('#059669');
    expect(colorOf('dd01', 'DD01', 'double_decker')).toBe('#7c3aed');
  });
});
