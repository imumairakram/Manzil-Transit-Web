const Route = require('../models/Route');
const Stop = require('../models/Stop');
const { buildGraph } = require('./journeyPlanner');

const GRAPH_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

async function defaultLoader() {
  const [routes, stops] = await Promise.all([
    Route.find({ isActive: true })
      .select('slug code category categoryName categoryShort womenOnly isBidirectional fare stopIds stops isActive')
      .lean(),
    Stop.find({ isActive: true })
      .select('slug name normalized routeCount relatedStopIds isActive')
      .lean()
  ]);
  return { routes, stops };
}

function createGraphCache({
  loader = defaultLoader,
  ttlMs = GRAPH_TTL_MS,
  now = () => Date.now(),
  logger = console
} = {}) {
  let cachedGraph = null;
  let builtAt = 0;
  let inFlightPromise = null;

  async function runBuild({ keepExistingOnError }) {
    try {
      const startMs = now();
      const { routes, stops } = await loader();
      const graph = buildGraph(routes, stops);
      cachedGraph = graph;
      builtAt = now();

      if (process.env.NODE_ENV !== 'test') {
        const elapsed = now() - startMs;
        logger.info(
          `[journeyPlanner] Built transit graph in ${elapsed}ms (${graph.stopsById.size} stops, ${graph.routes.length} routes)`
        );
      }
      return graph;
    } catch (err) {
      if (keepExistingOnError && cachedGraph !== null) {
        logger.warn(
          `[journeyPlanner] Background graph rebuild failed, keeping existing graph: ${err?.message || err}`
        );
        return cachedGraph;
      }
      throw err;
    } finally {
      inFlightPromise = null;
    }
  }

  async function getGraph({ forceRebuild = false } = {}) {
    if (forceRebuild) {
      if (!inFlightPromise) {
        inFlightPromise = runBuild({ keepExistingOnError: cachedGraph !== null });
      }
      return inFlightPromise;
    }

    if (cachedGraph !== null) {
      const age = now() - builtAt;
      if (age >= ttlMs && !inFlightPromise) {
        // Stale-while-revalidate: trigger background rebuild, return existing immediately
        inFlightPromise = runBuild({ keepExistingOnError: true }).catch(() => cachedGraph);
      }
      return cachedGraph;
    }

    // Cold start: wait for the first build (no duplicate builds)
    if (!inFlightPromise) {
      inFlightPromise = runBuild({ keepExistingOnError: false });
    }
    return inFlightPromise;
  }

  function invalidateGraph() {
    cachedGraph = null;
    builtAt = 0;
  }

  function getState() {
    return {
      hasGraph: cachedGraph !== null,
      builtAt,
      isRebuilding: inFlightPromise !== null
    };
  }

  return {
    getGraph,
    invalidateGraph,
    getState
  };
}

const defaultCache = createGraphCache();

module.exports = {
  GRAPH_TTL_MS,
  createGraphCache,
  getGraph: defaultCache.getGraph,
  invalidateGraph: defaultCache.invalidateGraph
};
