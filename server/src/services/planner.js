const Stop = require('../models/Stop');
const Route = require('../models/Route');
const { normalize } = require('../utils/normalize');
const { computeFuzzyDistance } = require('../utils/fuzzy');
const { createError } = require('../middleware/errorHandler');
const { getGraph } = require('./graphCache');
const { findJourneys } = require('./journeyPlanner');

async function resolveStop(query, fieldName) {
  const raw = String(query || '').trim();
  if (!raw) {
    throw createError(400, 'VALIDATION_ERROR', `Missing required parameter: ${fieldName}`);
  }

  // 1. Exact slug
  const bySlug = await Stop.findOne({ slug: raw.toLowerCase(), isActive: true }).lean();
  if (bySlug) return bySlug;

  // 2. Exact normalized name
  const norm = normalize(raw);
  const byNorm = await Stop.find({ normalized: norm, isActive: true }).lean();
  if (byNorm.length === 1) return byNorm[0];
  if (byNorm.length > 1) {
    throw createError(400, 'VALIDATION_ERROR', `Ambiguous stop for ${fieldName}`, {
      field: fieldName,
      candidates: byNorm.map((s) => ({ _id: s._id, slug: s.slug, name: s.name }))
    });
  }

  // 3. Alias / searchTerms match
  const byAlias = await Stop.find({
    $or: [{ searchTerms: norm }, { aliases: new RegExp(`^${raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }],
    isActive: true
  }).lean();

  if (byAlias.length === 1) return byAlias[0];
  if (byAlias.length > 1) {
    throw createError(400, 'VALIDATION_ERROR', `Ambiguous stop for ${fieldName}`, {
      field: fieldName,
      candidates: byAlias.map((s) => ({ _id: s._id, slug: s.slug, name: s.name }))
    });
  }

  // 4. Fuzzy 1-2 character typo auto-correction ("Do you mean: ...")
  if (norm.length >= 3) {
    const allStops = await Stop.find({ isActive: true }).lean();
    const fuzzyHits = [];
    for (const s of allStops) {
      let bestDist = computeFuzzyDistance(raw, s.name);
      if (Array.isArray(s.aliases)) {
        for (const alias of s.aliases) {
          const ad = computeFuzzyDistance(raw, alias);
          if (ad !== null && (bestDist === null || ad < bestDist)) {
            bestDist = ad;
          }
        }
      }
      if (bestDist !== null) {
        fuzzyHits.push({ stop: s, dist: bestDist });
      }
    }
    fuzzyHits.sort(
      (a, b) =>
        a.dist - b.dist ||
        (b.stop.routeCount || 0) - (a.stop.routeCount || 0) ||
        a.stop.name.localeCompare(b.stop.name)
    );
    if (fuzzyHits.length > 0) {
      return { ...fuzzyHits[0].stop, _autoCorrectedFrom: raw };
    }
  }

  throw createError(404, 'NOT_FOUND', `Stop not found for ${fieldName}: ${raw}`);
}

function evaluateRouteDirection(route, fromId, toId, fromSlug = null, toSlug = null) {
  const ids = (route.stopIds || []).map((id) => String(id));
  const fromIdx = ids.indexOf(String(fromId));
  const toIdx = ids.indexOf(String(toId));
  if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return null;

  if (fromIdx < toIdx) {
    return {
      direction: 'forward',
      stopsBetween: toIdx - fromIdx,
      boardAt: route.stops[fromIdx]?.name,
      alightAt: route.stops[toIdx]?.name,
      ...(fromSlug ? { boardAtSlug: fromSlug } : {}),
      ...(toSlug ? { alightAtSlug: toSlug } : {})
    };
  }
  if (route.isBidirectional && fromIdx > toIdx) {
    return {
      direction: 'reverse',
      stopsBetween: fromIdx - toIdx,
      boardAt: route.stops[fromIdx]?.name,
      alightAt: route.stops[toIdx]?.name,
      ...(fromSlug ? { boardAtSlug: fromSlug } : {}),
      ...(toSlug ? { alightAtSlug: toSlug } : {})
    };
  }
  return null;
}

function formatPlanEntry(route, evalResult, extra = {}) {
  return {
    route: {
      _id: route._id,
      code: route.code,
      slug: route.slug,
      category: route.category,
      categoryName: route.categoryName,
      categoryShort: route.categoryShort,
      womenOnly: route.womenOnly,
      isBidirectional: route.isBidirectional,
      stopCount: route.stopCount
    },
    boardAt: evalResult.boardAt,
    alightAt: evalResult.alightAt,
    ...(evalResult.boardAtSlug ? { boardAtSlug: evalResult.boardAtSlug } : {}),
    ...(evalResult.alightAtSlug ? { alightAtSlug: evalResult.alightAtSlug } : {}),
    stopsBetween: evalResult.stopsBetween,
    direction: evalResult.direction,
    fare: route.fare,
    ...extra
  };
}

async function planJourney({
  from,
  to,
  womenOnly = false,
  sort = 'stops',
  maxTransfers = 2,
  includeTransfers = false
}) {
  const fromStop = await resolveStop(from, 'from');
  const toStop = await resolveStop(to, 'to');

  if (String(fromStop._id) === String(toStop._id)) {
    throw createError(400, 'VALIDATION_ERROR', 'Origin and destination stops must be different.');
  }

  const baseFilter = { isActive: true };
  if (womenOnly) baseFilter.womenOnly = true;

  // Direct routes
  const directCandidates = await Route.find({
    ...baseFilter,
    stopIds: { $all: [fromStop._id, toStop._id] }
  }).lean();

  const results = [];
  const directRouteIds = new Set();

  for (const r of directCandidates) {
    const ev = evaluateRouteDirection(r, fromStop._id, toStop._id, fromStop.slug, toStop.slug);
    if (ev) {
      directRouteIds.add(String(r._id));
      results.push(formatPlanEntry(r, ev));
    }
  }

  const sortFn =
    sort === 'fare'
      ? (a, b) => (a.fare?.min || 0) - (b.fare?.min || 0) || a.stopsBetween - b.stopsBetween
      : (a, b) => a.stopsBetween - b.stopsBetween || (a.fare?.min || 0) - (b.fare?.min || 0);

  const MAX_OPTIONS = 2;

  results.sort(sortFn);
  const topResults = results.slice(0, MAX_OPTIONS);

  // Secondary: viaRelatedStops
  const fromRelatedIds = (fromStop.relatedStopIds || []).map((id) => String(id));
  const toRelatedIds = (toStop.relatedStopIds || []).map((id) => String(id));
  const viaRelatedStops = [];

  if (fromRelatedIds.length > 0 || toRelatedIds.length > 0) {
    const allFromIds = [fromStop._id, ...(fromStop.relatedStopIds || [])];
    const allToIds = [toStop._id, ...(toStop.relatedStopIds || [])];

    const relatedCandidates = await Route.find({
      ...baseFilter,
      stopIds: { $in: allFromIds }
    }).lean();

    const relatedStopsDocs = await Stop.find({
      _id: { $in: [...(fromStop.relatedStopIds || []), ...(toStop.relatedStopIds || [])] }
    }).lean();
    const relatedNameMap = new Map(relatedStopsDocs.map((s) => [String(s._id), s.name]));
    const relatedSlugMap = new Map([
      [String(fromStop._id), fromStop.slug],
      [String(toStop._id), toStop.slug],
      ...relatedStopsDocs.map((s) => [String(s._id), s.slug])
    ]);

    for (const r of relatedCandidates) {
      if (directRouteIds.has(String(r._id))) continue;
      const rIds = new Set((r.stopIds || []).map((id) => String(id)));

      let matched = null;
      let viaLabel = null;

      for (const fId of allFromIds) {
        if (!rIds.has(String(fId))) continue;
        for (const tId of allToIds) {
          if (!rIds.has(String(tId))) continue;
          if (String(fId) === String(fromStop._id) && String(tId) === String(toStop._id)) continue;
          const ev = evaluateRouteDirection(
            r,
            fId,
            tId,
            relatedSlugMap.get(String(fId)),
            relatedSlugMap.get(String(tId))
          );
          if (ev) {
            matched = ev;
            const usedRelName =
              String(fId) !== String(fromStop._id)
                ? relatedNameMap.get(String(fId))
                : relatedNameMap.get(String(tId));
            viaLabel = usedRelName ? `via ${usedRelName}` : 'via related stop';
            break;
          }
        }
        if (matched) break;
      }

      if (matched) {
        directRouteIds.add(String(r._id));
        viaRelatedStops.push(formatPlanEntry(r, matched, { viaLabel }));
      }
    }

    viaRelatedStops.sort(sortFn);
  }
  const topRelatedStops = viaRelatedStops.slice(0, MAX_OPTIONS);

  // Empty state suggestions
  let suggestions = [];
  if (topResults.length === 0) {
    const sugIds = [...(fromStop.relatedStopIds || []), ...(toStop.relatedStopIds || [])].slice(0, 5);
    if (sugIds.length > 0) {
      const sugDocs = await Stop.find({ _id: { $in: sugIds } })
        .select('slug name')
        .lean();
      suggestions = sugDocs;
    }
  }

  // Multi-bus journeys: fill remaining slots up to MAX_OPTIONS (2 shortest options total),
  // or compute up to MAX_OPTIONS when includeTransfers=1.
  let journeys = [];
  const remainingSlots = MAX_OPTIONS - topResults.length;
  if (remainingSlots > 0 || includeTransfers) {
    const graph = await getGraph();
    const directSlugs = new Set(topResults.map((r) => r.route.slug));
    const rawJourneys = findJourneys(graph, fromStop._id, toStop._id, {
      maxTransfers,
      womenOnly,
      limit: MAX_OPTIONS + directSlugs.size
    });
    const filtered = rawJourneys.filter(
      (j) => !(j.buses === 1 && j.legs[0]?.type === 'bus' && directSlugs.has(j.legs[0].route.slug))
    );
    journeys = filtered.slice(0, remainingSlots > 0 ? remainingSlots : MAX_OPTIONS);
  }

  const autoCorrected = {};
  if (fromStop._autoCorrectedFrom) {
    autoCorrected.from = { original: fromStop._autoCorrectedFrom, corrected: fromStop.name };
  }
  if (toStop._autoCorrectedFrom) {
    autoCorrected.to = { original: toStop._autoCorrectedFrom, corrected: toStop.name };
  }

  return {
    from: { _id: fromStop._id, slug: fromStop.slug, name: fromStop.name },
    to: { _id: toStop._id, slug: toStop.slug, name: toStop.name },
    count: topResults.length,
    results: topResults,
    viaRelatedStops: topRelatedStops,
    journeys,
    ...(Object.keys(autoCorrected).length > 0 ? { autoCorrected } : {}),
    ...(topResults.length === 0 ? { suggestions } : {}),
    ...(topResults.length === 0 && journeys.length === 0 ? { reason: 'no_connection_found' } : {})
  };
}

module.exports = {
  resolveStop,
  evaluateRouteDirection,
  planJourney
};
