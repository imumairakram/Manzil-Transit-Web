import { describe, expect, it } from 'vitest';
import type { MapDatasetRoute } from '@/lib/routeMapSlice';
import {
  buildJourneyMapData,
  type VerifiedStopCoord
} from './journeyMapData';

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
    expect(approx.hasApproximateSegment).toBe(true);
    expect(approx.unmappedCodes).toEqual([]);
  });
});
