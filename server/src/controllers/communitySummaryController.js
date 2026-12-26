const mongoose = require('mongoose');

const DAY_MS = 24 * 60 * 60 * 1000;
const REPORTED_FARE_WINDOW_DAYS = 90;
const REPORTED_FARE_MIN_REPORTS = 3;
const DEFAULT_REPORTS_COLLECTION = 'route_reports';
const ROUTE_SLUG_PATTERN = /^[a-z0-9-]{1,80}$/;

const COMMUNITY_SUMMARY_CACHE_HEADER =
  'public, max-age=60, s-maxage=300, stale-while-revalidate=1800';

function toValidTimestamp(value) {
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const ms = new Date(value).getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

function computeMedian(sortedValues) {
  const len = sortedValues.length;
  const mid = Math.floor(len / 2);
  if (len % 2 === 1) {
    return sortedValues[mid];
  }
  return Math.round((sortedValues[mid - 1] + sortedValues[mid]) / 2);
}

/**
 * Pure aggregator implementing the three approved Community-Verified Routes display rules:
 * 1. "Last confirmed" uses the report date (createdAt) of approved "running" reports only.
 * 2. If an approved "route_changed" report is newer than the last confirmation (or exists
 *    with no approved "running" report), status is "changed" instead of "confirmed".
 * 3. Reported fare uses approved "fare_paid" reports from the last 90 days only, minimum 3.
 *
 * Never returns user notes, clientDayKey, or raw report documents.
 */
function computeCommunitySummary(routeSlug, reports, nowMs = Date.now()) {
  const list = Array.isArray(reports) ? reports : [];
  const fareCutoffMs = nowMs - REPORTED_FARE_WINDOW_DAYS * DAY_MS;

  let lastConfirmedMs = null;
  let lastChangedMs = null;
  let confirmedReportCount = 0;
  let changedReportCount = 0;
  const recentApprovedFares = [];

  for (const report of list) {
    if (!report || report.status !== 'approved') continue;

    const ts = toValidTimestamp(report.createdAt);
    if (ts === null) continue;

    if (report.type === 'running') {
      confirmedReportCount += 1;
      if (lastConfirmedMs === null || ts > lastConfirmedMs) {
        lastConfirmedMs = ts;
      }
    } else if (report.type === 'route_changed') {
      changedReportCount += 1;
      if (lastChangedMs === null || ts > lastChangedMs) {
        lastChangedMs = ts;
      }
    } else if (report.type === 'fare_paid') {
      if (
        ts >= fareCutoffMs &&
        ts <= nowMs &&
        typeof report.farePaid === 'number' &&
        Number.isFinite(report.farePaid) &&
        report.farePaid > 0
      ) {
        recentApprovedFares.push(report.farePaid);
      }
    }
  }

  let status = 'unconfirmed';
  if (lastChangedMs !== null && (lastConfirmedMs === null || lastChangedMs > lastConfirmedMs)) {
    status = 'changed';
  } else if (lastConfirmedMs !== null) {
    status = 'confirmed';
  }

  let reportedFare = null;
  if (recentApprovedFares.length >= REPORTED_FARE_MIN_REPORTS) {
    recentApprovedFares.sort((a, b) => a - b);
    reportedFare = {
      min: recentApprovedFares[0],
      median: computeMedian(recentApprovedFares),
      max: recentApprovedFares[recentApprovedFares.length - 1],
      count: recentApprovedFares.length,
      windowDays: REPORTED_FARE_WINDOW_DAYS
    };
  }

  return {
    routeSlug,
    status,
    lastConfirmedAt: lastConfirmedMs !== null ? new Date(lastConfirmedMs).toISOString() : null,
    lastConfirmedDaysAgo:
      lastConfirmedMs !== null ? Math.max(0, Math.floor((nowMs - lastConfirmedMs) / DAY_MS)) : null,
    lastChangedAt: lastChangedMs !== null ? new Date(lastChangedMs).toISOString() : null,
    lastChangedDaysAgo:
      lastChangedMs !== null ? Math.max(0, Math.floor((nowMs - lastChangedMs) / DAY_MS)) : null,
    confirmedReportCount,
    changedReportCount,
    reportedFare
  };
}

function createGetRouteCommunitySummaryHandler(deps = {}) {
  const collectionName =
    deps.collectionName || process.env.ROUTE_REPORTS_COLLECTION || DEFAULT_REPORTS_COLLECTION;
  const now = deps.now || (() => Date.now());

  return async function getRouteCommunitySummary(req, res, next) {
    try {
      const slug = String(req.params.slug || '').trim().toLowerCase();
      if (!ROUTE_SLUG_PATTERN.test(slug)) {
        return res.status(400).json({
          error: { code: 'INVALID_SLUG', message: 'Invalid route slug' }
        });
      }

      const db = deps.getDb
        ? deps.getDb(req)
        : (req.app && req.app.locals && req.app.locals.db) ||
          (mongoose.connection && mongoose.connection.readyState === 1
            ? mongoose.connection.db
            : null);

      if (!db) {
        return res.status(503).json({
          error: { code: 'SERVICE_UNAVAILABLE', message: 'Database unavailable' }
        });
      }

      // Strictly read-only query; never project note or clientDayKey out of MongoDB.
      const approvedReports = await db
        .collection(collectionName)
        .find(
          { routeSlug: slug, status: 'approved' },
          { projection: { _id: 0, type: 1, farePaid: 1, status: 1, createdAt: 1 } }
        )
        .toArray();

      const summary = computeCommunitySummary(slug, approvedReports, now());
      res.set('Cache-Control', COMMUNITY_SUMMARY_CACHE_HEADER);
      return res.json(summary);
    } catch (err) {
      return next(err);
    }
  };
}

const getRouteCommunitySummary = createGetRouteCommunitySummaryHandler();

module.exports = {
  COMMUNITY_SUMMARY_CACHE_HEADER,
  REPORTED_FARE_WINDOW_DAYS,
  REPORTED_FARE_MIN_REPORTS,
  ROUTE_SLUG_PATTERN,
  computeCommunitySummary,
  createGetRouteCommunitySummaryHandler,
  getRouteCommunitySummary
};
