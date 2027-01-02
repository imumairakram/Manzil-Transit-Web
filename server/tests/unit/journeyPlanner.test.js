const { buildGraph, findJourneys } = require('../../src/services/journeyPlanner');

function makeStop(id, name, extra = {}) {
  return {
    _id: id,
    slug: id,
    name,
    routeCount: extra.routeCount,
    relatedStopIds: extra.relatedStopIds || [],
    isActive: true
  };
}

function makeRoute(id, code, stopIds, extra = {}) {
  return {
    _id: id,
    slug: id,
    code,
    category: extra.category || 'red_bus',
    categoryName: extra.categoryName || 'Red Bus',
    womenOnly: Boolean(extra.womenOnly),
    isBidirectional: extra.isBidirectional !== undefined ? extra.isBidirectional : true,
    fare: extra.fare || { min: 50, max: 100, currency: 'PKR', isEstimate: true },
    stopIds,
    isActive: true
  };
}

describe('journeyPlanner (pure unit tests)', () => {
  test('direct 1-bus journey', () => {
    const stops = [makeStop('A', 'Alpha'), makeStop('B', 'Beta'), makeStop('C', 'Gamma')];
    const routes = [makeRoute('r1', 'R-1', ['A', 'B', 'C'])];
    const graph = buildGraph(routes, stops);

    const journeys = findJourneys(graph, 'A', 'C');
    expect(journeys).toHaveLength(1);
    expect(journeys[0].buses).toBe(1);
    expect(journeys[0].transfers).toBe(0);
    expect(journeys[0].totalStops).toBe(2);
    expect(journeys[0].fare).toEqual({ min: 50, max: 100, currency: 'PKR', isEstimate: true });
    expect(journeys[0].legs).toEqual([
      {
        type: 'bus',
        route: { slug: 'r1', code: 'R-1', category: 'red_bus', categoryName: 'Red Bus', womenOnly: false },
        boardAt: { slug: 'A', name: 'Alpha' },
        alightAt: { slug: 'C', name: 'Gamma' },
        stopsBetween: 2,
        direction: 'forward'
      }
    ]);
    expect(journeys[0].transferPoints).toEqual([]);
  });

  test('one transfer (2 buses)', () => {
    const stops = [
      makeStop('A', 'Alpha'),
      makeStop('X', 'Junction'),
      makeStop('B', 'Beta')
    ];
    const routes = [
      makeRoute('r1', 'R-1', ['A', 'X'], { fare: { min: 40, max: 80 } }),
      makeRoute('r2', 'R-2', ['X', 'B'], { fare: { min: 50, max: 100 } })
    ];
    const graph = buildGraph(routes, stops);

    const journeys = findJourneys(graph, 'A', 'B');
    expect(journeys).toHaveLength(1);
    expect(journeys[0].buses).toBe(2);
    expect(journeys[0].transfers).toBe(1);
    expect(journeys[0].totalStops).toBe(2);
    expect(journeys[0].fare).toEqual({ min: 90, max: 180, currency: 'PKR', isEstimate: true });
    expect(journeys[0].legs).toHaveLength(2);
    expect(journeys[0].transferPoints).toEqual([
      { stop: { slug: 'X', name: 'Junction' }, verifyLocation: false }
    ]);
  });

  test('two transfers (3 buses)', () => {
    const stops = [
      makeStop('A', 'Alpha'),
      makeStop('X', 'Crossroads'),
      makeStop('Y', 'Midpoint'),
      makeStop('B', 'Beta')
    ];
    const routes = [
      makeRoute('r1', 'R-1', ['A', 'X']),
      makeRoute('r2', 'R-2', ['X', 'Y']),
      makeRoute('r3', 'R-3', ['Y', 'B'])
    ];
    const graph = buildGraph(routes, stops);

    const journeys = findJourneys(graph, 'A', 'B');
    expect(journeys).toHaveLength(1);
    expect(journeys[0].buses).toBe(3);
    expect(journeys[0].transfers).toBe(2);
    expect(journeys[0].totalStops).toBe(3);
    expect(journeys[0].legs.map((l) => l.route.code)).toEqual(['R-1', 'R-2', 'R-3']);
  });

  test('bidirectional route works in reverse', () => {
    const stops = [makeStop('A', 'Alpha'), makeStop('B', 'Beta'), makeStop('C', 'Gamma')];
    const routes = [makeRoute('r1', 'R-1', ['A', 'B', 'C'], { isBidirectional: true })];
    const graph = buildGraph(routes, stops);

    const journeys = findJourneys(graph, 'C', 'A');
    expect(journeys).toHaveLength(1);
    expect(journeys[0].legs[0].direction).toBe('reverse');
    expect(journeys[0].legs[0].stopsBetween).toBe(2);
  });

  test('non-bidirectional route excludes wrong direction', () => {
    const stops = [makeStop('A', 'Alpha'), makeStop('B', 'Beta'), makeStop('C', 'Gamma')];
    const routes = [makeRoute('r1', 'R-1', ['A', 'B', 'C'], { isBidirectional: false })];
    const graph = buildGraph(routes, stops);

    expect(findJourneys(graph, 'C', 'A')).toEqual([]);
    expect(findJourneys(graph, 'A', 'C')).toHaveLength(1);
  });

  test('no route returns []', () => {
    const stops = [makeStop('A', 'Alpha'), makeStop('B', 'Beta'), makeStop('Z', 'Isolated')];
    const routes = [makeRoute('r1', 'R-1', ['A', 'B'])];
    const graph = buildGraph(routes, stops);

    expect(findJourneys(graph, 'A', 'Z')).toEqual([]);
  });

  test('same route is never reused in a journey', () => {
    // R-1 goes A -> X -> Y -> Z (non-bidirectional), R-2 goes X -> Y
    // Even if there were a loop, R-1 cannot be ridden twice.
    const stops = [
      makeStop('A', 'Alpha'),
      makeStop('X', 'X-Stop'),
      makeStop('Y', 'Y-Stop'),
      makeStop('B', 'Beta')
    ];
    const routes = [
      makeRoute('r1', 'R-1', ['A', 'X', 'Y'], { isBidirectional: true }),
      makeRoute('r2', 'R-2', ['X', 'B'], { isBidirectional: true })
    ];
    const graph = buildGraph(routes, stops);

    const journeys = findJourneys(graph, 'A', 'B');
    // Must be R-1 (A->X) then R-2 (X->B), never R-1 -> R-2 -> R-1
    expect(journeys).toHaveLength(1);
    expect(journeys[0].legs.map((l) => l.route.code)).toEqual(['R-1', 'R-2']);
  });

  test('walking transfer via relatedStopIds ranks below same-stop transfer', () => {
    const stops = [
      makeStop('A', 'Alpha'),
      makeStop('X', 'Hub East', { relatedStopIds: ['X2'] }),
      makeStop('X2', 'Hub West', { relatedStopIds: ['X'] }),
      makeStop('B', 'Beta')
    ];
    const routes = [
      makeRoute('r1', 'R-1', ['A', 'X']),
      makeRoute('r2', 'R-2', ['X', 'B']),   // same-stop transfer at X
      makeRoute('r3', 'R-3', ['X2', 'B'])   // walking transfer X -> X2
    ];
    const graph = buildGraph(routes, stops);

    const journeys = findJourneys(graph, 'A', 'B');
    expect(journeys).toHaveLength(2);
    // First is same-stop (0 walks), second has walk leg
    expect(journeys[0].legs.some((l) => l.type === 'walk')).toBe(false);
    expect(journeys[0].legs.map((l) => l.route.code)).toEqual(['R-1', 'R-2']);

    expect(journeys[1].legs.some((l) => l.type === 'walk')).toBe(true);
    expect(journeys[1].legs[1]).toEqual({
      type: 'walk',
      from: { slug: 'X', name: 'Hub East' },
      to: { slug: 'X2', name: 'Hub West' }
    });
  });

  test('womenOnly=true only uses pink (womenOnly) legs; womenOnly=false flags pink legs', () => {
    const stops = [makeStop('A', 'Alpha'), makeStop('X', 'Mid'), makeStop('B', 'Beta')];
    const routes = [
      makeRoute('r1', 'R-1', ['A', 'X'], { womenOnly: false }),
      makeRoute('p1', 'P-1', ['A', 'X'], { category: 'pink_bus', categoryName: 'Pink Bus', womenOnly: true }),
      makeRoute('r2', 'R-2', ['X', 'B'], { womenOnly: false })
    ];
    const graph = buildGraph(routes, stops);

    // womenOnly: true -> R-2 is not womenOnly, so no 2-bus journey exists
    expect(findJourneys(graph, 'A', 'B', { womenOnly: true })).toEqual([]);

    // Now add pink route P-2 from X -> B
    const graphWithPink2 = buildGraph(
      [...routes, makeRoute('p2', 'P-2', ['X', 'B'], { category: 'pink_bus', categoryName: 'Pink Bus', womenOnly: true })],
      stops
    );
    const pinkJourneys = findJourneys(graphWithPink2, 'A', 'B', { womenOnly: true });
    expect(pinkJourneys).toHaveLength(1);
    expect(pinkJourneys[0].legs.every((l) => l.route.womenOnly === true && l.womenOnly === true)).toBe(true);

    // womenOnly: false -> pink legs are flagged womenOnly: true when they appear
    const mixedJourneys = findJourneys(graph, 'A', 'B', { womenOnly: false });
    const withPink = mixedJourneys.find((j) => j.legs[0].route.code === 'P-1');
    expect(withPink).toBeDefined();
    expect(withPink.legs[0].womenOnly).toBe(true);
    expect(withPink.legs[1].womenOnly).toBeUndefined();
  });

  test('generic transfer stop with routeCount >= 3 sets verifyLocation = true', () => {
    const stops = [
      makeStop('A', 'Alpha'),
      makeStop('G', 'Petrol Pump', { routeCount: 4 }),
      makeStop('B', 'Beta')
    ];
    const routes = [
      makeRoute('r1', 'R-1', ['A', 'G']),
      makeRoute('r2', 'R-2', ['G', 'B'])
    ];
    const graph = buildGraph(routes, stops);

    const journeys = findJourneys(graph, 'A', 'B');
    expect(journeys).toHaveLength(1);
    expect(journeys[0].transferPoints).toEqual([
      { stop: { slug: 'G', name: 'Petrol Pump' }, verifyLocation: true }
    ]);

    // Pure number generic stop with >= 3 routes also sets verifyLocation = true
    const numStops = [
      makeStop('A', 'Alpha'),
      makeStop('N', '89', { routeCount: 3 }),
      makeStop('B', 'Beta')
    ];
    const numGraph = buildGraph(
      [makeRoute('r1', 'R-1', ['A', 'N']), makeRoute('r2', 'R-2', ['N', 'B'])],
      numStops
    );
    const numJourneys = findJourneys(numGraph, 'A', 'B');
    expect(numJourneys[0].transferPoints[0].verifyLocation).toBe(true);
  });

  test('ranking order: fewest buses, fewest walks, fewest total stops, lowest fare.min', () => {
    const stops = [
      makeStop('A', 'Alpha'),
      makeStop('M1', 'Mid1'),
      makeStop('M2', 'Mid2'),
      makeStop('M3', 'Mid3'),
      makeStop('M4', 'Mid4'),
      makeStop('X', 'NearX', { relatedStopIds: ['Y'] }),
      makeStop('Y', 'NearY', { relatedStopIds: ['X'] }),
      makeStop('B', 'Beta')
    ];
    const routes = [
      // 2-bus expensive/longer: A -> M4 -> M2 -> B (3 stops, fare 200)
      makeRoute('r1', 'R-1', ['A', 'M4', 'M2'], { fare: { min: 100, max: 150 } }),
      makeRoute('r2', 'R-2', ['M2', 'B'], { fare: { min: 100, max: 150 } }),
      // 2-bus shorter, cheaper: A -> M3 -> B (2 stops, fare 100)
      makeRoute('r3', 'R-3', ['A', 'M3'], { fare: { min: 50, max: 80 } }),
      makeRoute('r4', 'R-4', ['M3', 'B'], { fare: { min: 50, max: 80 } }),
      // 2-bus same stops (2), higher fare (120)
      makeRoute('r5', 'R-5', ['A', 'M1'], { fare: { min: 60, max: 90 } }),
      makeRoute('r6', 'R-6', ['M1', 'B'], { fare: { min: 60, max: 90 } }),
      // 2-bus with walk: A -> X, walk X->Y, Y -> B (2 stops, fare 40) -> ranks AFTER same-stop 2-bus
      makeRoute('r7', 'R-7', ['A', 'X'], { fare: { min: 20, max: 40 } }),
      makeRoute('r8', 'R-8', ['Y', 'B'], { fare: { min: 20, max: 40 } })
    ];
    const graph = buildGraph(routes, stops);

    const journeys = findJourneys(graph, 'A', 'B', { limit: 5 });
    expect(journeys.map((j) => j.legs.filter((l) => l.type === 'bus').map((l) => l.route.code).join('+')))
      .toEqual([
        'R-3+R-4', // 2 buses, 0 walks, 2 stops, fare 100
        'R-5+R-6', // 2 buses, 0 walks, 2 stops, fare 120
        'R-1+R-2', // 2 buses, 0 walks, 3 stops, fare 200
        'R-7+R-8'  // 2 buses, 1 walk, 2 stops, fare 40
      ]);
  });

  test('maxTransfers=1 excludes 3-bus journeys', () => {
    const stops = [
      makeStop('A', 'Alpha'),
      makeStop('X', 'X-Stop'),
      makeStop('Y', 'Y-Stop'),
      makeStop('B', 'Beta')
    ];
    const routes = [
      makeRoute('r1', 'R-1', ['A', 'X']),
      makeRoute('r2', 'R-2', ['X', 'Y']),
      makeRoute('r3', 'R-3', ['Y', 'B'])
    ];
    const graph = buildGraph(routes, stops);

    expect(findJourneys(graph, 'A', 'B', { maxTransfers: 1 })).toEqual([]);
    expect(findJourneys(graph, 'A', 'B', { maxTransfers: 2 })).toHaveLength(1);
  });

  test('womenOnly=false ranks any pink-leg journey below all non-pink journeys and never puts pink first when non-pink exists', () => {
    const stops = [
      makeStop('A', 'Alpha'),
      makeStop('X', 'Junction'),
      makeStop('B', 'Beta')
    ];
    // Pink route is direct (1 bus), while non-pink requires 1 transfer (2 buses).
    // Even with fewer buses, pink must rank BELOW non-pink when womenOnly=false.
    const routes = [
      makeRoute('p1', 'P-1', ['A', 'B'], { category: 'pink_bus', categoryName: 'Pink Bus', womenOnly: true }),
      makeRoute('r1', 'R-1', ['A', 'X'], { womenOnly: false }),
      makeRoute('r2', 'R-2', ['X', 'B'], { womenOnly: false })
    ];
    const graph = buildGraph(routes, stops);

    const journeys = findJourneys(graph, 'A', 'B', { womenOnly: false, limit: 5 });
    expect(journeys).toHaveLength(2);
    // journeys[0] must be the non-pink 2-bus journey
    expect(journeys[0].buses).toBe(2);
    expect(journeys[0].legs.every((l) => !l.womenOnly && !l.route.womenOnly)).toBe(true);
    // journeys[1] is the pink 1-bus journey, kept in the list and flagged
    expect(journeys[1].buses).toBe(1);
    expect(journeys[1].legs[0].route.code).toBe('P-1');
    expect(journeys[1].legs[0].womenOnly).toBe(true);

    // Even with limit=1, journeys[0] must be non-pink when any non-pink journey exists
    const top1 = findJourneys(graph, 'A', 'B', { womenOnly: false, limit: 1 });
    expect(top1).toHaveLength(1);
    expect(top1[0].legs.every((l) => !l.womenOnly)).toBe(true);
  });

  test('default limit returns at most 3 shortest journeys', () => {
    const stops = [
      makeStop('A', 'Alpha'),
      makeStop('M1', 'Mid1'),
      makeStop('M2', 'Mid2'),
      makeStop('M3', 'Mid3'),
      makeStop('B', 'Beta')
    ];
    const routes = [
      makeRoute('r1', 'R-1', ['A', 'B']),
      makeRoute('r2', 'R-2', ['A', 'M1', 'B']),
      makeRoute('r3', 'R-3', ['A', 'M1', 'M2', 'B']),
      makeRoute('r4', 'R-4', ['A', 'M1', 'M2', 'M3', 'B'])
    ];
    const graph = buildGraph(routes, stops);

    const journeys = findJourneys(graph, 'A', 'B');
    expect(journeys).toHaveLength(3);
    expect(journeys.map((j) => j.legs[0].route.code)).toEqual(['R-1', 'R-2', 'R-3']);
  });
});

describe('journeyPlanner (geography-aware transfer selection)', () => {
  function makeGeoStop(id, name, coord, extra = {}) {
    return {
      _id: id,
      slug: id,
      name,
      coord,
      trusted: coord !== null && extra.trusted !== false,
      routeCount: extra.routeCount,
      relatedStopIds: extra.relatedStopIds || [],
      isActive: true
    };
  }

  test('avoids unverified shared transfer stop when a trusted shared stop exists for the same route pair', () => {
    // Mirrors EV-1 -> 51 (Thatta): unverified drigh-road-stop has fewer stops,
    // while trusted natha-khan-bridge is within 2.5x distance and must win.
    const stops = [
      makeGeoStop('origin', 'Origin', [24.805, 67.032]),
      makeGeoStop('mid', 'Mid Corridor', [24.876, 67.118]),
      makeGeoStop('unverified-xfer', 'Drigh Road Stop', null),
      makeGeoStop('trusted-xfer', 'Natha Khan Bridge', [24.8872, 67.1362]),
      makeGeoStop('dest', 'Aga Khan Hospital', [24.8928, 67.0741])
    ];
    const routes = [
      makeRoute('ev-1', 'EV-1', ['origin', 'mid', 'unverified-xfer', 'trusted-xfer'], {
        category: 'ev_bus'
      }),
      makeRoute('r-51', '51 (Thatta)', ['trusted-xfer', 'unverified-xfer', 'dest'], {
        category: 'other'
      })
    ];

    const graph = buildGraph(routes, stops);
    const journeys = findJourneys(graph, 'origin', 'dest', { maxTransfers: 1, limit: 3 });

    expect(journeys).toHaveLength(1);
    expect(journeys[0].transferPoints).toEqual([
      { stop: { slug: 'trusted-xfer', name: 'Natha Khan Bridge' }, verifyLocation: false }
    ]);
    expect(journeys[0].legs[0].alightAt.slug).toBe('trusted-xfer');
    expect(journeys[0].legs[1].boardAt.slug).toBe('trusted-xfer');
  });

  test('allows walking transfers strictly within 300 m with trusted coordinates and ignores >300 m or unverified links', () => {
    // ~180 m walk vs ~500 m gap vs unverified relatedStopIds
    const stops = [
      makeGeoStop('start', 'Start', [24.85, 67.0]),
      makeGeoStop('w-a', 'Walk A', [24.86, 67.03]),
      makeGeoStop('w-b', 'Walk B (180m)', [24.8616, 67.03]), // ~178 m north
      makeGeoStop('far-a', 'Far A', [24.87, 67.03], { relatedStopIds: ['far-b'] }),
      makeGeoStop('far-b', 'Far B (500m)', [24.8745, 67.03], { relatedStopIds: ['far-a'] }), // ~500 m north
      makeGeoStop('unv-a', 'Unv A', null, { relatedStopIds: ['unv-b'] }),
      makeGeoStop('unv-b', 'Unv B', null, { relatedStopIds: ['unv-a'] }),
      makeGeoStop('end', 'End', [24.88, 67.06])
    ];
    const routes = [
      makeRoute('r1', 'R-1', ['start', 'w-a']),
      makeRoute('r2', 'R-2', ['w-b', 'end']),
      makeRoute('r3', 'R-3', ['start', 'far-a']),
      makeRoute('r4', 'R-4', ['far-b', 'end']),
      makeRoute('r5', 'R-5', ['start', 'unv-a']),
      makeRoute('r6', 'R-6', ['unv-b', 'end'])
    ];

    const graph = buildGraph(routes, stops);
    const journeys = findJourneys(graph, 'start', 'end', { maxTransfers: 1, limit: 5 });

    // ONLY the <= 300 m trusted walk pair (R-1 -> R-2) should connect
    expect(journeys).toHaveLength(1);
    const busCodes = journeys[0].legs.filter((l) => l.type === 'bus').map((l) => l.route.code);
    expect(busCodes).toEqual(['R-1', 'R-2']);
    expect(journeys[0].legs[1].type).toBe('walk');
    expect(journeys[0].legs[1].walkDistance).toMatch(/^\d+ m$/);
    expect(journeys[0].legs[1].walkMinutes).toBeGreaterThanOrEqual(1);
  });

  test('never creates a transfer merely because two route lines cross geographically without shared or <=300 m stops', () => {
    // R-1 runs west-east along lat 24.86; R-2 runs south-north along lng 67.05.
    // Their polylines cross at (24.86, 67.05) with 0 m gap, but neither stops there.
    const stops = [
      makeGeoStop('w', 'West', [24.86, 67.0]),
      makeGeoStop('e', 'East', [24.86, 67.1]),
      makeGeoStop('s', 'South', [24.82, 67.05]),
      makeGeoStop('n', 'North', [24.9, 67.05])
    ];
    const routes = [
      makeRoute('r1', 'R-1', ['w', 'e']),
      makeRoute('r2', 'R-2', ['s', 'n'])
    ];
    const mapRoutes = [
      {
        slug: 'r1',
        code: 'R-1',
        category: 'red_bus',
        points: [],
        path: [
          [24.86, 67.0],
          [24.86, 67.05],
          [24.86, 67.1]
        ]
      },
      {
        slug: 'r2',
        code: 'R-2',
        category: 'red_bus',
        points: [],
        path: [
          [24.82, 67.05],
          [24.86, 67.05],
          [24.9, 67.05]
        ]
      }
    ];

    const graph = buildGraph(routes, stops, { mapRoutes });
    expect(findJourneys(graph, 'w', 'n', { maxTransfers: 2 })).toEqual([]);
  });

  test('prefers the earliest sensible transfer along a shared corridor with equal total distance', () => {
    // Both R-1 and R-2 share Mid1 (earlier) and Mid2 (later) along a straight eastbound corridor.
    const stops = [
      makeGeoStop('a', 'Origin', [24.86, 67.0]),
      makeGeoStop('m1', 'Earlier Hub', [24.86, 67.03]),
      makeGeoStop('m2', 'Later Hub', [24.86, 67.06]),
      makeGeoStop('b', 'Destination', [24.86, 67.09])
    ];
    const routes = [
      makeRoute('r1', 'R-1', ['a', 'm1', 'm2']),
      makeRoute('r2', 'R-2', ['m1', 'm2', 'b'])
    ];

    const graph = buildGraph(routes, stops);
    const journeys = findJourneys(graph, 'a', 'b', { maxTransfers: 1 });

    expect(journeys).toHaveLength(1);
    expect(journeys[0].transferPoints[0].stop.slug).toBe('m1');
  });

  test('unverified transfer never ranks above a verified journey within 2.5x distance, but can rank above >2.5x detour', () => {
    // Case A: Verified is ~15 km, unverified is ~10 km (1.5x <= 2.5x) -> verified MUST rank #1
    const stopsA = [
      makeGeoStop('a', 'Origin', [24.85, 67.0]),
      makeGeoStop('u', 'Unverified Mid', null),
      makeGeoStop('v', 'Verified Mid', [24.88, 67.05]),
      makeGeoStop('b', 'Dest', [24.85, 67.08])
    ];
    const routesA = [
      makeRoute('r-u1', 'U-1', ['a', 'u']),
      makeRoute('r-u2', 'U-2', ['u', 'b']),
      makeRoute('r-v1', 'V-1', ['a', 'v']),
      makeRoute('r-v2', 'V-2', ['v', 'b'])
    ];
    const graphA = buildGraph(routesA, stopsA);
    const resA = findJourneys(graphA, 'a', 'b', { maxTransfers: 1, limit: 3 });

    expect(resA).toHaveLength(2);
    expect(resA[0].transferPoints[0].stop.slug).toBe('v');
    expect(resA[0].transferPoints[0].locationUnverified).toBeUndefined();
    expect(resA[1].transferPoints[0].stop.slug).toBe('u');
    expect(resA[1].transferPoints[0].locationUnverified).toBe(true);

    // Case B: Verified detours > 2.5x (~35 km vs ~10 km unverified) -> unverified may rank #1 and is flagged
    const stopsB = [
      makeGeoStop('a', 'Origin', [24.85, 67.0]),
      makeGeoStop('u', 'Unverified Direct Mid', null),
      makeGeoStop('v-far', 'Verified Far Detour', [24.85, 67.22]), // ~22 km east, then ~14 km back = ~45 km road!
      makeGeoStop('b', 'Dest', [24.85, 67.08])
    ];
    const routesB = [
      makeRoute('r-u1', 'U-1', ['a', 'u']),
      makeRoute('r-u2', 'U-2', ['u', 'b']),
      makeRoute('r-v1', 'V-1', ['a', 'v-far']),
      makeRoute('r-v2', 'V-2', ['v-far', 'b'])
    ];
    const graphB = buildGraph(routesB, stopsB);
    const resB = findJourneys(graphB, 'a', 'b', { maxTransfers: 1, limit: 3 });

    expect(resB[0].transferPoints[0].stop.slug).toBe('u');
    expect(resB[0].transferPoints[0].locationUnverified).toBe(true);
  });

  test('uses 3 buses only when it saves at least 8 km over the best 2-bus option', () => {
    // Origin (67.00) -> Dest (67.10) (~10 km straight, ~12.5 km road via direct 3-bus chain)
    // 2-bus moderate detour (~18 km, so 3-bus saves ~5.5 km < 8 km -> 3-bus excluded!)
    const stopsSmallSaving = [
      makeGeoStop('a', 'Origin', [24.85, 67.0]),
      makeGeoStop('x1', 'X1', [24.85, 67.033]),
      makeGeoStop('x2', 'X2', [24.85, 67.066]),
      makeGeoStop('detour-mid', 'Moderate Detour', [24.89, 67.05]), // ~15 km road total
      makeGeoStop('b', 'Dest', [24.85, 67.1])
    ];
    const routesSmall = [
      makeRoute('b2-1', 'B2-1', ['a', 'detour-mid']),
      makeRoute('b2-2', 'B2-2', ['detour-mid', 'b']),
      makeRoute('b3-1', 'B3-1', ['a', 'x1']),
      makeRoute('b3-2', 'B3-2', ['x1', 'x2']),
      makeRoute('b3-3', 'B3-3', ['x2', 'b'])
    ];
    const graphSmall = buildGraph(routesSmall, stopsSmallSaving);
    const resSmall = findJourneys(graphSmall, 'a', 'b', { maxTransfers: 2, limit: 3 });
    expect(resSmall.every((j) => j.buses === 2)).toBe(true);

    // 2-bus massive backtracking (~35 km road, so 3-bus at ~12.5 km saves >22 km >= 8 km -> 3-bus included & #1!)
    const stopsBigSaving = [
      makeGeoStop('a', 'Origin', [24.85, 67.0]),
      makeGeoStop('x1', 'X1', [24.85, 67.033]),
      makeGeoStop('x2', 'X2', [24.85, 67.066]),
      makeGeoStop('huge-backtrack', 'Far East Backtrack', [24.85, 67.22]),
      makeGeoStop('b', 'Dest', [24.85, 67.1])
    ];
    const routesBig = [
      makeRoute('b2-1', 'B2-1', ['a', 'huge-backtrack']),
      makeRoute('b2-2', 'B2-2', ['huge-backtrack', 'b']),
      makeRoute('b3-1', 'B3-1', ['a', 'x1']),
      makeRoute('b3-2', 'B3-2', ['x1', 'x2']),
      makeRoute('b3-3', 'B3-3', ['x2', 'b'])
    ];
    const graphBig = buildGraph(routesBig, stopsBigSaving);
    const resBig = findJourneys(graphBig, 'a', 'b', { maxTransfers: 2, limit: 3 });
    expect(resBig.some((j) => j.buses === 3)).toBe(true);
    expect(resBig[0].buses).toBe(3);
  });
});
