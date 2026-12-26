const {
  COMMUNITY_SUMMARY_CACHE_HEADER,
  computeCommunitySummary,
  createGetRouteCommunitySummaryHandler
} = require('../../src/controllers/communitySummaryController');

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW_MS = Date.parse('2026-12-25T12:00:00.000Z');

function daysAgo(days, extraMs = 0) {
  return new Date(NOW_MS - days * DAY_MS + extraMs);
}

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    set(key, value) {
      this.headers[key.toLowerCase()] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

describe('computeCommunitySummary — Rule 1: Last confirmed (approved running only)', () => {
  it('returns unconfirmed when no approved reports exist', () => {
    const summary = computeCommunitySummary('r-1', [], NOW_MS);
    expect(summary.status).toBe('unconfirmed');
    expect(summary.lastConfirmedAt).toBeNull();
    expect(summary.lastConfirmedDaysAgo).toBeNull();
    expect(summary.confirmedReportCount).toBe(0);
  });

  it('ignores pending, rejected, and fare_paid reports for last confirmation', () => {
    const summary = computeCommunitySummary(
      'r-1',
      [
        { type: 'running', status: 'pending', createdAt: daysAgo(1) },
        { type: 'running', status: 'rejected', createdAt: daysAgo(0) },
        { type: 'fare_paid', status: 'approved', farePaid: 50, createdAt: daysAgo(1) }
      ],
      NOW_MS
    );

    expect(summary.status).toBe('unconfirmed');
    expect(summary.lastConfirmedAt).toBeNull();
    expect(summary.lastConfirmedDaysAgo).toBeNull();
    expect(summary.confirmedReportCount).toBe(0);
  });

  it('uses the latest approved running report date', () => {
    const latest = daysAgo(3);
    const summary = computeCommunitySummary(
      'r-1',
      [
        { type: 'running', status: 'approved', createdAt: daysAgo(12) },
        { type: 'running', status: 'approved', createdAt: latest },
        { type: 'running', status: 'pending', createdAt: daysAgo(0) }
      ],
      NOW_MS
    );

    expect(summary.status).toBe('confirmed');
    expect(summary.lastConfirmedAt).toBe(latest.toISOString());
    expect(summary.lastConfirmedDaysAgo).toBe(3);
    expect(summary.confirmedReportCount).toBe(2);
  });
});

describe('computeCommunitySummary — Rule 2: Approved route_changed newer than confirmation', () => {
  it('returns changed when an approved route_changed report is newer than last confirmation', () => {
    const confirmedDate = daysAgo(10);
    const changedDate = daysAgo(2);

    const summary = computeCommunitySummary(
      'r-1',
      [
        { type: 'running', status: 'approved', createdAt: confirmedDate },
        { type: 'route_changed', status: 'approved', createdAt: changedDate, note: 'SECRET NOTE' }
      ],
      NOW_MS
    );

    expect(summary.status).toBe('changed');
    expect(summary.lastChangedAt).toBe(changedDate.toISOString());
    expect(summary.lastChangedDaysAgo).toBe(2);
    expect(summary.lastConfirmedAt).toBe(confirmedDate.toISOString());
    expect(summary.changedReportCount).toBe(1);
    expect(JSON.stringify(summary)).not.toContain('SECRET NOTE');
  });

  it('returns changed when an approved route_changed exists with no approved running report', () => {
    const summary = computeCommunitySummary(
      'r-1',
      [{ type: 'route_changed', status: 'approved', createdAt: daysAgo(4) }],
      NOW_MS
    );

    expect(summary.status).toBe('changed');
    expect(summary.lastConfirmedAt).toBeNull();
    expect(summary.lastChangedDaysAgo).toBe(4);
  });

  it('stays confirmed when a newer approved running report supersedes an older change report', () => {
    const summary = computeCommunitySummary(
      'r-1',
      [
        { type: 'route_changed', status: 'approved', createdAt: daysAgo(9) },
        { type: 'running', status: 'approved', createdAt: daysAgo(2) }
      ],
      NOW_MS
    );

    expect(summary.status).toBe('confirmed');
    expect(summary.lastConfirmedDaysAgo).toBe(2);
    expect(summary.lastChangedDaysAgo).toBe(9);
  });

  it('ignores pending/rejected route_changed reports and equal timestamps', () => {
    const sameTime = daysAgo(5);
    const summary = computeCommunitySummary(
      'r-1',
      [
        { type: 'running', status: 'approved', createdAt: sameTime },
        { type: 'route_changed', status: 'approved', createdAt: sameTime },
        { type: 'route_changed', status: 'pending', createdAt: daysAgo(1) },
        { type: 'route_changed', status: 'rejected', createdAt: daysAgo(0) }
      ],
      NOW_MS
    );

    expect(summary.status).toBe('confirmed');
    expect(summary.lastConfirmedDaysAgo).toBe(5);
  });
});

describe('computeCommunitySummary — Rule 3: Reported fare (approved, last 90 days, min 3)', () => {
  it('hides reported fare when fewer than 3 approved reports exist in the last 90 days', () => {
    const summary = computeCommunitySummary(
      'r-1',
      [
        { type: 'fare_paid', status: 'approved', farePaid: 50, createdAt: daysAgo(10) },
        { type: 'fare_paid', status: 'approved', farePaid: 60, createdAt: daysAgo(20) },
        { type: 'fare_paid', status: 'pending', farePaid: 55, createdAt: daysAgo(1) },
        { type: 'fare_paid', status: 'rejected', farePaid: 55, createdAt: daysAgo(2) }
      ],
      NOW_MS
    );

    expect(summary.reportedFare).toBeNull();
  });

  it('excludes approved fare reports older than 90 days and includes reports at the 90-day boundary', () => {
    const tooOld = computeCommunitySummary(
      'r-1',
      [
        { type: 'fare_paid', status: 'approved', farePaid: 50, createdAt: daysAgo(5) },
        { type: 'fare_paid', status: 'approved', farePaid: 60, createdAt: daysAgo(15) },
        { type: 'fare_paid', status: 'approved', farePaid: 40, createdAt: daysAgo(90, -1) }
      ],
      NOW_MS
    );
    expect(tooOld.reportedFare).toBeNull();

    const onBoundary = computeCommunitySummary(
      'r-1',
      [
        { type: 'fare_paid', status: 'approved', farePaid: 40, createdAt: daysAgo(90) },
        { type: 'fare_paid', status: 'approved', farePaid: 50, createdAt: daysAgo(20) },
        { type: 'fare_paid', status: 'approved', farePaid: 60, createdAt: daysAgo(5) }
      ],
      NOW_MS
    );
    expect(onBoundary.reportedFare).toEqual({
      min: 40,
      median: 50,
      max: 60,
      count: 3,
      windowDays: 90
    });
  });

  it('computes rounded median, min, max, and count for 4+ approved fare reports', () => {
    const summary = computeCommunitySummary(
      'r-1',
      [
        { type: 'fare_paid', status: 'approved', farePaid: 40, createdAt: daysAgo(3) },
        { type: 'fare_paid', status: 'approved', farePaid: 50, createdAt: daysAgo(8) },
        { type: 'fare_paid', status: 'approved', farePaid: 60, createdAt: daysAgo(12) },
        { type: 'fare_paid', status: 'approved', farePaid: 100, createdAt: daysAgo(30) }
      ],
      NOW_MS
    );

    expect(summary.reportedFare).toEqual({
      min: 40,
      median: 55,
      max: 100,
      count: 4,
      windowDays: 90
    });
  });
});

describe('GET /api/v1/routes/:slug/community-summary handler', () => {
  it('sets cache headers, queries approved only with safe projection, and never exposes notes', async () => {
    const findCalls = [];
    const mockDb = {
      collection(name) {
        expect(name).toBe('route_reports');
        return {
          find(filter, options) {
            findCalls.push({ filter, options });
            return {
              async toArray() {
                return [
                  {
                    type: 'running',
                    status: 'approved',
                    createdAt: daysAgo(2)
                  },
                  {
                    type: 'route_changed',
                    status: 'approved',
                    createdAt: daysAgo(5),
                    note: 'MUST_NOT_LEAK',
                    clientDayKey: 'HASH_MUST_NOT_LEAK'
                  }
                ];
              }
            };
          }
        };
      }
    };

    const handler = createGetRouteCommunitySummaryHandler({
      getDb: () => mockDb,
      now: () => NOW_MS
    });
    const res = createMockRes();
    const next = jest.fn();

    await handler({ params: { slug: 'r-1' } }, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe(COMMUNITY_SUMMARY_CACHE_HEADER);
    expect(findCalls[0]).toEqual({
      filter: { routeSlug: 'r-1', status: 'approved' },
      options: { projection: { _id: 0, type: 1, farePaid: 1, status: 1, createdAt: 1 } }
    });
    expect(res.body.status).toBe('confirmed');
    expect(JSON.stringify(res.body)).not.toContain('MUST_NOT_LEAK');
    expect(JSON.stringify(res.body)).not.toContain('HASH_MUST_NOT_LEAK');
  });

  it('rejects invalid slugs and returns 503 when DB is unavailable', async () => {
    const handler = createGetRouteCommunitySummaryHandler({
      getDb: () => null,
      now: () => NOW_MS
    });

    const badRes = createMockRes();
    await handler({ params: { slug: '../bad' } }, badRes, jest.fn());
    expect(badRes.statusCode).toBe(400);
    expect(badRes.body.error.code).toBe('INVALID_SLUG');

    const dbRes = createMockRes();
    await handler({ params: { slug: 'r-1' } }, dbRes, jest.fn());
    expect(dbRes.statusCode).toBe(503);
    expect(dbRes.body.error.code).toBe('SERVICE_UNAVAILABLE');
  });
});
