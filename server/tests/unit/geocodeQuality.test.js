const {
  inKarachiBbox,
  scoreCandidates,
  detectCulprits,
  disambiguateByRouteNeighbors,
  interpolateUnresolvedStops,
  mergeAliasCandidates,
  buildManualJsonExport
} = require('../../src/services/stopGeocodeQuality');
const { mergeManualCsvContent } = require('../../scripts/import-manual-csv');
const { parseStopsCsv, applyImportToData } = require('../../scripts/import-stops-csv');
const {
  collectOrderedTrustedStops,
  PROTECTED_CONFIRMED_SLUGS
} = require('../../scripts/build-all-extended-routes');

describe('stopGeocodeQuality (pure unit tests)', () => {
  test('bounding-box rejection rejects out-of-Karachi coordinates', () => {
    expect(inKarachiBbox(24.91, 67.08)).toBe(true);
    expect(inKarachiBbox(24.69, 67.08)).toBe(false); // south of Karachi
    expect(inKarachiBbox(25.36, 67.08)).toBe(false); // north of Karachi
    expect(inKarachiBbox(24.91, 66.79)).toBe(false); // west of Karachi
    expect(inKarachiBbox(24.91, 67.51)).toBe(false); // east of Karachi

    const { best, validCandidates } = scoreCandidates('Test Stop', [
      { lat: '31.5204', lon: '74.3587', category: 'highway', type: 'bus_stop', name: 'Test Stop' }, // Lahore
      { lat: '24.9100', lon: '67.0800', category: 'place', type: 'suburb', name: 'Test Stop' } // Karachi
    ]);
    expect(validCandidates).toHaveLength(1);
    expect(best.lat).toBe(24.91);
    expect(best.confidence).toBe('medium');
  });

  test('culprit detection rejects only the bad stop and not its good neighbours', () => {
    // Route 1: A -> B -> BAD -> C -> D
    // Route 2: X -> BAD -> Y
    // A, B, C, D, X, Y are all in central Karachi (~1 km apart).
    // BAD was mistakenly geocoded ~28 km away at (25.15, 67.30).
    const records = [
      { slug: 'a', name: 'A', lat: 24.860, lng: 67.010, source: 'osm', confidence: 'high', status: 'ok', forWalking: true, culprit: false },
      { slug: 'b', name: 'B', lat: 24.865, lng: 67.015, source: 'osm', confidence: 'high', status: 'ok', forWalking: true, culprit: false },
      { slug: 'bad', name: 'BAD', lat: 25.150, lng: 67.300, source: 'osm', confidence: 'high', status: 'ok', forWalking: true, culprit: false },
      { slug: 'c', name: 'C', lat: 24.870, lng: 67.020, source: 'osm', confidence: 'high', status: 'ok', forWalking: true, culprit: false },
      { slug: 'd', name: 'D', lat: 24.875, lng: 67.025, source: 'osm', confidence: 'high', status: 'ok', forWalking: true, culprit: false },
      { slug: 'x', name: 'X', lat: 24.862, lng: 67.018, source: 'osm', confidence: 'high', status: 'ok', forWalking: true, culprit: false },
      { slug: 'y', name: 'Y', lat: 24.872, lng: 67.019, source: 'osm', confidence: 'high', status: 'ok', forWalking: true, culprit: false }
    ];
    const recordsBySlug = new Map(records.map((r) => [r.slug, r]));
    const routes = [
      { code: 'R-1', stops: [{ slug: 'a' }, { slug: 'b' }, { slug: 'bad' }, { slug: 'c' }, { slug: 'd' }] },
      { code: 'R-2', stops: [{ slug: 'x' }, { slug: 'bad' }, { slug: 'y' }] }
    ];

    const culprits = detectCulprits(recordsBySlug, routes);
    expect(culprits.map((c) => c.slug)).toEqual(['bad']);
    expect(recordsBySlug.get('bad').status).toBe('rejected');
    expect(recordsBySlug.get('bad').lat).toBeNull();
    // Neighbours remain valid
    expect(recordsBySlug.get('b').status).toBe('ok');
    expect(recordsBySlug.get('c').status).toBe('ok');
  });

  test('route-aware candidate choice selects candidate nearest to anchored neighbours across passes', () => {
    const records = [
      { slug: 'a', name: 'A', lat: 24.860, lng: 67.010, source: 'osm', confidence: 'high', status: 'ok', forWalking: true, culprit: false },
      { slug: 'm1', name: 'M1', lat: null, lng: null, source: 'osm', confidence: 'low', status: 'unresolved', forWalking: false, culprit: false },
      { slug: 'm2', name: 'M2', lat: null, lng: null, source: 'osm', confidence: 'low', status: 'unresolved', forWalking: false, culprit: false },
      { slug: 'b', name: 'B', lat: 24.890, lng: 67.040, source: 'osm', confidence: 'high', status: 'ok', forWalking: true, culprit: false }
    ];
    const recordsBySlug = new Map(records.map((r) => [r.slug, r]));
    const routes = [
      { code: 'R-1', stops: [{ slug: 'a' }, { slug: 'm1' }, { slug: 'm2' }, { slug: 'b' }] }
    ];
    const candidatesBySlug = new Map([
      [
        'm1',
        [
          { lat: 25.250, lng: 67.400, confidence: 'low', osmUrl: 'https://osm.org/wrong1' },
          { lat: 24.870, lng: 67.020, confidence: 'low', osmUrl: 'https://osm.org/right1' }
        ]
      ],
      [
        'm2',
        [
          { lat: 24.880, lng: 67.030, confidence: 'low', osmUrl: 'https://osm.org/right2' },
          { lat: 25.300, lng: 67.450, confidence: 'low', osmUrl: 'https://osm.org/wrong2' }
        ]
      ]
    ]);

    disambiguateByRouteNeighbors(recordsBySlug, routes, candidatesBySlug, 3);

    expect(recordsBySlug.get('m1').confidence).toBe('route-consistent');
    expect(recordsBySlug.get('m1').lat).toBe(24.87);
    expect(recordsBySlug.get('m1').forWalking).toBe(true);

    expect(recordsBySlug.get('m2').confidence).toBe('route-consistent');
    expect(recordsBySlug.get('m2').lat).toBe(24.88);
  });

  test('interpolation places unresolved stop proportionally when routes agree within 1.5 km', () => {
    const records = [
      { slug: 'a', name: 'A', lat: 24.860, lng: 67.010, source: 'osm', confidence: 'high', status: 'ok', forWalking: true },
      { slug: 'mid', name: 'Mid', lat: null, lng: null, source: 'osm', confidence: 'low', status: 'unresolved', forWalking: false },
      { slug: 'b', name: 'B', lat: 24.880, lng: 67.030, source: 'osm', confidence: 'high', status: 'ok', forWalking: true }
    ];
    const recordsBySlug = new Map(records.map((r) => [r.slug, r]));
    const routes = [
      { code: 'R-1', stops: [{ slug: 'a' }, { slug: 'mid' }, { slug: 'b' }] }
    ];

    interpolateUnresolvedStops(recordsBySlug, routes);

    const mid = recordsBySlug.get('mid');
    expect(mid.source).toBe('interpolated');
    expect(mid.confidence).toBe('estimated');
    expect(mid.forWalking).toBe(false);
    expect(mid.lat).toBeCloseTo(24.87, 4);
    expect(mid.lng).toBeCloseTo(67.02, 4);
  });

  test('interpolation skips stop when two routes disagree by > 1.5 km', () => {
    const records = [
      { slug: 'a1', name: 'A1', lat: 24.860, lng: 67.010, source: 'osm', confidence: 'high', status: 'ok', forWalking: true },
      { slug: 'b1', name: 'B1', lat: 24.880, lng: 67.030, source: 'osm', confidence: 'high', status: 'ok', forWalking: true },
      { slug: 'a2', name: 'A2', lat: 24.950, lng: 67.150, source: 'osm', confidence: 'high', status: 'ok', forWalking: true },
      { slug: 'b2', name: 'B2', lat: 24.970, lng: 67.170, source: 'osm', confidence: 'high', status: 'ok', forWalking: true },
      { slug: 'mid', name: 'Mid', lat: null, lng: null, source: 'osm', confidence: 'low', status: 'unresolved', forWalking: false }
    ];
    const recordsBySlug = new Map(records.map((r) => [r.slug, r]));
    const routes = [
      { code: 'R-1', stops: [{ slug: 'a1' }, { slug: 'mid' }, { slug: 'b1' }] },
      { code: 'R-2', stops: [{ slug: 'a2' }, { slug: 'mid' }, { slug: 'b2' }] }
    ];

    interpolateUnresolvedStops(recordsBySlug, routes);
    expect(recordsBySlug.get('mid').lat).toBeNull();
    expect(recordsBySlug.get('mid').confidence).toBe('low');
  });

  test('CSV import validation parses valid latlng, skips empty and rejects invalid/out-of-bbox rows', () => {
    const csv = [
      'slug,name,routeCount,routeCodes,prevNeighbour,nextNeighbour,openStreetMapSearchUrl,latlng',
      'nipa-chorangi,NIPA Chorangi,10,R-2|G-3,Gulshan,Urdu College,https://osm.org,"24.9146, 67.0822"',
      'empty-stop,Empty Stop,5,R-1,A,B,https://osm.org,',
      'lahore-stop,Lahore Stop,3,R-1,A,B,https://osm.org,"31.5204, 74.3587"',
      'bad-format,Bad Format,2,R-1,A,B,https://osm.org,not-a-coord'
    ].join('\n');

    const res = mergeManualCsvContent(csv, { existing: { lat: 24.85, lng: 67.0 } });
    expect(res.addedOrUpdated).toBe(1);
    expect(res.skippedEmpty).toBe(1);
    expect(res.skippedInvalid).toHaveLength(2);
    expect(res.merged['nipa-chorangi']).toEqual({ lat: 24.9146, lng: 67.0822 });
    expect(res.merged.existing).toEqual({ lat: 24.85, lng: 67.0 });
  });

  test('mergeAliasCandidates merges unique Karachi candidates without duplicating coordinates', () => {
    const existing = [
      { lat: 24.9146, lng: 67.0822, confidence: 'low', osmUrl: 'https://osm.org/1', rank: 1 }
    ];
    const fromAlias = [
      { lat: 24.914601, lng: 67.082201, confidence: 'medium', osmUrl: 'https://osm.org/1-dup', rank: 2 },
      { lat: 24.8800, lng: 67.1500, confidence: 'high', osmUrl: 'https://osm.org/2', rank: 3 },
      { lat: 31.5204, lng: 74.3587, confidence: 'high', osmUrl: 'https://osm.org/lahore', rank: 3 }
    ];

    const merged = mergeAliasCandidates(existing, fromAlias);
    expect(merged).toHaveLength(2);
    expect(merged.map((c) => c.osmUrl)).toEqual(['https://osm.org/1', 'https://osm.org/2']);
  });

  test('buildManualJsonExport merges existing manual overrides with UI corrections and filters out-of-bbox', () => {
    const existing = {
      'stop-a': { lat: 24.86, lng: 67.01 },
      'stop-b': { lat: 24.90, lng: 67.05 }
    };
    const corrections = {
      'stop-b': { lat: 24.9123456, lng: 67.0654321 },
      'stop-c': { lat: 24.88, lng: 67.12 },
      'bad-stop': { lat: 33.68, lng: 73.04 } // Islamabad -> excluded
    };

    const exported = buildManualJsonExport(existing, corrections);
    expect(exported).toEqual({
      'stop-a': { lat: 24.86, lng: 67.01 },
      'stop-b': { lat: 24.912346, lng: 67.065432 },
      'stop-c': { lat: 24.88, lng: 67.12 }
    });
  });

  test('import-stops-csv validates name,slug,lat,lng rows, skips empty, rejects bad rows, and applies cleanly', () => {
    const existingBySlug = new Map([
      ['drigh-road-stop', { slug: 'drigh-road-stop', name: 'Drigh Road Stop', lat: null, lng: null, status: 'unresolved', confidence: 'low', routeCodes: ['EV-1', '51 (Thatta)'] }],
      ['jinnah-hospital', { slug: 'jinnah-hospital', name: 'Jinnah Hospital', lat: 24.858062, lng: 67.120325, status: 'ok', confidence: 'medium', routeCodes: ['C-1', '9-C'] }],
      ['chamra-chorangi', { slug: 'chamra-chorangi', name: 'Chamra Chorangi', lat: null, lng: null, status: 'unresolved', confidence: 'low', routeCodes: ['X-23'] }]
    ]);

    const csv = [
      'name,slug,lat,lng',
      'Drigh Road Stop,drigh-road-stop,24.8842,67.1289',
      'Jinnah Hospital,jinnah-hospital,24.8521,67.0442',
      'Chamra Chorangi,chamra-chorangi,,',
      'Bad Half,drigh-road-stop,24.88,',
      'Outside Karachi,drigh-road-stop,31.52,74.35',
      'Unknown Stop,unknown-slug-xyz,24.86,67.02'
    ].join('\n');

    const parsed = parseStopsCsv(csv, existingBySlug);
    expect(parsed.totalDataRows).toBe(6);
    expect(parsed.valid).toHaveLength(2);
    expect(parsed.skippedEmpty).toHaveLength(1);
    expect(parsed.invalid).toHaveLength(3);
    expect(parsed.valid[0]).toMatchObject({ slug: 'drigh-road-stop', lat: 24.8842, lng: 67.1289 });
    expect(parsed.valid[1].shiftKm).toBeGreaterThan(7);

    // applyImportToData does not mutate input objects and updates all 3 datasets cleanly
    const applied = applyImportToData({
      validRows: parsed.valid,
      manualData: {},
      coordsData: { stops: Array.from(existingBySlug.values()) },
      nearestData: { stops: [{ slug: 'jinnah-hospital', name: 'Jinnah Hospital', nameUr: null, coord: [24.858062, 67.120325], routeCodes: ['C-1', '9-C'] }] }
    });
    expect(applied.stats).toEqual({
      addedToCoords: 0,
      updatedInCoords: 2,
      addedToNearest: 1,
      updatedInNearest: 1
    });
    expect(applied.nextManual['drigh-road-stop']).toEqual({ lat: 24.8842, lng: 67.1289 });
    const drighCoord = applied.nextCoordsData.stops.find((s) => s.slug === 'drigh-road-stop');
    expect(drighCoord.status).toBe('ok');
    expect(drighCoord.confidence).toBe('manual');
    expect(drighCoord.source).toBe('manual');
    expect(applied.nextNearestData.stops.find((s) => s.slug === 'drigh-road-stop')?.coord).toEqual([24.8842, 67.1289]);
    // Original input unchanged (dry-run safety)
    expect(existingBySlug.get('drigh-road-stop').lat).toBeNull();
  });

  test('build-all-extended-routes preserves all trusted DB stops without silent pruning and protects X-23', () => {
    expect(PROTECTED_CONFIRMED_SLUGS.has('x-23')).toBe(true);

    const stopById = new Map([
      ['1', { _id: '1', slug: 'manzoor-colony', name: 'Manzoor Colony' }],
      ['2', { _id: '2', slug: 'drigh-road-stop', name: 'Drigh Road Stop' }],
      ['3', { _id: '3', slug: 'askari-park', name: 'Askari Park' }],
      ['4', { _id: '4', slug: 'qayyumabad', name: 'Qayyumabad' }]
    ]);
    const scBySlug = new Map([
      ['manzoor-colony', { slug: 'manzoor-colony', lat: 24.855, lng: 67.079, status: 'ok', confidence: 'route-consistent', source: 'osm' }],
      ['drigh-road-stop', { slug: 'drigh-road-stop', lat: null, lng: null, status: 'unresolved', confidence: 'low', source: 'osm' }],
      ['askari-park', { slug: 'askari-park', lat: 24.892, lng: 67.064, status: 'ok', confidence: 'high', source: 'osm' }],
      ['qayyumabad', { slug: 'qayyumabad', lat: 24.829, lng: 67.081, status: 'ok', confidence: 'high', source: 'osm' }]
    ]);

    const res = collectOrderedTrustedStops(
      [
        { stopId: '1', order: 1 },
        { stopId: '2', order: 2 },
        { stopId: '3', order: 3 },
        { stopId: '4', order: 4 }
      ],
      stopById,
      scBySlug
    );
    // Previously blacklisted stops (manzoor-colony, askari-park) are NOT silently dropped!
    expect(res.trusted.map((s) => s.slug)).toEqual(['manzoor-colony', 'askari-park', 'qayyumabad']);
    expect(res.excluded.map((s) => s.slug)).toEqual(['drigh-road-stop']);
  });
});
