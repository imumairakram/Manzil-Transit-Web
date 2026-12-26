import type { RouteCommunitySummary } from '@/types/transit';

export const MIN_REPORTED_FARE_COUNT = 3;
export const REPORTED_FARE_WINDOW_DAYS = 90;

export type CommunityStatusDisplay =
  | { state: 'unconfirmed' }
  | { state: 'confirmed'; daysAgo: number }
  | { state: 'changed'; changedDaysAgo: number | null; lastConfirmedDaysAgo: number | null };

export type ReportedFareDisplay =
  | { mode: 'single'; amount: number; count: number; windowDays: number }
  | { mode: 'range'; min: number; max: number; median: number; count: number; windowDays: number }
  | null;

export interface CommunityDisplayModel {
  status: CommunityStatusDisplay;
  fare: ReportedFareDisplay;
}

function parseTimestamp(iso: string | null | undefined): number | null {
  if (!iso || typeof iso !== 'string') return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Pure client-side presentation guard implementing the three approved rules:
 * 1. Show "Last confirmed" only when approved "running" confirmation exists (no fake dates).
 * 2. Show "Riders reported a change" whenever an approved "route_changed" report is newer
 *    than the last confirmation (or exists without a confirmation).
 * 3. Show reported fare only when at least 3 approved reports exist within the 90-day window.
 */
export function getCommunityDisplayModel(
  summary: RouteCommunitySummary | null | undefined
): CommunityDisplayModel {
  if (!summary) {
    return { status: { state: 'unconfirmed' }, fare: null };
  }

  const confirmedMs = parseTimestamp(summary.lastConfirmedAt);
  const changedMs = parseTimestamp(summary.lastChangedAt);

  const changeIsNewer =
    changedMs !== null && (confirmedMs === null || changedMs > confirmedMs);

  let status: CommunityStatusDisplay = { state: 'unconfirmed' };
  if (summary.status === 'changed' || changeIsNewer) {
    status = {
      state: 'changed',
      changedDaysAgo:
        typeof summary.lastChangedDaysAgo === 'number' && summary.lastChangedDaysAgo >= 0
          ? Math.floor(summary.lastChangedDaysAgo)
          : null,
      lastConfirmedDaysAgo:
        confirmedMs !== null &&
        typeof summary.lastConfirmedDaysAgo === 'number' &&
        summary.lastConfirmedDaysAgo >= 0
          ? Math.floor(summary.lastConfirmedDaysAgo)
          : null
    };
  } else if (
    summary.status === 'confirmed' &&
    confirmedMs !== null &&
    typeof summary.lastConfirmedDaysAgo === 'number' &&
    Number.isFinite(summary.lastConfirmedDaysAgo) &&
    summary.lastConfirmedDaysAgo >= 0
  ) {
    status = {
      state: 'confirmed',
      daysAgo: Math.floor(summary.lastConfirmedDaysAgo)
    };
  }

  let fare: ReportedFareDisplay = null;
  const rf = summary.reportedFare;
  if (
    rf &&
    typeof rf.count === 'number' &&
    rf.count >= MIN_REPORTED_FARE_COUNT &&
    typeof rf.windowDays === 'number' &&
    rf.windowDays > 0 &&
    rf.windowDays <= REPORTED_FARE_WINDOW_DAYS &&
    typeof rf.min === 'number' &&
    Number.isFinite(rf.min) &&
    rf.min > 0 &&
    typeof rf.max === 'number' &&
    Number.isFinite(rf.max) &&
    rf.max >= rf.min &&
    typeof rf.median === 'number' &&
    Number.isFinite(rf.median) &&
    rf.median > 0
  ) {
    fare =
      rf.min === rf.max
        ? {
            mode: 'single',
            amount: rf.median,
            count: rf.count,
            windowDays: rf.windowDays
          }
        : {
            mode: 'range',
            min: rf.min,
            max: rf.max,
            median: rf.median,
            count: rf.count,
            windowDays: rf.windowDays
          };
  }

  return { status, fare };
}
