const { createGraphCache } = require('../../src/services/graphCache');

function sampleData(version) {
  return {
    stops: [
      { _id: 'A', slug: 'a', name: `Stop A v${version}`, isActive: true },
      { _id: 'B', slug: 'b', name: `Stop B v${version}`, isActive: true }
    ],
    routes: [
      {
        _id: `r${version}`,
        slug: `r${version}`,
        code: `R-${version}`,
        category: 'red_bus',
        categoryName: 'Red Bus',
        isBidirectional: true,
        fare: { min: 50, max: 100 },
        stopIds: ['A', 'B'],
        isActive: true
      }
    ]
  };
}

describe('graphCache stale-while-revalidate', () => {
  test('concurrent cold-start requests share a single build', async () => {
    let resolveLoader;
    const loader = jest.fn(
      () =>
        new Promise((resolve) => {
          resolveLoader = () => resolve(sampleData(1));
        })
    );
    const cache = createGraphCache({ loader, ttlMs: 1000 });

    const p1 = cache.getGraph();
    const p2 = cache.getGraph();
    const p3 = cache.getGraph();

    expect(loader).toHaveBeenCalledTimes(1);
    resolveLoader();

    const [g1, g2, g3] = await Promise.all([p1, p2, p3]);
    expect(g1).toBe(g2);
    expect(g2).toBe(g3);
    expect(g1.routes[0].code).toBe('R-1');
  });

  test('serves stale graph immediately after TTL and rebuilds in background', async () => {
    let currentTime = 1000;
    let version = 0;
    let resolveSecond;

    const loader = jest.fn(() => {
      version += 1;
      if (version === 1) {
        return Promise.resolve(sampleData(1));
      }
      return new Promise((resolve) => {
        resolveSecond = () => resolve(sampleData(2));
      });
    });

    const cache = createGraphCache({
      loader,
      ttlMs: 5000,
      now: () => currentTime
    });

    // Initial build
    const g1 = await cache.getGraph();
    expect(g1.routes[0].code).toBe('R-1');
    expect(loader).toHaveBeenCalledTimes(1);

    // Still fresh
    currentTime = 4000;
    const gFresh = await cache.getGraph();
    expect(gFresh).toBe(g1);
    expect(loader).toHaveBeenCalledTimes(1);

    // Past TTL: returns stale g1 immediately while kicking off background rebuild
    currentTime = 7000;
    const gStale = await cache.getGraph();
    expect(gStale).toBe(g1);
    expect(gStale.routes[0].code).toBe('R-1');
    expect(loader).toHaveBeenCalledTimes(2);

    // Finish background rebuild
    resolveSecond();
    await new Promise((r) => setImmediate(r));

    const gNew = await cache.getGraph();
    expect(gNew.routes[0].code).toBe('R-2');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('keeps old graph and logs warning if background rebuild fails', async () => {
    let currentTime = 1000;
    let calls = 0;
    const loader = jest.fn(async () => {
      calls += 1;
      if (calls === 1) return sampleData(1);
      throw new Error('Atlas timeout');
    });
    const logger = { info: jest.fn(), warn: jest.fn() };

    const cache = createGraphCache({
      loader,
      ttlMs: 5000,
      now: () => currentTime,
      logger
    });

    const g1 = await cache.getGraph();
    expect(g1.routes[0].code).toBe('R-1');

    // Past TTL -> triggers failing background rebuild
    currentTime = 7000;
    const gStale = await cache.getGraph();
    expect(gStale).toBe(g1);

    await new Promise((r) => setImmediate(r));

    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('Background graph rebuild failed, keeping existing graph: Atlas timeout')
    );
    const gAfterFail = await cache.getGraph();
    expect(gAfterFail.routes[0].code).toBe('R-1');
  });
});
