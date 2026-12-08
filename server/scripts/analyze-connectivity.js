const path = require('path');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const Route = require('../src/models/Route');
const Stop = require('../src/models/Stop');
const { buildGraph, findJourneys } = require('../src/services/journeyPlanner');

function computeComponents(graph, includeWalks) {
  const stopIds = Array.from(graph.stopsById.keys());
  const adj = new Map();
  for (const id of stopIds) adj.set(id, new Set());

  for (const r of graph.routes) {
    const validIds = r.stopIds.filter((id) => graph.stopsById.has(id));
    for (let i = 0; i < validIds.length - 1; i++) {
      const u = validIds[i];
      const v = validIds[i + 1];
      adj.get(u).add(v);
      adj.get(v).add(u);
    }
  }

  if (includeWalks) {
    for (const [id, relSet] of graph.relatedMap.entries()) {
      for (const rel of relSet) {
        adj.get(id).add(rel);
        adj.get(rel).add(id);
      }
    }
  }

  const visited = new Set();
  const components = [];
  for (const id of stopIds) {
    if (visited.has(id)) continue;
    const comp = [];
    const queue = [id];
    visited.add(id);
    while (queue.length > 0) {
      const cur = queue.shift();
      comp.push(cur);
      for (const nxt of adj.get(cur)) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }
    components.push(comp);
  }

  components.sort((a, b) => b.length - a.length);
  return {
    totalStops: stopIds.length,
    componentCount: components.length,
    largestSize: components[0]?.length || 0,
    components
  };
}

function formatJourneyText(fromStop, toStop, journey) {
  const parts = journey.legs.map((leg) => {
    if (leg.type === 'walk') {
      return `walk from ${leg.from.name} to ${leg.to.name}`;
    }
    return `Take ${leg.route.code} (${leg.route.category}) from ${leg.boardAt.name} to ${leg.alightAt.name} (${leg.stopsBetween} stops)`;
  });
  return `${fromStop.name} -> ${toStop.name} [${journey.buses} buses, ${journey.transfers} transfers, ${journey.totalStops} stops, Est. Rs ${journey.fare.min}-${journey.fare.max}]: ${parts.join(', then ')}`;
}

function percentile(sortedArr, p) {
  if (sortedArr.length === 0) return 0;
  const idx = Math.min(sortedArr.length - 1, Math.ceil((p / 100) * sortedArr.length) - 1);
  return sortedArr[idx];
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function samplePairs(poolA, poolB, count, rand) {
  const pairs = [];
  const seen = new Set();
  while (pairs.length < count) {
    const a = poolA[Math.floor(rand() * poolA.length)];
    const b = poolB[Math.floor(rand() * poolB.length)];
    if (String(a._id) === String(b._id)) continue;
    const key = `${a._id}:${b._id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pairs.push([a, b]);
  }
  return pairs;
}

function evaluatePairs(graph, pairs) {
  let directCount = 0;
  let oneTransferCount = 0;
  let twoTransferCount = 0;
  let unreachableCount = 0;
  let walkingUsedCount = 0;
  const timingsMs = [];
  const threeBusExamples = [];
  const unreachableExamples = [];

  for (const [fromStop, toStop] of pairs) {
    const s0 = performance.now();
    const journeys = findJourneys(graph, fromStop._id, toStop._id, { maxTransfers: 2, limit: 5 });
    const dt = performance.now() - s0;
    timingsMs.push(dt);

    if (journeys.length === 0) {
      unreachableCount++;
      if (unreachableExamples.length < 10) {
        unreachableExamples.push(
          `${fromStop.name} (routeCount=${fromStop.routeCount ?? 0}) -> ${toStop.name} (routeCount=${toStop.routeCount ?? 0})`
        );
      }
    } else {
      const best = journeys[0];
      const hasWalk = best.legs.some((l) => l.type === 'walk');
      if (hasWalk) walkingUsedCount++;

      if (best.transfers === 0) {
        directCount++;
      } else if (best.transfers === 1) {
        oneTransferCount++;
      } else {
        twoTransferCount++;
        if (threeBusExamples.length < 5) {
          threeBusExamples.push(formatJourneyText(fromStop, toStop, best));
        }
      }
    }
  }

  const foundCount = pairs.length - unreachableCount;
  const pct = (n, denom = pairs.length) => (denom === 0 ? '0.0' : ((n / denom) * 100).toFixed(1));
  timingsMs.sort((a, b) => a - b);

  return {
    total: pairs.length,
    directCount,
    oneTransferCount,
    twoTransferCount,
    unreachableCount,
    foundCount,
    walkingUsedCount,
    pctDirect: pct(directCount),
    pct1Transfer: pct(oneTransferCount),
    pct2Transfer: pct(twoTransferCount),
    pctUnreachable: pct(unreachableCount),
    pctWalkOfFound: pct(walkingUsedCount, foundCount),
    p50: percentile(timingsMs, 50).toFixed(2),
    p95: percentile(timingsMs, 95).toFixed(2),
    threeBusExamples,
    unreachableExamples
  };
}

function printGroupStats(title, stats) {
  console.log(`\n--- ${title} (${stats.total} pairs) ---`);
  console.log(`Direct (0 transfers): ${stats.directCount} (${stats.pctDirect}%)`);
  console.log(`1 transfer (2 buses): ${stats.oneTransferCount} (${stats.pct1Transfer}%)`);
  console.log(`2 transfers (3 buses): ${stats.twoTransferCount} (${stats.pct2Transfer}%)`);
  console.log(`Unreachable:          ${stats.unreachableCount} (${stats.pctUnreachable}%)`);
  console.log(`Walking transfer used: ${stats.walkingUsedCount} / ${stats.foundCount} found journeys (${stats.pctWalkOfFound}%)`);
  console.log(`Timing: p50 = ${stats.p50} ms, p95 = ${stats.p95} ms`);
}

async function main() {
  const MONGO_URI = process.env.MONGO_URI;
  const DB_NAME = process.env.DB_NAME || 'manzil_db';
  if (!MONGO_URI) {
    throw new Error('MONGO_URI is not set in server/.env');
  }

  await mongoose.connect(MONGO_URI, { dbName: DB_NAME, serverSelectionTimeoutMS: 10000 });

  const t0 = Date.now();
  const [routes, stops] = await Promise.all([
    Route.find({ isActive: true })
      .select('slug code category categoryName categoryShort womenOnly isBidirectional fare stopIds stops isActive')
      .lean(),
    Stop.find({ isActive: true })
      .select('slug name normalized routeCount relatedStopIds isActive')
      .lean()
  ]);

  const graph = buildGraph(routes, stops);
  const buildMs = Date.now() - t0;

  console.log(`Graph: ${graph.stopsById.size} active stops, ${graph.routes.length} active routes (built in ${buildMs}ms)`);

  // Connected components
  const withoutWalks = computeComponents(graph, false);
  const withWalks = computeComponents(graph, true);
  console.log('\n--- Connected Components ---');
  console.log(`Without walking transfers: ${withoutWalks.componentCount} components, largest = ${withoutWalks.largestSize} / ${withoutWalks.totalStops} stops`);
  console.log(`With walking transfers:    ${withWalks.componentCount} components, largest = ${withWalks.largestSize} / ${withWalks.totalStops} stops`);

  // List stops outside the largest component without walking transfers, with their route codes
  const outsideIds = withoutWalks.components.slice(1).flat();
  console.log(`\n--- Stops outside largest component without walking transfers (${outsideIds.length} stops) ---`);
  for (const id of outsideIds) {
    const stop = graph.stopsById.get(id);
    const routeIndices = new Set((graph.stopToRoutes.get(id) || []).map((e) => e.routeIdx));
    const codes = Array.from(routeIndices).map((idx) => graph.routes[idx].code);
    console.log(`- ${stop.name} (${stop.slug}, routeCount=${stop.routeCount}): routes [${codes.join(', ')}]`);
  }

  const rand = mulberry32(42);

  // Sample 1: 2000 random pairs from ALL 700 stops
  const allPairs = samplePairs(stops, stops, 2000, rand);
  const allStats = evaluatePairs(graph, allPairs);
  printGroupStats('Sample 1: All 700 Stops', allStats);

  // Sample 2: 500 random pairs where at least one stop has routeCount <= 2
  const lowDegreeStops = stops.filter((s) => (s.routeCount ?? 0) <= 2);
  const lowDegPairsRaw = samplePairs(lowDegreeStops, stops, 500, rand).map(([a, b]) =>
    rand() < 0.5 ? [a, b] : [b, a]
  );
  const lowDegStats = evaluatePairs(graph, lowDegPairsRaw);
  printGroupStats('Sample 2: At Least One Stop with routeCount <= 2', lowDegStats);

  // Merge examples from both samples
  const threeBusExamples = [...allStats.threeBusExamples, ...lowDegStats.threeBusExamples].slice(0, 5);
  console.log('\n--- 5 Real 3-Bus (2-Transfer) Examples ---');
  threeBusExamples.forEach((txt, idx) => console.log(`${idx + 1}. ${txt}`));

  const unreachableExamples = [...allStats.unreachableExamples, ...lowDegStats.unreachableExamples].slice(0, 10);
  console.log('\n--- Up to 10 Unreachable Pairs ---');
  unreachableExamples.forEach((txt, idx) => console.log(`${idx + 1}. ${txt}`));

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
