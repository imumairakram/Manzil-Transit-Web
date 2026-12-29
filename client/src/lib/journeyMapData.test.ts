import { describe, expect, it } from 'vitest';
import extendedMapDataset from '@/data/karachi-bus-map-extended.json';
import nearestStopsDataset from '@/data/nearest-stops.json';
import enMessages from '@/messages/en.json';
import urMessages from '@/messages/ur.json';
import {
  buildSlicedRouteMap,
  projectOntoPath,
  type MapDatasetRoute
} from '@/lib/routeMapSlice';
import {
  buildJourneyMapData,
  type VerifiedStopCoord
} from './journeyMapData';

const REAL_EXTENDED_ROUTES = extendedMapDataset.routes as unknown as MapDatasetRoute[];
const REAL_VERIFIED_STOPS = nearestStopsDataset.stops as unknown as VerifiedStopCoord[];

function haversineMeters(a: [number, number], b: [number, number]): number {
  const R = 6371000;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a[0] * Math.PI) / 180) *
      Math.cos((b[0] * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

const MOCK_ROUTES: MapDatasetRoute[] = [
  {
    id: 'r-1',
    code: 'R-1',
    slug: 'r-1',
    category: 'red_bus',
    categoryName: 'Red Bus',
    origin: 'Stop A',
    destination: 'Stop C',
    stopCount: 3,
    fare: { min: 50, max: 100, currency: 'PKR' },
    womenOnly: false,
    points: [
      { name: 'Stop A', nameUr: 'اسٹاپ اے', slug: 'stop-a', coord: [24.86, 67.01] },
      { name: 'Stop B', nameUr: 'اسٹاپ بی', slug: 'stop-b', coord: [24.87, 67.02] },
      { name: 'Stop C', nameUr: 'اسٹاپ سی', slug: 'stop-c', coord: [24.88, 67.03] }
    ],
    path: [
      [24.86, 67.01],
      [24.87, 67.02],
      [24.88, 67.03]
    ]
  },
  {
    id: 'ev-1',
    code: 'EV-1',
    slug: 'ev-1',
    category: 'ev_bus',
    categoryName: 'EV Bus',
    origin: 'Stop B',
    destination: 'Stop D',
    stopCount: 2,
    fare: { min: 50, max: 50, currency: 'PKR' },
    womenOnly: false,
    points: [
      { name: 'Stop B', nameUr: 'اسٹاپ بی', slug: 'stop-b', coord: [24.87, 67.02] },
      { name: 'Stop D', nameUr: 'اسٹاپ ڈی', slug: 'stop-d', coord: [24.89, 67.05] }
    ],
    path: [
      [24.87, 67.02],
      [24.89, 67.05]
    ]
  }
];

const MOCK_STOPS: VerifiedStopCoord[] = [
  { slug: 'stop-x', name: 'Stop X', nameUr: null, coord: [24.85, 67.0] },
  { slug: 'stop-y', name: 'Stop Y', nameUr: null, coord: [24.9, 67.04] }
];

describe('buildJourneyMapData', () => {
  it('slices road-snapped direct route segments with start and end pins', () => {
    const result = buildJourneyMapData(
      {
        kind: 'direct',
        colors: ['#dc2626'],
        codes: ['R-1'],
        entry: {
          route: {
            _id: 'r-1',
            code: 'R-1',
            slug: 'r-1',
            category: 'red_bus',
            categoryName: 'Red Bus',
            categoryShort: 'Red',
            womenOnly: false,
            isBidirectional: true,
            stopCount: 3
          },
          boardAt: 'Stop A',
          alightAt: 'Stop C',
          boardAtSlug: 'stop-a',
          alightAtSlug: 'stop-c',
          stopsBetween: 2,
          direction: 'forward',
          fare: { min: 50, max: 100, currency: 'PKR' }
        }
      },
      MOCK_ROUTES,
      MOCK_STOPS
    );

    expect(result.segments).toHaveLength(1);
    expect(result.segments[0].isApproximate).toBe(false);
    expect(result.segments[0].color).toBe('#dc2626');
    expect(result.pins.map((p) => p.kind)).toEqual(['start', 'end']);
    expect(result.unmappedCodes).toEqual([]);
  });

  it('builds transfer segments with a transfer pin between bus legs', () => {
    const result = buildJourneyMapData(
      {
        kind: 'transfer',
        colors: ['#dc2626', '#059669'],
        codes: ['R-1', 'EV-1'],
        journey: {
          buses: 2,
          transfers: 1,
          totalStops: 3,
          fare: { min: 100, max: 150, currency: 'PKR' },
          transferPoints: [{ stop: { slug: 'stop-b', name: 'Stop B' }, verifyLocation: false }],
          legs: [
            {
              type: 'bus',
              route: { slug: 'r-1', code: 'R-1', category: 'red_bus', womenOnly: false },
              boardAt: { slug: 'stop-a', name: 'Stop A' },
              alightAt: { slug: 'stop-b', name: 'Stop B' },
              stopsBetween: 1,
              direction: 'forward'
            },
            {
              type: 'bus',
              route: { slug: 'ev-1', code: 'EV-1', category: 'ev_bus', womenOnly: false },
              boardAt: { slug: 'stop-b', name: 'Stop B' },
              alightAt: { slug: 'stop-d', name: 'Stop D' },
              stopsBetween: 2,
              direction: 'forward'
            }
          ]
        }
      },
      MOCK_ROUTES,
      MOCK_STOPS
    );

    expect(result.segments).toHaveLength(2);
    expect(result.pins.map((p) => p.kind)).toEqual(['start', 'transfer', 'end']);
    expect(result.unmappedCodes).toEqual([]);
  });

  it('marks unmapped routes honestly and falls back to approximate verified coordinates only when both exist', () => {
    const unmapped = buildJourneyMapData(
      {
        kind: 'direct',
        colors: ['#d97706'],
        codes: ['M-9'],
        entry: {
          route: {
            _id: 'm-9',
            code: 'M-9',
            slug: 'm-9',
            category: 'mini_bus',
            categoryName: 'Mini Bus',
            categoryShort: 'Mini',
            womenOnly: false,
            isBidirectional: true,
            stopCount: 5
          },
          boardAt: 'Unknown Start',
          alightAt: 'Unknown End',
          stopsBetween: 4,
          direction: 'forward',
          fare: { min: 40, max: 60, currency: 'PKR' }
        }
      },
      MOCK_ROUTES,
      MOCK_STOPS
    );
    expect(unmapped.segments).toHaveLength(0);
    expect(unmapped.unmappedCodes).toEqual(['M-9']);

    const approx = buildJourneyMapData(
      {
        kind: 'direct',
        colors: ['#d97706'],
        codes: ['M-9'],
        entry: {
          route: {
            _id: 'm-9',
            code: 'M-9',
            slug: 'm-9',
            category: 'mini_bus',
            categoryName: 'Mini Bus',
            categoryShort: 'Mini',
            womenOnly: false,
            isBidirectional: true,
            stopCount: 5
          },
          boardAt: 'Stop X',
          alightAt: 'Stop Y',
          boardAtSlug: 'stop-x',
          alightAtSlug: 'stop-y',
          stopsBetween: 4,
          direction: 'forward',
          fare: { min: 40, max: 60, currency: 'PKR' }
        }
      },
      MOCK_ROUTES,
      MOCK_STOPS
    );
    expect(approx.segments).toHaveLength(1);
    expect(approx.segments[0].isApproximate).toBe(true);
    expect(approx.segments[0].isUnverifiedDirect).toBe(true);
    expect(approx.segments[0].unverifiedLinks).toHaveLength(1);
    expect(approx.hasApproximateSegment).toBe(true);
    expect(approx.hasUnverifiedLink).toBe(true);
    expect(approx.unmappedCodes).toEqual([]);
  });

  it('snaps disconnected transfer legs onto their shared road intersection with zero gap', () => {
    const routesWithIntersection: MapDatasetRoute[] = [
      {
        id: 'route-a',
        code: 'R-2',
        slug: 'r-2',
        category: 'red_bus',
        categoryName: 'Red Bus',
        origin: 'North',
        destination: 'South',
        stopCount: 2,
        fare: { min: 50, max: 80, currency: 'PKR' },
        womenOnly: false,
        points: [
          { name: 'North', nameUr: null, slug: 'north', coord: [24.88, 67.16] },
          { name: 'South', nameUr: null, slug: 'south', coord: [24.82, 67.16] }
        ],
        path: [
          [24.88, 67.16],
          [24.86, 67.16],
          [24.84658, 67.16049], // real intersection (Singer Chorangi)
          [24.82, 67.16]
        ]
      },
      {
        id: 'route-b',
        code: 'Bilal',
        slug: 'bilal',
        category: 'coach',
        categoryName: 'Coach Bus',
        origin: 'West',
        destination: 'East',
        stopCount: 2,
        fare: { min: 50, max: 80, currency: 'PKR' },
        womenOnly: false,
        points: [
          { name: 'West', nameUr: null, slug: 'west', coord: [24.846, 67.12] },
          { name: 'East', nameUr: null, slug: 'east', coord: [24.847, 67.19] }
        ],
        path: [
          [24.846, 67.12],
          [24.84677, 67.16041], // crosses R-2 within ~23m
          [24.847, 67.19]
        ]
      }
    ];

    const fullStopsBySlug = {
      'r-2': [
        { stopId: 'north', name: 'North', order: 1 },
        { stopId: 'missing-transfer', name: 'Singer Chorangi', order: 2 },
        { stopId: 'south', name: 'South', order: 3 }
      ],
      bilal: [
        { stopId: 'west', name: 'West', order: 1 },
        { stopId: 'missing-transfer', name: 'Singer Chorangi', order: 2 },
        { stopId: 'east', name: 'East', order: 3 }
      ]
    };

    const result = buildJourneyMapData(
      {
        kind: 'transfer',
        colors: ['#dc2626', '#4f46e5'],
        codes: ['R-2', 'Bilal'],
        journey: {
          buses: 2,
          transfers: 1,
          totalStops: 2,
          fare: { min: 100, max: 160, currency: 'PKR' },
          transferPoints: [
            { stop: { slug: 'singer-chorangi', name: 'Singer Chorangi' }, verifyLocation: false }
          ],
          legs: [
            {
              type: 'bus',
              route: { slug: 'r-2', code: 'R-2', category: 'red_bus', womenOnly: false },
              boardAt: { slug: 'north', name: 'North' },
              alightAt: { slug: 'singer-chorangi', name: 'Singer Chorangi' },
              stopsBetween: 1,
              direction: 'forward'
            },
            {
              type: 'bus',
              route: { slug: 'bilal', code: 'Bilal', category: 'coach', womenOnly: false },
              boardAt: { slug: 'singer-chorangi', name: 'Singer Chorangi' },
              alightAt: { slug: 'west', name: 'West' },
              stopsBetween: 1,
              direction: 'reverse'
            }
          ]
        }
      },
      routesWithIntersection,
      MOCK_STOPS,
      fullStopsBySlug
    );

    expect(result.segments).toHaveLength(2);
    const endOfLeg1 = result.segments[0].path[result.segments[0].path.length - 1];
    const startOfLeg2 = result.segments[1].path[0];
    const transferPin = result.pins.find((p) => p.kind === 'transfer')!;
    expect(endOfLeg1).toEqual(startOfLeg2);
    expect(transferPin.coord).toEqual(endOfLeg1);
  });

  it('places Qayyumabad at the same location for C-1 and X-23 on Bilal Colony -> Qayyumabad', () => {
    const trustedQayyumabad = REAL_VERIFIED_STOPS.find((s) => s.slug === 'qayyumabad')!;
    expect(trustedQayyumabad).toBeDefined();

    const makeDirectOption = (slug: string, code: string, stopsBetween: number) => ({
      kind: 'direct' as const,
      colors: ['#d97706'],
      codes: [code],
      entry: {
        route: {
          _id: slug,
          code,
          slug,
          category: 'mini_bus',
          categoryName: 'Mini Bus',
          categoryShort: 'Mini',
          womenOnly: false,
          isBidirectional: true,
          stopCount: slug === 'c-1' ? 13 : 23
        },
        boardAt: 'Bilal Colony',
        alightAt: 'Qayyumabad',
        boardAtSlug: 'bilal-colony',
        alightAtSlug: 'qayyumabad',
        stopsBetween,
        direction: 'reverse' as const,
        fare: { min: 30, max: 150, currency: 'PKR' }
      }
    });

    const fullStopsBySlug = {
      'c-1': [
        { stopId: 'saddar', name: 'Saddar', order: 1 },
        { stopId: 'lucky-star', name: 'Lucky Star', order: 2 },
        { stopId: 'regent-plaza', name: 'Regent Plaza', order: 3 },
        { stopId: 'jinnah-hospital', name: 'Jinnah Hospital', order: 4 },
        { stopId: 'kala-pul', name: 'Kala Pul', order: 5 },
        { stopId: 'defence-mor', name: 'Defence Mor', order: 6 },
        { stopId: 'akhtar-colony', name: 'Akhtar Colony', order: 7 },
        { stopId: 'qayyumabad', name: 'Qayyumabad', order: 8 },
        { stopId: 'kpt-interchange', name: 'KPT Interchange', order: 9 },
        { stopId: 'godam-chorangi', name: 'Godam Chorangi', order: 10 },
        { stopId: 'chamra-chorangi', name: 'Chamra Chorangi', order: 11 },
        { stopId: 'veta-chorangi', name: 'Veta Chorangi', order: 12 },
        { stopId: 'bilal-colony', name: 'Bilal Colony', order: 13 }
      ],
      'x-23': [
        { stopId: 'fareed-colony', name: 'Fareed Colony', order: 1 },
        { stopId: 'faqeer-colony', name: 'Faqeer Colony', order: 2 },
        { stopId: 'orangi-10', name: 'Orangi 10', order: 3 },
        { stopId: 'no-4', name: 'No.4', order: 4 },
        { stopId: 'mominabad', name: 'Mominabad', order: 5 },
        { stopId: 'frontier', name: 'Frontier', order: 6 },
        { stopId: 'site-area', name: 'Site Area', order: 7 },
        { stopId: 'valika', name: 'Valika', order: 8 },
        { stopId: 'habib-bank', name: 'Habib Bank', order: 9 },
        { stopId: 'nazimabad-2', name: 'Nazimabad 2', order: 10 },
        { stopId: 'petrol-pump', name: 'Petrol Pump', order: 11 },
        { stopId: 'liaqatabad-4', name: 'Liaqatabad 4', order: 12 },
        { stopId: 'liaqatabad-10', name: 'Liaqatabad 10', order: 13 },
        { stopId: 'ghareebabad', name: 'Ghareebabad', order: 14 },
        { stopId: 'hasan-square', name: 'Hasan Square', order: 15 },
        { stopId: 'askari-park', name: 'Askari Park', order: 16 },
        { stopId: 'bahadurabad', name: 'Bahadurabad', order: 17 },
        { stopId: 'tariq-road', name: 'Tariq Road', order: 18 },
        { stopId: 'mehmoodabad', name: 'Mehmoodabad', order: 19 },
        { stopId: 'manzoor-colony', name: 'Manzoor Colony', order: 20 },
        { stopId: 'qayyumabad', name: 'Qayyumabad', order: 21 },
        { stopId: 'chamra-chorangi', name: 'Chamra Chorangi', order: 22 },
        { stopId: 'bilal-colony', name: 'Bilal Colony', order: 23 }
      ]
    };

    const c1Map = buildJourneyMapData(
      makeDirectOption('c-1', 'C-1', 5),
      REAL_EXTENDED_ROUTES,
      REAL_VERIFIED_STOPS,
      fullStopsBySlug
    );
    const x23Map = buildJourneyMapData(
      makeDirectOption('x-23', 'X-23', 2),
      REAL_EXTENDED_ROUTES,
      REAL_VERIFIED_STOPS,
      fullStopsBySlug
    );

    expect(c1Map.segments).toHaveLength(1);
    expect(x23Map.segments).toHaveLength(1);
    expect(c1Map.hasUnverifiedLink).toBe(false);
    expect(x23Map.hasUnverifiedLink).toBe(false);
    expect(c1Map.segments[0].isApproximate).toBe(false);
    expect(x23Map.segments[0].isApproximate).toBe(false);

    const c1Qayy = c1Map.pins.find((p) => p.kind === 'end')!;
    const x23Qayy = x23Map.pins.find((p) => p.kind === 'end')!;
    expect(c1Qayy.name).toBe('Qayyumabad');
    expect(x23Qayy.name).toBe('Qayyumabad');

    // Qayyumabad must be at the same Qayyumabad Chowrangi location for C-1 and X-23
    // (X-23 KML passes 13 m from trusted Qayyumabad; C-1 passes 159 m north on KPT Interchange)
    expect(haversineMeters(c1Qayy.coord, x23Qayy.coord)).toBeLessThan(200);
    expect(haversineMeters(c1Qayy.coord, trustedQayyumabad.coord)).toBeLessThan(200);
    expect(haversineMeters(x23Qayy.coord, trustedQayyumabad.coord)).toBeLessThan(25);

    // Intermediate Chamra Chorangi on Bilal Colony -> Qayyumabad is marked approximate
    const chamraOnJourney = x23Map.segments[0].stops.find((s) => s.name === 'Chamra Chorangi');
    expect(chamraOnJourney).toBeDefined();
    expect(chamraOnJourney?.approximate).toBe(true);

    // X-23 KML trace invariants: exact 76 reversed KML vertices, all 23 stops on line in strict DB order
    const x23Route = REAL_EXTENDED_ROUTES.find((r) => r.slug === 'x-23')!;
    expect(x23Route.path).toHaveLength(76);
    expect(x23Route.path![0]).toEqual([24.9428071, 66.9885518]);
    expect(x23Route.path![75]).toEqual([24.8514375, 67.1400911]);
    expect(x23Route.points).toHaveLength(23);

    // Route page (full route) must show all 23 stops in DB order, strictly on the KML line
    const x23FullRouteMap = buildSlicedRouteMap({
      mapRoute: x23Route,
      fullStops: fullStopsBySlug['x-23'],
      slicedStops: fullStopsBySlug['x-23'],
      isSliced: false
    })!;
    expect(x23FullRouteMap.path).toEqual(x23Route.path);
    expect(x23FullRouteMap.stops).toHaveLength(23);
    expect(x23FullRouteMap.stops.map((s) => s.name)).toEqual(
      fullStopsBySlug['x-23'].map((s) => s.name)
    );

    // Fareed Colony is start of line and Bilal Colony is end of line
    expect(x23FullRouteMap.stops[0].kind).toBe('start');
    expect(x23FullRouteMap.stops[0].name).toBe('Fareed Colony');
    expect(x23FullRouteMap.stops[0].coord).toEqual(x23Route.path![0]);
    expect(x23FullRouteMap.stops[22].kind).toBe('end');
    expect(x23FullRouteMap.stops[22].name).toBe('Bilal Colony');
    expect(x23FullRouteMap.stops[22].coord).toEqual(x23Route.path![75]);

    // Every single stop sits on the KML line and advances strictly in order along the line
    let prevPos = -1;
    for (const marker of x23FullRouteMap.stops) {
      const proj = projectOntoPath(marker.coord, x23Route.path!);
      expect(haversineMeters(marker.coord, proj.coord)).toBeLessThan(2);
      expect(proj.pos).toBeGreaterThan(prevPos);
      prevPos = proj.pos;
    }

    // Exact vs approximate flags: only the 6 stops <= 300 m from the KML line are non-approximate
    const exactStopNames = new Set([
      'Hasan Square',
      'Askari Park',
      'Bahadurabad',
      'Manzoor Colony',
      'Qayyumabad',
      'Bilal Colony'
    ]);
    for (const marker of x23FullRouteMap.stops) {
      if (exactStopNames.has(marker.name)) {
        expect(marker.approximate).toBeFalsy();
      } else {
        expect(marker.approximate).toBe(true);
      }
    }

    // EN and UR approximate tooltip labels exist
    expect(enMessages.routes.routeMapApproximateStop).toBe('Approximate');
    expect(urMessages.routes.routeMapApproximateStop).toBe('تخمینی');
    expect(enMessages.planner.mapApproximateStopLabel).toBe('Approximate');
    expect(urMessages.planner.mapApproximateStopLabel).toBe('تخمینی');

    // Global coordinates in nearest-stops.json remain untouched (X-23 positions are route-local only)
    expect(REAL_VERIFIED_STOPS.find((s) => s.slug === 'fareed-colony')?.coord).toEqual([
      24.93647,
      66.980657
    ]);
    expect(REAL_VERIFIED_STOPS.find((s) => s.slug === 'bilal-colony')?.coord).toEqual([
      24.847848,
      67.134281
    ]);

    // Sliced route page and journey map produce the identical road polyline on Bilal Colony -> Qayyumabad
    const x23RoutePageSlice = buildSlicedRouteMap({
      mapRoute: x23Route,
      fullStops: fullStopsBySlug['x-23'],
      slicedStops: [...fullStopsBySlug['x-23'].slice(20, 23)].reverse(),
      isSliced: true
    })!;
    expect(x23RoutePageSlice.path).toEqual(x23Map.segments[0].path);
  });

  it('never interpolates a boarding or alighting marker when a trusted global coordinate exists and draws a dashed unverified link', () => {
    const offPathRoute: MapDatasetRoute[] = [
      {
        id: 'mock-offpath',
        code: 'T-9',
        slug: 't-9',
        category: 'mini_bus',
        categoryName: 'Mini Bus',
        origin: 'East Hub',
        destination: 'West Hub',
        stopCount: 2,
        fare: { min: 30, max: 150, currency: 'PKR' },
        womenOnly: false,
        points: [
          { name: 'West Hub', nameUr: null, slug: 'west-hub', coord: [24.85, 67.08] },
          { name: 'East Hub', nameUr: null, slug: 'east-hub', coord: [24.85, 67.14] }
        ],
        path: [
          [24.85, 67.08],
          [24.85, 67.1],
          [24.85, 67.12],
          [24.85, 67.14]
        ]
      }
    ];

    const trustedGlobal: VerifiedStopCoord[] = [
      { slug: 'west-hub', name: 'West Hub', nameUr: null, coord: [24.85, 67.08] },
      { slug: 'east-hub', name: 'East Hub', nameUr: null, coord: [24.85, 67.14] },
      // Real Qayyumabad ~2.3 km south of the road path at lat 24.85
      { slug: 'qayyumabad', name: 'Qayyumabad', nameUr: null, coord: [24.829419, 67.080768] }
    ];

    const fullStopsBySlug = {
      't-9': [
        { stopId: 'west-hub', name: 'West Hub', order: 1 },
        { stopId: 'qayyumabad', name: 'Qayyumabad', order: 2 },
        { stopId: 'east-hub', name: 'East Hub', order: 3 }
      ]
    };

    // Case 1: Alighting at off-path stop with trusted global coord
    const alightResult = buildJourneyMapData(
      {
        kind: 'direct',
        colors: ['#d97706'],
        codes: ['T-9'],
        entry: {
          route: {
            _id: 'mock-offpath',
            code: 'T-9',
            slug: 't-9',
            category: 'mini_bus',
            categoryName: 'Mini Bus',
            categoryShort: 'Mini',
            womenOnly: false,
            isBidirectional: true,
            stopCount: 3
          },
          boardAt: 'East Hub',
          alightAt: 'Qayyumabad',
          boardAtSlug: 'east-hub',
          alightAtSlug: 'qayyumabad',
          stopsBetween: 1,
          direction: 'reverse',
          fare: { min: 30, max: 150, currency: 'PKR' }
        }
      },
      offPathRoute,
      trustedGlobal,
      fullStopsBySlug
    );

    expect(alightResult.segments).toHaveLength(1);
    expect(alightResult.hasUnverifiedLink).toBe(true);
    expect(alightResult.segments[0].isUnverifiedDirect).toBeFalsy();
    expect(alightResult.segments[0].unverifiedLinks).toHaveLength(1);

    // Solid road stays on lat 24.85 (does NOT cut south as a solid line)
    for (const [lat] of alightResult.segments[0].path) {
      expect(lat).toBeCloseTo(24.85, 4);
    }

    // Alighting marker is at the exact trusted global coordinate (NEVER interpolated along lat 24.85)
    const endPin = alightResult.pins.find((p) => p.kind === 'end')!;
    expect(endPin.coord).toEqual([24.829419, 67.080768]);

    // Dashed link connects solid road end -> trusted global coordinate
    const link = alightResult.segments[0].unverifiedLinks[0];
    expect(link.from).toEqual(
      alightResult.segments[0].path[alightResult.segments[0].path.length - 1]
    );
    expect(link.to).toEqual([24.829419, 67.080768]);

    // Case 2: Boarding at off-path stop with trusted global coord
    const boardResult = buildJourneyMapData(
      {
        kind: 'direct',
        colors: ['#d97706'],
        codes: ['T-9'],
        entry: {
          route: {
            _id: 'mock-offpath',
            code: 'T-9',
            slug: 't-9',
            category: 'mini_bus',
            categoryName: 'Mini Bus',
            categoryShort: 'Mini',
            womenOnly: false,
            isBidirectional: true,
            stopCount: 3
          },
          boardAt: 'Qayyumabad',
          alightAt: 'East Hub',
          boardAtSlug: 'qayyumabad',
          alightAtSlug: 'east-hub',
          stopsBetween: 1,
          direction: 'forward',
          fare: { min: 30, max: 150, currency: 'PKR' }
        }
      },
      offPathRoute,
      trustedGlobal,
      fullStopsBySlug
    );

    expect(boardResult.hasUnverifiedLink).toBe(true);
    const startPin = boardResult.pins.find((p) => p.kind === 'start')!;
    expect(startPin.coord).toEqual([24.829419, 67.080768]);
    expect(boardResult.segments[0].unverifiedLinks).toHaveLength(1);
    expect(boardResult.segments[0].unverifiedLinks[0].from).toEqual([24.829419, 67.080768]);
    expect(boardResult.segments[0].unverifiedLinks[0].to).toEqual(boardResult.segments[0].path[0]);
  });

  it('includes the 5 synced manual high-confidence stops in nearest-stops.json', () => {
    const slugs = new Set(REAL_VERIFIED_STOPS.map((s) => s.slug));
    for (const expectedSlug of [
      'brooks-chorangi',
      '2-minute-chorangi',
      'kda-chorangi',
      'power-house-chorangi',
      'five-star-chorangi'
    ]) {
      expect(slugs.has(expectedSlug)).toBe(true);
    }
  });

  it('routes Bilal coach through Chamra Chorangi -> Brooks Chorangi -> Qayyumabad -> Manzoor Colony -> Baloch Pull -> Tariq Road matching X-23', () => {
    const bilalRoute = REAL_EXTENDED_ROUTES.find((r) => r.slug === 'bilal')!;
    const x23Route = REAL_EXTENDED_ROUTES.find((r) => r.slug === 'x-23')!;
    const trustedQayy = REAL_VERIFIED_STOPS.find((s) => s.slug === 'qayyumabad')!;
    const trustedBrooks = REAL_VERIFIED_STOPS.find((s) => s.slug === 'brooks-chorangi')!;
    const trustedManzoor = REAL_VERIFIED_STOPS.find((s) => s.slug === 'manzoor-colony')!;

    expect(bilalRoute).toBeDefined();
    expect(bilalRoute.path).toBeDefined();

    // Bilal path passes directly through Qayyumabad, Brooks Chorangi, and Manzoor Colony
    const qayyProj = projectOntoPath(trustedQayy.coord, bilalRoute.path!);
    const brooksProj = projectOntoPath(trustedBrooks.coord, bilalRoute.path!);
    const manzoorProj = projectOntoPath(trustedManzoor.coord, bilalRoute.path!);
    expect(haversineMeters(trustedQayy.coord, qayyProj.coord)).toBeLessThan(25);
    expect(haversineMeters(trustedBrooks.coord, brooksProj.coord)).toBeLessThan(50);
    expect(haversineMeters(trustedManzoor.coord, manzoorProj.coord)).toBeLessThan(150);

    // Order along Bilal path (west -> east): Baloch Pull < Manzoor Colony < Qayyumabad < Brooks Chorangi < Chamra Chorangi
    const slugs = bilalRoute.points.map((p) => p.slug);
    expect(slugs.indexOf('tariq-road')).toBeLessThan(slugs.indexOf('baloch-colony-pull'));
    expect(slugs.indexOf('baloch-colony-pull')).toBeLessThan(slugs.indexOf('qayyumabad'));
    expect(slugs.indexOf('qayyumabad')).toBeLessThan(slugs.indexOf('brooks-chorangi'));
    expect(slugs.indexOf('brooks-chorangi')).toBeLessThan(slugs.indexOf('chamra-chorangi'));
    expect(slugs.indexOf('chamra-chorangi')).toBeLessThan(slugs.indexOf('veta-chorangi'));
    expect(manzoorProj.pos).toBeLessThan(qayyProj.pos);
    expect(qayyProj.pos).toBeLessThan(brooksProj.pos);

    // Bilal's Qayyumabad pin matches X-23's Qayyumabad pin identically
    const bilalQayyPt = bilalRoute.points.find((p) => p.slug === 'qayyumabad')!;
    const x23QayyPt = x23Route.points.find((p) => p.slug === 'qayyumabad')!;
    expect(haversineMeters(bilalQayyPt.coord, x23QayyPt.coord)).toBeLessThan(5);

    // Journey map on Bilal for Veta Chorangi -> Qayyumabad has no unverified link and lands on Qayyumabad
    const bilalJourney = buildJourneyMapData(
      {
        kind: 'direct',
        colors: ['#4f46e5'],
        codes: ['Bilal'],
        entry: {
          route: {
            _id: 'bilal',
            code: 'Bilal',
            slug: 'bilal',
            category: 'coach',
            categoryName: 'Coach Bus',
            categoryShort: 'Coach',
            womenOnly: false,
            isBidirectional: true,
            stopCount: 30
          },
          boardAt: 'Veta Chorangi',
          alightAt: 'Qayyumabad',
          boardAtSlug: 'veta-chorangi',
          alightAtSlug: 'qayyumabad',
          stopsBetween: 3,
          direction: 'reverse',
          fare: { min: 30, max: 150, currency: 'PKR' }
        }
      },
      REAL_EXTENDED_ROUTES,
      REAL_VERIFIED_STOPS
    );
    expect(bilalJourney.hasUnverifiedLink).toBe(false);
    const endPin = bilalJourney.pins.find((p) => p.kind === 'end')!;
    expect(haversineMeters(endPin.coord, trustedQayy.coord)).toBeLessThan(25);
  });
});
