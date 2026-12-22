import { describe, expect, it } from 'vitest';
import mapDataset from '@/data/karachi-bus-map.json';
import nearestStopsDataset from '@/data/nearest-stops.json';
import {
  extractUniqueStops,
  findNearestStops,
  formatDistanceValue,
  haversineDistanceMeters,
  MAX_NEAREST_STOP_DISTANCE_METERS,
  type ExtraStopInput,
  type MapRouteInput
} from '@/utils/nearestStops';

const realRoutes = mapDataset.routes as unknown as MapRouteInput[];
const realExtraStops = nearestStopsDataset.stops as unknown as ExtraStopInput[];

describe('haversineDistanceMeters', () => {
  it('returns 0 for identical coordinates', () => {
    expect(haversineDistanceMeters(24.8733, 67.03612, 24.8733, 67.03612)).toBe(0);
  });

  it('computes accurate short and multi-km distances in Karachi', () => {
    // 0.01 deg latitude is ~1,112 m anywhere on Earth
    const oneHundredthLat = haversineDistanceMeters(24.87, 67.03, 24.88, 67.03);
    expect(oneHundredthLat).toBeGreaterThan(1105);
    expect(oneHundredthLat).toBeLessThan(1120);

    // Numaish (24.8733, 67.03612) -> Tower (24.84876, 66.99667) is ~4.8 km straight line
    const numaishToTower = haversineDistanceMeters(24.8733, 67.03612, 24.84876, 66.99667);
    expect(numaishToTower).toBeGreaterThan(4500);
    expect(numaishToTower).toBeLessThan(5100);
  });
});

describe('extractUniqueStops', () => {
  it('groups duplicate slugs, preserves Urdu nameUr, and deduplicates route codes', () => {
    const sample: MapRouteInput[] = [
      {
        code: 'R-3',
        category: 'red_bus',
        points: [
          { name: 'Numaish Chowrangi', nameUr: null, slug: 'numaish', coord: [24.8733, 67.03612] }
        ]
      },
      {
        code: 'R-3',
        category: 'pink_bus',
        points: [
          {
            name: 'Numaish Chowrangi',
            nameUr: 'نمائش چورنگی',
            slug: 'numaish',
            coord: [24.87336, 67.03599]
          }
        ]
      },
      {
        code: 'R-3',
        category: 'red_bus',
        points: [
          { name: 'Numaish Chowrangi', nameUr: null, slug: 'numaish', coord: [24.8733, 67.03612] }
        ]
      }
    ];

    const stops = extractUniqueStops(sample);
    expect(stops).toHaveLength(1);
    expect(stops[0].slug).toBe('numaish');
    expect(stops[0].nameUr).toBe('نمائش چورنگی');
    expect(stops[0].routeCodes).toEqual(['R-3', 'Pink R-3']);
    expect(stops[0].coords).toHaveLength(2);
  });
});

describe('findNearestStops', () => {
  const uniqueStops = extractUniqueStops(realRoutes);

  it('returns Numaish Chowrangi first at mocked location (24.8733, 67.03612) with 3 unique stops', () => {
    const result = findNearestStops([24.8733, 67.03612], uniqueStops);

    expect(result.isTooFar).toBe(false);
    expect(result.stops).toHaveLength(3);
    expect(result.stops[0].slug).toBe('numaish');
    expect(result.stops[0].name).toBe('Numaish Chowrangi');
    expect(result.stops[0].nameUr).toBe('نمائش چورنگی');
    expect(result.stops[0].distanceMeters).toBe(0);
    expect(result.stops[0].routeCodes).toEqual(
      expect.arrayContaining(['Green Line', 'EV-3', 'R-4'])
    );

    // Ensure all 3 returned slugs are unique and sorted ascending
    const slugs = result.stops.map((s) => s.slug);
    expect(new Set(slugs).size).toBe(3);
    expect(result.stops[0].distanceMeters).toBeLessThanOrEqual(result.stops[1].distanceMeters);
    expect(result.stops[1].distanceMeters).toBeLessThanOrEqual(result.stops[2].distanceMeters);
  });

  it('hides the stop list and sets isTooFar when closest stop is over 10 km away', () => {
    // Hyderabad, Sindh (~150 km away from Karachi)
    const result = findNearestStops([25.396, 68.3578], uniqueStops);

    expect(result.isTooFar).toBe(true);
    expect(result.stops).toEqual([]);
    expect(result.closestDistanceMeters).toBeGreaterThan(MAX_NEAREST_STOP_DISTANCE_METERS);
  });

  it('handles empty stop list safely', () => {
    const result = findNearestStops([24.8733, 67.03612], []);
    expect(result).toEqual({
      stops: [],
      closestDistanceMeters: null,
      isTooFar: false
    });
  });

  it('uses the closest coordinate when a slug appears with slightly different coordinates', () => {
    const stops = extractUniqueStops([
      {
        code: 'A-1',
        category: 'red_bus',
        points: [{ name: 'Hub', nameUr: null, slug: 'hub', coord: [24.88, 67.04] }]
      },
      {
        code: 'B-1',
        category: 'ev_bus',
        points: [{ name: 'Hub', nameUr: null, slug: 'hub', coord: [24.8733, 67.03612] }]
      }
    ]);

    const result = findNearestStops([24.8733, 67.03612], stops);
    expect(result.stops[0].distanceMeters).toBe(0);
    expect(result.stops[0].routeCodes).toEqual(['A-1', 'B-1']);
  });

  it('merges verified local stops so Veta Chorangi and Bilal Colony appear near Pakhtoon Chowk while keeping Numaish #1', () => {
    const merged = extractUniqueStops(realRoutes, realExtraStops);

    const pakhtoonResult = findNearestStops([24.8448, 67.134], merged);
    expect(pakhtoonResult.isTooFar).toBe(false);
    const pakhtoonSlugs = pakhtoonResult.stops.map((s) => s.slug);
    expect(pakhtoonSlugs).toContain('veta-chorangi');
    expect(pakhtoonSlugs).toContain('bilal-colony');

    const veta = pakhtoonResult.stops.find((s) => s.slug === 'veta-chorangi')!;
    expect(veta.routeCodes).toEqual(expect.arrayContaining(['C-1', 'X-8']));

    // Numaish keeps curated mapped coord (0 m), Urdu label, and merged local route codes without duplicating R-4 / EV-3
    const numaishResult = findNearestStops([24.8733, 67.03612], merged);
    expect(numaishResult.stops[0].slug).toBe('numaish');
    expect(numaishResult.stops[0].distanceMeters).toBe(0);
    expect(numaishResult.stops[0].nameUr).toBe('نمائش چورنگی');
    expect(numaishResult.stops[0].routeCodes.filter((c) => c === 'R-4')).toHaveLength(1);
    expect(numaishResult.stops[0].routeCodes).toEqual(
      expect.arrayContaining(['Green Line', 'EV-3', 'R-4', 'W-11'])
    );
  });
});

describe('formatDistanceValue', () => {
  it('formats distances below 1000m in rounded meters and >= 1000m in km with 1 decimal', () => {
    expect(formatDistanceValue(0)).toEqual({ value: '0', unit: 'm' });
    expect(formatDistanceValue(618.4)).toEqual({ value: '618', unit: 'm' });
    expect(formatDistanceValue(999.4)).toEqual({ value: '999', unit: 'm' });
    expect(formatDistanceValue(1000)).toEqual({ value: '1.0', unit: 'km' });
    expect(formatDistanceValue(1282)).toEqual({ value: '1.3', unit: 'km' });
  });
});
