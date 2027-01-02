const fs = require('fs');
const path = require('path');
const Route = require('../models/Route');
const Stop = require('../models/Stop');
const { buildGraph, TRUSTED_COORD_CONFIDENCES } = require('./journeyPlanner');

const GRAPH_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

function loadTrustedStopCoordinates() {
  const filePath = path.resolve(__dirname, '../../scripts/data/stop-coordinates.json');
  const map = new Map();
  try {
    if (!fs.existsSync(filePath)) return map;
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.stops) ? raw.stops : [];
    for (const s of list) {
      if (
        s &&
        s.slug &&
        s.status === 'ok' &&
        TRUSTED_COORD_CONFIDENCES.has(s.confidence) &&
        Number.isFinite(s.lat) &&
        Number.isFinite(s.lng)
      ) {
        map.set(s.slug, { coord: [s.lat, s.lng], confidence: s.confidence, trusted: true });
      }
    }
  } catch {
    // Graceful fallback if static coordinate file is unavailable
  }
  return map;
}

function loadRouteMapPolylines() {
  const files = [
    path.resolve(__dirname, '../../../client/src/data/karachi-bus-map.json'),
    path.resolve(__dirname, '../../../client/src/data/karachi-bus-map-extended.json')
  ];
  const routes = [];
  for (const filePath of files) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (Array.isArray(raw?.routes)) {
        routes.push(...raw.routes);
      }
    } catch {
      // Optional in server-only deploys; planner falls back to stop-coordinate distance estimation
    }
  }
  return routes;
}

async function defaultLoader() {
  const [routes, stops] = await Promise.all([
    Route.find({ isActive: true })
      .select('slug code category categoryName categoryShort womenOnly isBidirectional fare stopIds stops isActive')
      .lean(),
    Stop.find({ isActive: true })
      .select('slug name normalized routeCount relatedStopIds location locationConfidence isActive')
      .lean()
  ]);
  return {
    routes,
    stops,
    stopCoordsBySlug: loadTrustedStopCoordinates(),
    mapRoutes: loadRouteMapPolylines()
  };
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
      const { routes, stops, stopCoordsBySlug, mapRoutes } = await loader();
      const graph = buildGraph(routes, stops, { stopCoordsBySlug, mapRoutes });
      cachedGraph = graph;
      builtAt = now();

      if (process.env.NODE_ENV !== 'test') {
        const elapsed = now() - startMs;
        logger.info(
          `[journeyPlanner] Built transit graph in ${elapsed}ms (${graph.stopsById.size} stops, ${graph.routes.length} routes, geo=${graph.hasGeo})`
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
  loadTrustedStopCoordinates,
  loadRouteMapPolylines,
  createGraphCache,
  getGraph: defaultCache.getGraph,
  invalidateGraph: defaultCache.invalidateGraph
};
