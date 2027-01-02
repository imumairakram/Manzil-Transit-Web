import { describe, expect, it } from 'vitest';
import mainMapDataset from '@/data/karachi-bus-map.json';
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

const REAL_MAIN_ROUTES = mainMapDataset.routes as unknown as MapDatasetRoute[];
const REAL_EXTENDED_ROUTES = extendedMapDataset.routes as unknown as MapDatasetRoute[];
const REAL_ALL_ROUTES: MapDatasetRoute[] = [...REAL_MAIN_ROUTES, ...REAL_EXTENDED_ROUTES];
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
  { slug: 'stop-a', name: 'Stop A', nameUr: 'اسٹاپ اے', coord: [24.86, 67.01] },
  { slug: 'stop-b', name: 'Stop B', nameUr: 'اسٹاپ بی', coord: [24.87, 67.02] },
  { slug: 'stop-c', name: 'Stop C', nameUr: 'اسٹاپ سی', coord: [24.88, 67.03] },
  { slug: 'stop-d', name: 'Stop D', nameUr: 'اسٹاپ ڈی', coord: [24.89, 67.05] },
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

  it('never interpolates a transfer marker or snaps legs onto an arbitrary map crossing when transfer stop lacks trusted coordinates', () => {
    const routesWithIntersection: MapDatasetRoute[] = [
      {
        id: 'route-a',
        code: 'R-2',
        slug: 'r-2',
        category: 'red_bus',
        categoryName: 'Red Bus',
        origin: 'North',
        destination: 'South',
        stopCount: 3,
        fare: { min: 50, max: 80, currency: 'PKR' },
        womenOnly: false,
        points: [
          { name: 'North', nameUr: null, slug: 'north', coord: [24.88, 67.16] },
          { name: 'Mid North', nameUr: null, slug: 'mid-north', coord: [24.865, 67.16] },
          { name: 'South', nameUr: null, slug: 'south', coord: [24.82, 67.16] }
        ],
        path: [
          [24.88, 67.16],
          [24.865, 67.16],
          [24.84658, 67.16049], // road crossing (NOT a verified transfer coordinate)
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
        stopCount: 3,
        fare: { min: 50, max: 80, currency: 'PKR' },
        womenOnly: false,
        points: [
          { name: 'West', nameUr: null, slug: 'west', coord: [24.846, 67.12] },
          { name: 'Mid West', nameUr: null, slug: 'mid-west', coord: [24.8463, 67.14] },
          { name: 'East', nameUr: null, slug: 'east', coord: [24.847, 67.19] }
        ],
        path: [
          [24.846, 67.12],
          [24.8463, 67.14],
          [24.84677, 67.16041], // crosses R-2 within ~23 m
          [24.847, 67.19]
        ]
      }
    ];

    const verifiedLocalStops: VerifiedStopCoord[] = [
      { slug: 'north', name: 'North', nameUr: null, coord: [24.88, 67.16] },
      { slug: 'mid-north', name: 'Mid North', nameUr: null, coord: [24.865, 67.16] },
      { slug: 'mid-west', name: 'Mid West', nameUr: null, coord: [24.8463, 67.14] },
      { slug: 'west', name: 'West', nameUr: null, coord: [24.846, 67.12] }
    ];

    const fullStopsBySlug = {
      'r-2': [
        { stopId: 'north', name: 'North', order: 1 },
        { stopId: 'mid-north', name: 'Mid North', order: 2 },
        { stopId: 'singer-chorangi', name: 'Singer Chorangi', order: 3 },
        { stopId: 'south', name: 'South', order: 4 }
      ],
      bilal: [
        { stopId: 'west', name: 'West', order: 1 },
        { stopId: 'mid-west', name: 'Mid West', order: 2 },
        { stopId: 'singer-chorangi', name: 'Singer Chorangi', order: 3 },
        { stopId: 'east', name: 'East', order: 4 }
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
          totalStops: 4,
          fare: { min: 100, max: 160, currency: 'PKR' },
          transferPoints: [
            {
              stop: { slug: 'singer-chorangi', name: 'Singer Chorangi' },
              verifyLocation: false,
              locationUnverified: true
            }
          ],
          legs: [
            {
              type: 'bus',
              route: { slug: 'r-2', code: 'R-2', category: 'red_bus', womenOnly: false },
              boardAt: { slug: 'north', name: 'North' },
              alightAt: { slug: 'singer-chorangi', name: 'Singer Chorangi' },
              stopsBetween: 2,
              direction: 'forward'
            },
            {
              type: 'bus',
              route: { slug: 'bilal', code: 'Bilal', category: 'coach', womenOnly: false },
              boardAt: { slug: 'singer-chorangi', name: 'Singer Chorangi' },
              alightAt: { slug: 'west', name: 'West' },
              stopsBetween: 2,
              direction: 'reverse'
            }
          ]
        }
      },
      routesWithIntersection,
      verifiedLocalStops,
      fullStopsBySlug
    );

    expect(result.segments).toHaveLength(2);
    // Must NEVER fabricate an interpolated transfer pin or snap to the road crossing
    expect(result.pins.find((p) => p.kind === 'transfer')).toBeUndefined();
    expect(result.pins.map((p) => p.kind)).toEqual(['start', 'end']);
    expect(result.unverifiedTransferNames).toEqual(['Singer Chorangi']);

    // Leg 1 stops cleanly at Mid North (does NOT extend down to the crossing at 24.84658)
    const endOfLeg1 = result.segments[0].path[result.segments[0].path.length - 1];
    const startOfLeg2 = result.segments[1].path[0];
    expect(endOfLeg1[0]).toBeCloseTo(24.865, 3);
    expect(startOfLeg2[1]).toBeCloseTo(67.14, 3);
    expect(endOfLeg1).not.toEqual(startOfLeg2);
  });

  it('draws EV-1 -> 51 (Thatta) via verified Natha Khan Bridge strictly boarding-to-alighting with no Malir Halt detour', () => {
    const trustedNathaKhan = REAL_VERIFIED_STOPS.find((s) => s.slug === 'natha-khan-bridge')!;
    const trustedAgaKhan = REAL_VERIFIED_STOPS.find((s) => s.slug === 'aga-khan-hospital')!;
    expect(trustedNathaKhan).toBeDefined();
    expect(trustedAgaKhan).toBeDefined();

    const fullStopsBySlug = {
      'ev-1': [
        { stopId: 'cmh-malir-cantt', name: 'CMH Malir Cantt', order: 1 },
        { stopId: 'cantt-bazar', name: 'Cantt Bazar', order: 2 },
        { stopId: 'tank-chowk', name: 'Tank Chowk', order: 3 },
        { stopId: 'model-colony-mor', name: 'Model Colony Mor', order: 4 },
        { stopId: 'jinnah-avenue', name: 'Jinnah Avenue', order: 5 },
        { stopId: 'airport', name: 'Airport', order: 6 },
        { stopId: 'colony-gate', name: 'Colony Gate', order: 7 },
        { stopId: 'natha-khan-bridge', name: 'Natha Khan Bridge', order: 8 },
        { stopId: 'drigh-road-stop', name: 'Drigh Road Stop', order: 9 },
        { stopId: 'paf-base-faisal', name: 'PAF Base Faisal', order: 10 },
        { stopId: 'laal-kothi', name: 'Laal Kothi', order: 11 },
        { stopId: 'karsaz', name: 'Karsaz', order: 12 },
        { stopId: 'nursery', name: 'Nursery', order: 13 },
        { stopId: 'ftc', name: 'FTC', order: 14 },
        { stopId: 'kala-pul', name: 'Kala Pul', order: 15 },
        { stopId: 'korangi-road', name: 'Korangi Road', order: 16 },
        { stopId: 'akhtar-colony', name: 'Akhtar Colony', order: 17 },
        { stopId: 'dha-phase-1', name: 'DHA Phase 1', order: 18 },
        { stopId: 'masjid-e-ayesha', name: 'Masjid-e-Ayesha', order: 19 },
        { stopId: 'khayaban-e-itihad', name: 'Khayaban-e-Itihad', order: 20 },
        { stopId: 'clock-tower-dha', name: 'Clock Tower DHA', order: 21 },
        { stopId: 'dolmen-mall-clifton', name: 'Dolmen Mall Clifton', order: 22 }
      ],
      '51-thatta': [
        { stopId: 'quaidabad', name: 'Quaidabad', order: 1 },
        { stopId: 'malir-15', name: 'Malir 15', order: 2 },
        { stopId: 'malir-halt', name: 'Malir Halt', order: 3 },
        { stopId: 'natha-khan-bridge', name: 'Natha Khan Bridge', order: 4 },
        { stopId: 'drigh-road-stop', name: 'Drigh Road Stop', order: 5 },
        { stopId: 'cod', name: 'COD', order: 6 },
        { stopId: 'millennium-mall', name: 'Millennium Mall', order: 7 },
        { stopId: 'dalmia-stadium-road', name: 'Dalmia Stadium Road', order: 8 },
        { stopId: 'bahria-university', name: 'Bahria University', order: 9 },
        { stopId: 'national-stadium', name: 'National Stadium', order: 10 },
        { stopId: 'aga-khan-hospital', name: 'Aga Khan Hospital', order: 11 },
        { stopId: 'numaish', name: 'Numaish', order: 12 }
      ]
    };

    // Case 1: Verified transfer via Natha Khan Bridge
    const verifiedResult = buildJourneyMapData(
      {
        kind: 'transfer',
        colors: ['#059669', '#d97706'],
        codes: ['EV-1', '51 (Thatta)'],
        journey: {
          buses: 2,
          transfers: 1,
          totalStops: 21,
          fare: { min: 80, max: 200, currency: 'PKR' },
          transferPoints: [
            {
              stop: { slug: 'natha-khan-bridge', name: 'Natha Khan Bridge' },
              verifyLocation: false
            }
          ],
          legs: [
            {
              type: 'bus',
              route: { slug: 'ev-1', code: 'EV-1', category: 'ev_bus', womenOnly: false },
              boardAt: { slug: 'dolmen-mall-clifton', name: 'Dolmen Mall Clifton' },
              alightAt: { slug: 'natha-khan-bridge', name: 'Natha Khan Bridge' },
              stopsBetween: 14,
              direction: 'reverse'
            },
            {
              type: 'bus',
              route: { slug: '51-thatta', code: '51 (Thatta)', category: 'other', womenOnly: false },
              boardAt: { slug: 'natha-khan-bridge', name: 'Natha Khan Bridge' },
              alightAt: { slug: 'aga-khan-hospital', name: 'Aga Khan Hospital' },
              stopsBetween: 7,
              direction: 'forward'
            }
          ]
        }
      },
      REAL_ALL_ROUTES,
      REAL_VERIFIED_STOPS,
      fullStopsBySlug
    );

    expect(verifiedResult.segments).toHaveLength(2);
    expect(verifiedResult.hasUnverifiedLink).toBe(false);
    // EV-1 is a reliable official path (solid), while 51 (Thatta) failed audit and renders dashed
    expect(verifiedResult.segments[0].isUnverifiedPath).toBeFalsy();
    expect(verifiedResult.segments[1].isUnverifiedPath).toBe(true);
    expect(verifiedResult.hasUnverifiedPath).toBe(true);
    // Uncoordinated origin Dolmen Mall Clifton is never interpolated; reported honestly
    expect(verifiedResult.unverifiedStopNames).toEqual(['Dolmen Mall Clifton']);
    expect(verifiedResult.segments[0].path.length).toBeGreaterThan(10);
    expect(verifiedResult.segments[1].path.length).toBeGreaterThan(10);
    expect(verifiedResult.unverifiedTransferNames).toEqual([]);
    const transferPin = verifiedResult.pins.find((p) => p.kind === 'transfer')!;
    expect(transferPin).toBeDefined();
    expect(transferPin.name).toBe('Natha Khan Bridge');
    expect(haversineMeters(transferPin.coord, trustedNathaKhan.coord)).toBeLessThan(100);
    // Neither leg detours east toward Malir Halt (lng ~67.177)
    for (const seg of verifiedResult.segments) {
      for (const [, lng] of seg.path) {
        expect(lng).toBeLessThan(67.15);
      }
    }

    // Case 2: If ever handed an unverified Drigh Road Stop transfer, do NOT interpolate a marker or detour east
    const unverifiedResult = buildJourneyMapData(
      {
        kind: 'transfer',
        colors: ['#059669', '#d97706'],
        codes: ['EV-1', '51 (Thatta)'],
        journey: {
          buses: 2,
          transfers: 1,
          totalStops: 19,
          fare: { min: 80, max: 200, currency: 'PKR' },
          transferPoints: [
            {
              stop: { slug: 'drigh-road-stop', name: 'Drigh Road Stop' },
              verifyLocation: false,
              locationUnverified: true
            }
          ],
          legs: [
            {
              type: 'bus',
              route: { slug: 'ev-1', code: 'EV-1', category: 'ev_bus', womenOnly: false },
              boardAt: { slug: 'dolmen-mall-clifton', name: 'Dolmen Mall Clifton' },
              alightAt: { slug: 'drigh-road-stop', name: 'Drigh Road Stop' },
              stopsBetween: 13,
              direction: 'reverse'
            },
            {
              type: 'bus',
              route: { slug: '51-thatta', code: '51 (Thatta)', category: 'other', womenOnly: false },
              boardAt: { slug: 'drigh-road-stop', name: 'Drigh Road Stop' },
              alightAt: { slug: 'aga-khan-hospital', name: 'Aga Khan Hospital' },
              stopsBetween: 6,
              direction: 'forward'
            }
          ]
        }
      },
      REAL_ALL_ROUTES,
      REAL_VERIFIED_STOPS,
      fullStopsBySlug
    );

    expect(unverifiedResult.segments).toHaveLength(2);
    expect(unverifiedResult.pins.find((p) => p.kind === 'transfer')).toBeUndefined();
    expect(unverifiedResult.unverifiedTransferNames).toEqual(['Drigh Road Stop']);
    // Must never detour east to Malir Halt (lng ~67.177)
    for (const seg of unverifiedResult.segments) {
      for (const [, lng] of seg.path) {
        expect(lng).toBeLessThan(67.15);
      }
    }
  });

  it('adds a dotted walking connector for trusted walking transfers without distorting bus legs', () => {
    const walkRoutes: MapDatasetRoute[] = [
      {
        id: 'bus-1',
        code: 'B-1',
        slug: 'bus-1',
        category: 'red_bus',
        categoryName: 'Red Bus',
        origin: 'Origin',
        destination: 'Walk Start',
        stopCount: 2,
        fare: { min: 50, max: 50, currency: 'PKR' },
        womenOnly: false,
        points: [
          { name: 'Origin', nameUr: null, slug: 'origin', coord: [24.85, 67.01] },
          { name: 'Walk Start', nameUr: null, slug: 'walk-start', coord: [24.87, 67.02] }
        ],
        path: [
          [24.85, 67.01],
          [24.87, 67.02]
        ]
      },
      {
        id: 'bus-2',
        code: 'B-2',
        slug: 'bus-2',
        category: 'ev_bus',
        categoryName: 'EV Bus',
        origin: 'Walk End',
        destination: 'Dest',
        stopCount: 2,
        fare: { min: 50, max: 50, currency: 'PKR' },
        womenOnly: false,
        points: [
          { name: 'Walk End', nameUr: null, slug: 'walk-end', coord: [24.8715, 67.02] },
          { name: 'Dest', nameUr: null, slug: 'dest', coord: [24.89, 67.05] }
        ],
        path: [
          [24.8715, 67.02],
          [24.89, 67.05]
        ]
      }
    ];

    const walkVerified: VerifiedStopCoord[] = [
      { slug: 'origin', name: 'Origin', nameUr: null, coord: [24.85, 67.01] },
      { slug: 'walk-start', name: 'Walk Start', nameUr: null, coord: [24.87, 67.02] },
      { slug: 'walk-end', name: 'Walk End', nameUr: null, coord: [24.8715, 67.02] },
      { slug: 'dest', name: 'Dest', nameUr: null, coord: [24.89, 67.05] }
    ];

    const result = buildJourneyMapData(
      {
        kind: 'transfer',
        colors: ['#dc2626', '#059669'],
        codes: ['B-1', 'B-2'],
        journey: {
          buses: 2,
          transfers: 1,
          totalStops: 2,
          fare: { min: 100, max: 100, currency: 'PKR' },
          transferPoints: [
            {
              stop: { slug: 'walk-start', name: 'Walk Start' },
              verifyLocation: false
            }
          ],
          legs: [
            {
              type: 'bus',
              route: { slug: 'bus-1', code: 'B-1', category: 'red_bus', womenOnly: false },
              boardAt: { slug: 'origin', name: 'Origin' },
              alightAt: { slug: 'walk-start', name: 'Walk Start' },
              stopsBetween: 1,
              direction: 'forward'
            },
            {
              type: 'walk',
              from: { slug: 'walk-start', name: 'Walk Start' },
              to: { slug: 'walk-end', name: 'Walk End' },
              walkDistance: '170 m',
              walkMinutes: 2
            },
            {
              type: 'bus',
              route: { slug: 'bus-2', code: 'B-2', category: 'ev_bus', womenOnly: false },
              boardAt: { slug: 'walk-end', name: 'Walk End' },
              alightAt: { slug: 'dest', name: 'Dest' },
              stopsBetween: 1,
              direction: 'forward'
            }
          ]
        }
      },
      walkRoutes,
      walkVerified
    );

    expect(result.segments).toHaveLength(2);
    expect(result.walkLinks).toHaveLength(1);
    expect(result.walkLinks[0]).toEqual({
      from: [24.87, 67.02],
      to: [24.8715, 67.02],
      fromName: 'Walk Start',
      toName: 'Walk End',
      walkDistance: '170 m'
    });
    expect(result.unverifiedTransferNames).toEqual([]);
    // Both bus legs keep their own exact endpoints
    expect(result.segments[0].path[result.segments[0].path.length - 1]).toEqual([24.87, 67.02]);
    expect(result.segments[1].path[0]).toEqual([24.8715, 67.02]);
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
    expect(x23Map.hasUnverifiedPath).toBe(false);
    expect(x23Map.segments[0].isUnverifiedPath).toBeFalsy();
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
