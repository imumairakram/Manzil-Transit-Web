import { describe, expect, it } from 'vitest';
import type { RouteCommunitySummary } from '@/types/transit';
import { getCommunityDisplayModel } from './communityReportDisplay';

function makeSummary(
  overrides: Partial<RouteCommunitySummary> = {}
): RouteCommunitySummary {
  return {
    routeSlug: 'r-1',
    status: 'unconfirmed',
    lastConfirmedAt: null,
    lastConfirmedDaysAgo: null,
    lastChangedAt: null,
    lastChangedDaysAgo: null,
    confirmedReportCount: 0,
    changedReportCount: 0,
    reportedFare: null,
    ...overrides
  };
}

describe('getCommunityDisplayModel', () => {
  it('Rule 1: shows unconfirmed when summary is null, empty, or lacks a real confirmation date', () => {
    expect(getCommunityDisplayModel(null).status).toEqual({ state: 'unconfirmed' });
    expect(getCommunityDisplayModel(makeSummary()).status).toEqual({ state: 'unconfirmed' });

    // Defensively reject a "confirmed" status with no real timestamp
    expect(
      getCommunityDisplayModel(
        makeSummary({ status: 'confirmed', lastConfirmedAt: null, lastConfirmedDaysAgo: 0 })
      ).status
    ).toEqual({ state: 'unconfirmed' });
  });

  it('Rule 1: shows confirmed with exact day count when approved running date exists', () => {
    expect(
      getCommunityDisplayModel(
        makeSummary({
          status: 'confirmed',
          lastConfirmedAt: '2026-12-25T00:00:00.000Z',
          lastConfirmedDaysAgo: 0,
          confirmedReportCount: 2
        })
      ).status
    ).toEqual({ state: 'confirmed', daysAgo: 0 });

    expect(
      getCommunityDisplayModel(
        makeSummary({
          status: 'confirmed',
          lastConfirmedAt: '2026-12-20T00:00:00.000Z',
          lastConfirmedDaysAgo: 5,
          confirmedReportCount: 1
        })
      ).status
    ).toEqual({ state: 'confirmed', daysAgo: 5 });
  });

  it('Rule 2: shows changed instead of confirmed when an approved route_changed is newer', () => {
    expect(
      getCommunityDisplayModel(
        makeSummary({
          status: 'changed',
          lastConfirmedAt: '2026-12-10T00:00:00.000Z',
          lastConfirmedDaysAgo: 15,
          lastChangedAt: '2026-12-23T00:00:00.000Z',
          lastChangedDaysAgo: 2,
          confirmedReportCount: 1,
          changedReportCount: 1
        })
      ).status
    ).toEqual({
      state: 'changed',
      changedDaysAgo: 2,
      lastConfirmedDaysAgo: 15
    });

    // Even if server status mistakenly said confirmed, client guard enforces Rule 2
    expect(
      getCommunityDisplayModel(
        makeSummary({
          status: 'confirmed',
          lastConfirmedAt: '2026-12-10T00:00:00.000Z',
          lastConfirmedDaysAgo: 15,
          lastChangedAt: '2026-12-24T00:00:00.000Z',
          lastChangedDaysAgo: 1
        })
      ).status.state
    ).toBe('changed');
  });

  it('Rule 3: hides reported fare below 3 reports or outside the 90-day window', () => {
    expect(
      getCommunityDisplayModel(
        makeSummary({
          reportedFare: { min: 50, median: 50, max: 50, count: 2, windowDays: 90 }
        })
      ).fare
    ).toBeNull();

    expect(
      getCommunityDisplayModel(
        makeSummary({
          reportedFare: { min: 50, median: 50, max: 50, count: 5, windowDays: 120 }
        })
      ).fare
    ).toBeNull();
  });

  it('Rule 3: formats single amount and range when 3+ approved reports exist within 90 days', () => {
    expect(
      getCommunityDisplayModel(
        makeSummary({
          reportedFare: { min: 50, median: 50, max: 50, count: 3, windowDays: 90 }
        })
      ).fare
    ).toEqual({ mode: 'single', amount: 50, count: 3, windowDays: 90 });

    expect(
      getCommunityDisplayModel(
        makeSummary({
          reportedFare: { min: 40, median: 50, max: 60, count: 4, windowDays: 90 }
        })
      ).fare
    ).toEqual({ mode: 'range', min: 40, max: 60, median: 50, count: 4, windowDays: 90 });
  });
});
