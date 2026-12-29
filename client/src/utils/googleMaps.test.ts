import { describe, expect, it } from 'vitest';
import { buildGoogleMapsDirectionsUrl } from './googleMaps';

describe('buildGoogleMapsDirectionsUrl', () => {
  it('builds a Google Maps directions URL using trusted lat/lng coordinates when available', () => {
    const url = buildGoogleMapsDirectionsUrl({
      origin: { name: 'Bilal Colony', coord: [24.847848, 67.134281] },
      destination: { name: 'Qayyumabad', coord: [24.829419, 67.080768] }
    });

    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe('https://www.google.com/maps/dir/');
    expect(parsed.searchParams.get('api')).toBe('1');
    expect(parsed.searchParams.get('origin')).toBe('24.847848,67.134281');
    expect(parsed.searchParams.get('destination')).toBe('24.829419,67.080768');
    expect(parsed.searchParams.get('travelmode')).toBe('driving');
    expect(parsed.searchParams.get('waypoints')).toBeNull();
  });

  it('includes transfer stops as pipe-separated waypoints', () => {
    const url = buildGoogleMapsDirectionsUrl({
      origin: { name: 'NIPA Chorangi', coord: [24.917907, 67.096653] },
      destination: { name: 'Tower', coord: [24.848756, 66.996668] },
      waypoints: [{ name: 'Numaish', coord: [24.873363, 67.035994] }]
    });

    const parsed = new URL(url);
    expect(parsed.searchParams.get('waypoints')).toBe('24.873363,67.035994');
  });

  it('falls back to Karachi-qualified stop names when coordinates are missing', () => {
    const url = buildGoogleMapsDirectionsUrl({
      origin: { name: 'Chamra Chorangi', coord: null },
      destination: { name: 'Karachi University' }
    });

    const parsed = new URL(url);
    expect(parsed.searchParams.get('origin')).toBe('Chamra Chorangi, Karachi, Pakistan');
    expect(parsed.searchParams.get('destination')).toBe('Karachi University, Pakistan');
  });
});
