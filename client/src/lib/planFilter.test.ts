import { describe, expect, it, vi } from 'vitest';
import {
  applyPinkFilterWithReplacements,
  filterPlanDataByPinkMode
} from '@/lib/planFilter';
import type { PlanResponse, PlanResultEntry, RouteItem, StopDetail } from '@/types/transit';

function makeEntry(
  code: string,
  slug: string,
  category: string,
  stopsBetween: number,
  womenOnly = false,
  minFare = 80
): PlanResultEntry {
  return {
    route: {
      _id: `id-${slug}`,
      code,
      slug,
      category,
      categoryName: category,
      categoryShort: code,
      womenOnly,
      isBidirectional: true,
      stopCount: stopsBetween + 5
    },
    boardAt: 'Chamra Chorangi',
    alightAt: 'Nagan Chorangi',
    stopsBetween,
    direction: 'reverse',
    fare: { min: minFare, max: 120, currency: 'PKR', isEstimate: true }
  };
}

function makePlanResponse(results: PlanResultEntry[]): PlanResponse {
  return {
    from: { _id: 'stop-from', slug: 'chamra-chorangi', name: 'Chamra Chorangi' },
    to: { _id: 'stop-to', slug: 'nagan-chorangi', name: 'Nagan Chorangi' },
    count: results.length,
    results,
    viaRelatedStops: [],
    journeys: []
  };
}

describe('planFilter (Pink Bus visibility & Red Bus pairing)', () => {
  it('hides Pink Bus when womenOnly is false and keeps Red Bus + local bus', () => {
    const raw = makePlanResponse([
      makeEntry('R-3', 'pink-r3', 'pink_bus', 16, true),
      makeEntry('R-3', 'red-r3', 'red_bus', 18, false)
    ]);

    const { filtered, removedPinkDirect } = filterPlanDataByPinkMode(
      raw,
      false,
      'stops'
    );

    expect(removedPinkDirect).toBe(true);
    expect(filtered.count).toBe(1);
    expect(filtered.results.map((r) => r.route.slug)).toEqual(['red-r3']);
  });

  it('keeps Pink Bus routes when womenOnly filter is true', () => {
    const raw = makePlanResponse([
      makeEntry('R-3', 'pink-r3', 'pink_bus', 16, true)
    ]);

    const { filtered, removedPinkDirect } = filterPlanDataByPinkMode(
      raw,
      true,
      'stops'
    );

    expect(removedPinkDirect).toBe(false);
    expect(filtered.count).toBe(1);
    expect(filtered.results[0].route.slug).toBe('pink-r3');
  });

  it('shows 1 Red Bus + 1 local bus instead of 2 Red Buses when both exist', () => {
    const raw = makePlanResponse([
      makeEntry('R-3', 'red-r3', 'red_bus', 18, false),
      makeEntry('R-2', 'red-r2', 'red_bus', 19, false),
      makeEntry('W-11', 'mini-w11', 'mini_bus', 22, false, 30)
    ]);

    const { filtered } = filterPlanDataByPinkMode(raw, false, 'stops');

    expect(filtered.results.map((r) => r.route.slug)).toEqual([
      'red-r3',
      'mini-w11'
    ]);
  });

  it('filters out Pink Bus legs from multi-bus journeys and viaRelatedStops when womenOnly is false', () => {
    const raw: PlanResponse = {
      ...makePlanResponse([]),
      viaRelatedStops: [
        makeEntry('P-1', 'pink-1', 'pink_bus', 10, true),
        makeEntry('D-11', 'd-11', 'mini_bus', 12, false)
      ],
      journeys: [
        {
          buses: 2,
          transfers: 1,
          totalStops: 14,
          fare: { min: 100, max: 200, currency: 'PKR' },
          legs: [
            {
              type: 'bus',
              route: { slug: 'pink-1', code: 'P-1', category: 'pink_bus', womenOnly: true },
              boardAt: { slug: 'a', name: 'A' },
              alightAt: { slug: 'x', name: 'X' },
              stopsBetween: 6,
              direction: 'forward',
              womenOnly: true
            },
            {
              type: 'bus',
              route: { slug: 'r-1', code: 'R-1', category: 'red_bus', womenOnly: false },
              boardAt: { slug: 'x', name: 'X' },
              alightAt: { slug: 'b', name: 'B' },
              stopsBetween: 8,
              direction: 'forward'
            }
          ],
          transferPoints: []
        },
        {
          buses: 2,
          transfers: 1,
          totalStops: 18,
          fare: { min: 60, max: 200, currency: 'PKR' },
          legs: [
            {
              type: 'bus',
              route: { slug: 'x-23', code: 'X-23', category: 'mini_bus', womenOnly: false },
              boardAt: { slug: 'a', name: 'A' },
              alightAt: { slug: 'x', name: 'X' },
              stopsBetween: 10,
              direction: 'forward'
            },
            {
              type: 'bus',
              route: { slug: 'g-7', code: 'G-7', category: 'mini_bus', womenOnly: false },
              boardAt: { slug: 'x', name: 'X' },
              alightAt: { slug: 'b', name: 'B' },
              stopsBetween: 8,
              direction: 'forward'
            }
          ],
          transferPoints: []
        }
      ]
    };

    const { filtered } = filterPlanDataByPinkMode(raw, false, 'stops');
    expect(filtered.viaRelatedStops.map((r) => r.route.slug)).toEqual(['d-11']);
    expect(filtered.journeys).toHaveLength(1);
    expect(filtered.journeys?.[0].legs[0].type).toBe('bus');
    if (filtered.journeys?.[0].legs[0].type === 'bus') {
      expect(filtered.journeys[0].legs[0].route.slug).toBe('x-23');
    }
  });

  it('recovers a local bus from /stops + /routes when Pink Bus displaced it in the API slice', async () => {
    const raw = makePlanResponse([
      makeEntry('R-3', 'pink-r3', 'pink_bus', 16, true),
      makeEntry('R-3', 'red-r3', 'red_bus', 18, false)
    ]);

    const fromStop: StopDetail = {
      _id: 'stop-from',
      slug: 'chamra-chorangi',
      name: 'Chamra Chorangi',
      nameUr: null,
      aliases: [],
      routeCount: 3,
      routes: [
        {
          _id: 'id-pink-r3',
          code: 'R-3',
          slug: 'pink-r3',
          category: 'pink_bus',
          categoryName: 'Pink Bus',
          categoryShort: 'Pink',
          fare: { min: 80, max: 120, currency: 'PKR' },
          origin: { stopId: 'o1', name: 'O1' },
          destination: { stopId: 'd1', name: 'D1' },
          stopCount: 20,
          womenOnly: true
        },
        {
          _id: 'id-red-r3',
          code: 'R-3',
          slug: 'red-r3',
          category: 'red_bus',
          categoryName: 'Red Bus',
          categoryShort: 'Red',
          fare: { min: 80, max: 120, currency: 'PKR' },
          origin: { stopId: 'o1', name: 'O1' },
          destination: { stopId: 'd1', name: 'D1' },
          stopCount: 22,
          womenOnly: false
        },
        {
          _id: 'id-local-x',
          code: 'W-11',
          slug: 'mini-w11',
          category: 'mini_bus',
          categoryName: 'Mini Bus',
          categoryShort: 'Mini',
          fare: { min: 30, max: 150, currency: 'PKR' },
          origin: { stopId: 'o1', name: 'O1' },
          destination: { stopId: 'd1', name: 'D1' },
          stopCount: 25,
          womenOnly: false
        }
      ]
    };

    const localRoute: RouteItem = {
      _id: 'id-local-x',
      routeId: 99,
      code: 'W-11',
      slug: 'mini-w11',
      category: 'mini_bus',
      categoryName: 'Mini Bus',
      categoryShort: 'Mini',
      fare: { min: 30, max: 150, currency: 'PKR' },
      origin: { stopId: 'stop-from', name: 'Chamra Chorangi' },
      destination: { stopId: 'stop-to', name: 'Nagan Chorangi' },
      stops: Array.from({ length: 21 }, (_, idx) => ({
        stopId: idx === 0 ? 'stop-from' : idx === 20 ? 'stop-to' : `mid-${idx}`,
        name: idx === 0 ? 'Chamra Chorangi' : idx === 20 ? 'Nagan Chorangi' : `Mid ${idx}`,
        order: idx + 1
      })),
      stopCount: 21,
      isBidirectional: true,
      womenOnly: false,
      isActive: true
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/stops/chamra-chorangi') || url.includes('/stops/nagan-chorangi')) {
        return Response.json(fromStop);
      }
      if (url.includes('/routes/mini-w11')) {
        return Response.json(localRoute);
      }
      return new Response('Not found', { status: 404 });
    });

    const result = await applyPinkFilterWithReplacements(raw, {
      apiBase: 'http://example.test/api/v1',
      womenOnly: false,
      sort: 'stops',
      fetchImpl: fetchMock
    });

    expect(result.count).toBe(2);
    expect(result.results.map((r) => r.route.slug)).toEqual([
      'red-r3',
      'mini-w11'
    ]);
    expect(result.results.some((r) => r.route.womenOnly)).toBe(false);
  });
});
