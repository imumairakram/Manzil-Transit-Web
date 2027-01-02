import { describe, expect, it } from 'vitest';
import mapDataset from '@/data/karachi-bus-map.json';
import extendedMapDataset from '@/data/karachi-bus-map-extended.json';
import nearestStopsDataset from '@/data/nearest-stops.json';
import {
  buildSlicedRouteMap,
  findMapRouteForDetail,
  type MapDatasetRoute,
  type VerifiedStopCoordLike
} from '@/lib/routeMapSlice';
import type { RouteStop } from '@/types/transit';

const datasetRoutes = mapDataset.routes as unknown as MapDatasetRoute[];
const extendedRoutes = extendedMapDataset.routes as unknown as MapDatasetRoute[];
const verifiedStops = nearestStopsDataset.stops as unknown as VerifiedStopCoordLike[];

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

  it('returns null when a route is missing from the supplied dataset', () => {
    for (const category of ['mini_bus', 'coach', 'named_route', 'other']) {
      expect(
        findMapRouteForDetail({ slug: 'r-3', code: 'R-3', category }, datasetRoutes)
      ).toBeNull();
    }
  });

  it('matches extended fleet categories (mini_bus, coach, other) when present in dataset', () => {
    const extDataset: MapDatasetRoute[] = [
      {
        id: 'ext-1',
        code: 'C-1',
        slug: 'c-1',
        category: 'mini_bus',
        categoryName: 'Mini Bus',
        origin: 'Bilal Colony',
        destination: 'Saddar',
        stopCount: 2,
        fare: { min: 30, max: 150, currency: 'PKR' },
        womenOnly: false,
        points: [
          { name: 'Bilal Colony', nameUr: null, slug: 'bilal-colony', coord: [24.84, 67.12] },
          { name: 'Saddar', nameUr: null, slug: 'saddar', coord: [24.86, 67.02] }
        ],
        path: [
          [24.84, 67.12],
          [24.86, 67.02]
        ]
      }
    ];
    expect(
      findMapRouteForDetail({ slug: 'c-1', code: 'C-1', category: 'mini_bus' }, extDataset)?.slug
    ).toBe('c-1');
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
    const civicIdx = fullStops.findIndex((s) => s.name === 'Civic Centre');
    const slicedStops = fullStops.slice(0, civicIdx + 1);

    const result = buildSlicedRouteMap({
      mapRoute: r3,
      fullStops,
      slicedStops,
      isSliced: true
    });

    expect(result).not.toBeNull();
    expect(result!.isSliced).toBe(true);
    // Power House uses the verified Green Line station coordinate directly on R-3's polyline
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
    const civicIdx = fullStops.findIndex((s) => s.name === 'Civic Centre');
    const forward = buildSlicedRouteMap({
      mapRoute: r3,
      fullStops,
      slicedStops: fullStops.slice(0, civicIdx + 1),
      isSliced: true
    })!;
    const reverse = buildSlicedRouteMap({
      mapRoute: r3,
      fullStops,
      slicedStops: [...fullStops.slice(0, civicIdx + 1)].reverse(),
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

  it('never interpolates unmatched boundary stops like Chamra Chorangi on R-3 and clamps strictly inside the slice', () => {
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

    // Reverse trip from unverified Chamra Chorangi (index 19) back to verified 5 Star Chorangi (index 3)
    const searched = [...r3ApiStops.slice(3, 20)].reverse();

    const result = buildSlicedRouteMap({
      mapRoute: r3,
      fullStops: r3ApiStops,
      slicedStops: searched,
      isSliced: true,
      verifiedStops
    });

    expect(result).not.toBeNull();
    expect(result!.isSliced).toBe(true);
    expect(result!.hasEstimatedEndpoint).toBe(true);
    expect(result!.startName).toBe('Chamra Chorangi');
    expect(result!.endName).toBe('5 Star Chorangi');
    expect(result!.path.length).toBeGreaterThanOrEqual(2);
    expect(result!.path.length).toBeLessThan(r3FullPath.length);

    // Chamra Chorangi lacks verified coordinates -> NEVER interpolated, reported in unverifiedBoundaryStops
    expect(result!.unverifiedBoundaryStops).toEqual(['Chamra Chorangi']);
    expect(result!.stops.find((s) => s.kind === 'start')).toBeUndefined();

    // 5 Star Chorangi IS verified -> placed accurately as end pin
    const endPin = result!.stops.find((s) => s.kind === 'end');
    expect(endPin?.name).toBe('5 Star Chorangi');

    const stopNames = result!.stops.map((s) => s.name);
    expect(stopNames).toContain('Brooks Chorangi');
    expect(stopNames).toContain('Civic Centre');
    expect(stopNames).not.toContain('Power House');
    expect(stopNames).not.toContain('Nasir Jump');
  });

  it('propagates unverifiedPath flag for unreliable routes while keeping confirmed X-23 solid', () => {
    const orangeLine = findMapRouteForDetail(
      { slug: 'orange-line', code: 'Orange Line', category: 'brt' },
      datasetRoutes
    )!;
    const orangeMap = buildSlicedRouteMap({
      mapRoute: orangeLine,
      fullStops: makeStops(orangeLine.points.map((p) => p.name)),
      slicedStops: makeStops(orangeLine.points.map((p) => p.name)),
      isSliced: false
    })!;
    expect(orangeMap.unverifiedPath).toBe(true);

    const x23 = findMapRouteForDetail(
      { slug: 'x-23', code: 'X-23', category: 'mini_bus' },
      extendedRoutes
    )!;
    expect(x23.source).toBe('manual-kml-trace');
    expect(x23.path).toHaveLength(76);
    expect(x23.points).toHaveLength(23);
    const x23Map = buildSlicedRouteMap({
      mapRoute: x23,
      fullStops: makeStops(x23.points.map((p) => p.name)),
      slicedStops: makeStops(x23.points.map((p) => p.name)),
      isSliced: false
    })!;
    expect(x23Map.unverifiedPath).toBe(false);
  });

  it('never draws beyond boarding or alighting when a route path loops back past an endpoint', () => {
    const loopingRoute: MapDatasetRoute = {
      id: 'loop-1',
      code: 'L-1',
      slug: 'l-1',
      category: 'mini_bus',
      categoryName: 'Mini Bus',
      origin: 'Stop 1',
      destination: 'Stop 4',
      stopCount: 4,
      fare: { min: 50, max: 50, currency: 'PKR' },
      womenOnly: false,
      unverifiedPath: true,
      points: [
        { name: 'Stop 1', nameUr: null, slug: 'stop-1', coord: [24.85, 67.01] },
        { name: 'Stop 2', nameUr: null, slug: 'stop-2', coord: [24.86, 67.02] },
        { name: 'Stop 3', nameUr: null, slug: 'stop-3', coord: [24.87, 67.03] },
        { name: 'Stop 4', nameUr: null, slug: 'stop-4', coord: [24.88, 67.04] }
      ],
      path: [
        [24.85, 67.01],
        [24.86, 67.02],
        [24.87, 67.03],
        [24.88, 67.04]
      ]
    };

    const fullStops = makeStops(['Stop 1', 'Stop 2', 'Stop 3', 'Stop 4']);
    const result = buildSlicedRouteMap({
      mapRoute: loopingRoute,
      fullStops,
      slicedStops: fullStops.slice(1, 3), // Stop 2 -> Stop 3 ONLY
      isSliced: true
    })!;

    expect(result.unverifiedPath).toBe(true);
    expect(result.path[0]).toEqual([24.86, 67.02]);
    expect(result.path[result.path.length - 1]).toEqual([24.87, 67.03]);
    // Never includes Stop 1 (24.85) or Stop 4 (24.88)
    for (const [lat] of result.path) {
      expect(lat).toBeGreaterThanOrEqual(24.86);
      expect(lat).toBeLessThanOrEqual(24.87);
    }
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

  it('places National Medical Center -> Qayyumabad (R-12) accurately on Korangi Road without off-road spikes', () => {
    const r12 = findMapRouteForDetail(
      { slug: 'r-12', code: 'R-12', category: 'red_bus' },
      datasetRoutes
    )!;
    const fullStops = makeStops(r12.points.map((p) => p.name));
    const nmcIdx = fullStops.findIndex((s) => s.name === 'National Medical Center');
    const qabIdx = fullStops.findIndex((s) => s.name === 'Qayyumabad');
    // Reverse order: NMC (15) -> Defence Mor (14) -> Qayyumabad (13)
    const slicedStops = fullStops.slice(qabIdx, nmcIdx + 1).reverse();

    const result = buildSlicedRouteMap({
      mapRoute: r12,
      fullStops,
      slicedStops,
      isSliced: true
    })!;

    expect(result).not.toBeNull();
    expect(result.startName).toBe('National Medical Center');
    expect(result.endName).toBe('Qayyumabad');
    expect(result.hasEstimatedEndpoint).toBe(false);

    // Start pin must sit on Korangi Road near real NMC [24.8466, 67.0558], NOT east in Defence View [24.84445, 67.06202]
    const [startLat, startLng] = result.path[0];
    expect(startLat).toBeGreaterThan(24.8455);
    expect(startLat).toBeLessThan(24.8475);
    expect(startLng).toBeGreaterThan(67.054);
    expect(startLng).toBeLessThan(67.0565);

    // No vertex should spike east into West Avenue / Parsi Colony
    for (const [lat, lng] of result.path) {
      expect(lat === 24.84445 && lng === 67.06202).toBe(false);
    }

    // Defence Mor intermediate dot must be present and snapped to the polyline
    expect(result.stops.map((s) => s.name)).toEqual([
      'National Medical Center',
      'Defence Mor',
      'Qayyumabad'
    ]);
  });

  it('snaps off-road dataset points onto the road segment without adding a straight-line spike and flags estimated endpoint', () => {
    const customRoute: MapDatasetRoute = {
      id: 'test-route',
      code: 'T-1',
      slug: 't-1',
      category: 'red_bus',
      categoryName: 'Red Bus',
      origin: 'A',
      destination: 'B',
      stopCount: 2,
      fare: { min: 50, max: 50, currency: 'PKR' },
      womenOnly: false,
      points: [
        { name: 'Stop A', nameUr: null, slug: 'stop-a', coord: [24.85, 67.06] }, // ~1km east of road at lng 67.05
        { name: 'Stop B', nameUr: null, slug: 'stop-b', coord: [24.86, 67.05] }
      ],
      path: [
        [24.84, 67.05],
        [24.865, 67.05]
      ]
    };
    const stops = makeStops(['Stop A', 'Stop B']);
    const result = buildSlicedRouteMap({
      mapRoute: customRoute,
      fullStops: stops,
      slicedStops: stops,
      isSliced: true
    })!;

    expect(result.hasEstimatedEndpoint).toBe(true);
    // All vertices stay on lng 67.05 (the road) with zero spike to 67.06
    for (const [, lng] of result.path) {
      expect(lng).toBeCloseTo(67.05, 5);
    }
    expect(result.path[0][0]).toBeCloseTo(24.85, 5);
    expect(result.path[result.path.length - 1][0]).toBeCloseTo(24.86, 5);
  });
});
