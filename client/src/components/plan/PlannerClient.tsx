'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ArrowLeftRight, ArrowRight, AlertTriangle, Bus, Footprints, MapPin } from 'lucide-react';
import { Link, useRouter } from '@/i18n/routing';
import { StopCombobox } from '@/components/search/StopCombobox';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { SaveButton } from '@/components/saved/SaveButton';
import { toStopSlug } from '@/utils/routeSlice';
import type { JourneyOption, PlanResponse, PlanResultEntry } from '@/types/transit';

const CODE_BADGE_STYLE: Record<string, string> = {
  red_bus: 'bg-red-700 text-white',
  ev_bus: 'bg-emerald-700 text-white',
  pink_bus: 'bg-pink-700 text-white',
  brt: 'bg-sky-700 text-white',
  double_decker: 'bg-violet-700 text-white',
  mini_bus: 'bg-amber-700 text-white',
  coach: 'bg-indigo-700 text-white',
  named_route: 'bg-slate-700 text-white',
  other: 'bg-slate-700 text-white'
};

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5000/api/v1';

interface CandidateStop {
  _id: string;
  slug: string;
  name: string;
}

export function PlannerClient() {
  const t = useTranslations('planner');
  const tRoutes = useTranslations('routes');
  const router = useRouter();
  const searchParams = useSearchParams();

  const urlFrom = searchParams.get('from') || '';
  const urlTo = searchParams.get('to') || '';
  const urlWomenOnly = searchParams.get('womenOnly') === 'true';
  const urlSort = searchParams.get('sort') === 'fare' ? 'fare' : 'stops';

  const [fromInput, setFromInput] = useState(urlFrom);
  const [toInput, setToInput] = useState(urlTo);
  const [fromSlug, setFromSlug] = useState(urlFrom);
  const [toSlug, setToSlug] = useState(urlTo);
  const [womenOnly, setWomenOnly] = useState(urlWomenOnly);
  const [sort, setSort] = useState<'stops' | 'fare'>(urlSort);

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<PlanResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<{ field: string; list: CandidateStop[] } | null>(null);

  const runPlan = useCallback(async (f: string, toVal: string, w: boolean, s: 'stops' | 'fare') => {
    if (!f.trim() || !toVal.trim()) return;
    if (f.trim().toLowerCase() === toVal.trim().toLowerCase()) {
      setErrorMsg(t('sameStopError'));
      setData(null);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setCandidates(null);

    try {
      const qs = new URLSearchParams({ from: f.trim(), to: toVal.trim(), sort: s });
      if (w) qs.set('womenOnly', 'true');

      const res = await fetch(`${API_BASE}/plan?${qs.toString()}`);
      const json = await res.json();

      if (!res.ok) {
        if (res.status === 400 && json.error?.details?.candidates) {
          setCandidates({
            field: json.error.details.field || 'from',
            list: json.error.details.candidates
          });
          setData(null);
          return;
        }
        throw new Error(json.error?.message || t('errorTitle'));
      }

      setData(json as PlanResponse);
    } catch (err) {
      setErrorMsg((err as Error).message || t('errorTitle'));
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (!urlFrom || !urlTo) return;
    const timer = setTimeout(() => {
      runPlan(urlFrom, urlTo, urlWomenOnly, urlSort);
    }, 0);
    return () => clearTimeout(timer);
  }, [urlFrom, urlTo, urlWomenOnly, urlSort, runPlan]);

  function pushUrl(f: string, toVal: string, w: boolean, s: 'stops' | 'fare') {
    const qs = new URLSearchParams();
    if (f.trim()) qs.set('from', f.trim());
    if (toVal.trim()) qs.set('to', toVal.trim());
    if (w) qs.set('womenOnly', 'true');
    if (s !== 'stops') qs.set('sort', s);
    router.push(`/plan?${qs.toString()}`);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const f = fromSlug || fromInput;
    const toVal = toSlug || toInput;
    pushUrl(f, toVal, womenOnly, sort);
  }

  function handleSwap() {
    const nextFromIn = toInput;
    const nextToIn = fromInput;
    const nextFromSlug = toSlug;
    const nextToSlug = fromSlug;
    setFromInput(nextFromIn);
    setToInput(nextToIn);
    setFromSlug(nextFromSlug);
    setToSlug(nextToSlug);
    if (nextFromIn && nextToIn) {
      pushUrl(nextFromSlug || nextFromIn, nextToSlug || nextToIn, womenOnly, sort);
    }
  }

  function renderResultCard(entry: PlanResultEntry, idx: number, planData: PlanResponse, isViaRelated = false) {
    const fareText =
      entry.fare.min === entry.fare.max ? `${entry.fare.min}` : `${entry.fare.min}–${entry.fare.max}`;
    const boardSlug = entry.boardAtSlug || (isViaRelated ? toStopSlug(entry.boardAt) : planData.from.slug);
    const alightSlug = entry.alightAtSlug || (isViaRelated ? toStopSlug(entry.alightAt) : planData.to.slug);
    const viewRouteHref = `/routes/${entry.route.slug}?from=${encodeURIComponent(boardSlug)}&to=${encodeURIComponent(alightSlug)}`;

    return (
      <Card key={`${entry.route._id}-${idx}`} className="flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex min-h-[28px] items-center rounded-[8px] bg-[var(--color-primary)] px-2.5 py-1 text-xs font-bold text-white">
                <bdi dir="ltr">{entry.route.code}</bdi>
              </span>
              <Badge categoryKey={entry.route.category} label={entry.route.categoryName} />
            </div>
            {entry.viaLabel && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                {entry.viaLabel}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[var(--color-text)]">
            <span>{entry.boardAt}</span>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--color-muted)] rtl:rotate-180" aria-hidden="true" />
            <span>{entry.alightAt}</span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--color-muted)]">
            <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-[var(--color-text)]">
              {tRoutes('estFare', { fare: fareText })}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('stopsBetween', { count: entry.stopsBetween })}</span>
            </span>
            <span>{entry.direction === 'forward' ? t('forward') : t('reverse')}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href={viewRouteHref}>
            <Button variant="secondary" type="button">
              {t('viewRoute')}
            </Button>
          </Link>
          <SaveButton
            item={{
              id: `trip:${entry.boardAt}:${entry.alightAt}:${entry.route.slug}`,
              type: 'trip',
              from: entry.boardAt,
              to: entry.alightAt,
              routeSlug: entry.route.slug,
              label: `${entry.route.code}: ${entry.boardAt} → ${entry.alightAt}`
            }}
          />
        </div>
      </Card>
    );
  }

  function renderJourneyCard(journey: JourneyOption, idx: number, planData: PlanResponse) {
    const fareText =
      journey.fare.min === journey.fare.max
        ? `${journey.fare.min}`
        : `${journey.fare.min}–${journey.fare.max}`;
    const busLegs = journey.legs.filter((l) => l.type === 'bus');
    const routeCodes = busLegs.map((l) => l.route.code).join(' → ');
    const routeSlugsKey = busLegs.map((l) => l.route.slug).join('+');
    const journeyQs = new URLSearchParams({
      from: planData.from.slug,
      to: planData.to.slug,
      option: String(idx)
    });
    if (womenOnly) journeyQs.set('womenOnly', 'true');
    if (sort !== 'stops') journeyQs.set('sort', sort);
    const journeyDetailHref = `/plan/journey?${journeyQs.toString()}`;

    let transferIdx = 0;

    return (
      <Card key={`journey-${idx}-${routeSlugsKey}`} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3">
          <p className="text-sm font-bold text-[var(--color-text)]">
            {t('journeySummary', {
              buses: journey.buses,
              transfers: journey.transfers,
              stops: journey.totalStops,
              fare: fareText
            })}
          </p>
        </div>

        <ol className="space-y-4">
          {journey.legs.map((leg, legIdx) => {
            if (leg.type === 'walk') {
              return (
                <li key={`walk-${legIdx}`} className="flex items-start gap-3 ps-2">
                  <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-900">
                    <Footprints className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="space-y-1 text-sm">
                    <p className="font-semibold text-[var(--color-text)]">
                      {t('walkLeg', { from: leg.from.name, to: leg.to.name })}
                    </p>
                    <p className="text-xs text-[var(--color-muted)]">{t('walkNearbyNote')}</p>
                  </div>
                </li>
              );
            }

            const codeBadgeClass = CODE_BADGE_STYLE[leg.route.category] || CODE_BADGE_STYLE.other;
            const isWomenOnly = Boolean(leg.womenOnly || leg.route.womenOnly);
            const nextLeg = journey.legs[legIdx + 1];
            const showTransferHere = Boolean(nextLeg);
            const tp = showTransferHere ? journey.transferPoints[transferIdx++] : undefined;

            return (
              <React.Fragment key={`bus-${legIdx}-${leg.route.slug}`}>
                <li className="flex items-start gap-3 ps-2">
                  <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-50 text-[var(--color-primary)]">
                    <Bus className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex min-h-[28px] items-center rounded-[8px] px-2.5 py-1 text-xs font-bold ${codeBadgeClass}`}
                      >
                        <bdi dir="ltr">{leg.route.code}</bdi>
                      </span>
                      <Badge
                        categoryKey={leg.route.category}
                        label={leg.route.categoryName || leg.route.category}
                      />
                      {isWomenOnly && (
                        <span className="rounded-full border border-pink-200 bg-pink-50 px-2.5 py-0.5 text-xs font-semibold text-pink-900">
                          {tRoutes('womenOnlyBadge')}
                        </span>
                      )}
                    </div>

                    <p className="text-sm font-medium text-[var(--color-text)]">
                      {t.rich('takeBusLeg', {
                        codeTag: () => (
                          <bdi dir="ltr" className="font-bold">
                            {leg.route.code}
                          </bdi>
                        ),
                        from: leg.boardAt.name,
                        to: leg.alightAt.name,
                        stops: leg.stopsBetween
                      })}
                    </p>
                  </div>
                </li>

                {showTransferHere && nextLeg?.type === 'bus' && (
                  <li className="ms-5 border-s-2 border-dashed border-[var(--color-border)] ps-5 py-1">
                    <p className="text-xs font-semibold text-[var(--color-text)]">
                      {t('changeAtStop', { stop: leg.alightAt.name })}
                    </p>
                    {tp?.verifyLocation && (
                      <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-amber-800">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{t('verifyLocationNote')}</span>
                      </p>
                    )}
                  </li>
                )}
              </React.Fragment>
            );
          })}
        </ol>

        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--color-border)] pt-3">
          <Link href={journeyDetailHref}>
            <Button variant="secondary" type="button">
              {t('viewRoute')}
            </Button>
          </Link>
          <SaveButton
            item={{
              id: `trip:${planData.from.slug}:${planData.to.slug}:${routeSlugsKey}`,
              type: 'trip',
              from: planData.from.slug,
              to: planData.to.slug,
              label: `${planData.from.name} → ${planData.to.name} (${routeCodes})`
            }}
          />
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-8">
      <Card>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 md:grid-cols-11 md:items-end">
            <div className="md:col-span-5">
              <StopCombobox
                id="plan-from"
                label={t('fromLabel')}
                placeholder={t('fromPlaceholder')}
                value={fromInput}
                onChange={(val) => {
                  setFromInput(val);
                  setFromSlug('');
                }}
                onSelect={(stop) => setFromSlug(stop.slug)}
              />
            </div>

            <div className="flex justify-center md:col-span-1">
              <button
                type="button"
                aria-label={t('swapLabel')}
                onClick={handleSwap}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-primary)] hover:bg-teal-50"
              >
                <ArrowLeftRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
              </button>
            </div>

            <div className="md:col-span-5">
              <StopCombobox
                id="plan-to"
                label={t('toLabel')}
                placeholder={t('toPlaceholder')}
                value={toInput}
                onChange={(val) => {
                  setToInput(val);
                  setToSlug('');
                }}
                onSelect={(stop) => setToSlug(stop.slug)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium text-[var(--color-text)]">
                <input
                  type="checkbox"
                  checked={womenOnly}
                  onChange={(e) => {
                    const nextW = e.target.checked;
                    setWomenOnly(nextW);
                    if (urlFrom && urlTo) pushUrl(urlFrom, urlTo, nextW, sort);
                  }}
                  className="h-5 w-5 accent-pink-600"
                />
                <span>{t('womenOnly')}</span>
              </label>

              <div className="flex items-center gap-2">
                <label htmlFor="plan-sort" className="text-sm font-medium text-[var(--color-text)]">
                  {t('sortBy')}
                </label>
                <select
                  id="plan-sort"
                  value={sort}
                  onChange={(e) => {
                    const nextS = e.target.value === 'fare' ? 'fare' : 'stops';
                    setSort(nextS);
                    if (urlFrom && urlTo) pushUrl(urlFrom, urlTo, womenOnly, nextS);
                  }}
                  className="min-h-[44px] rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                >
                  <option value="stops">{t('sortStops')}</option>
                  <option value="fare">{t('sortFare')}</option>
                </select>
              </div>
            </div>

            <Button type="submit">{t('findBuses')}</Button>
          </div>
        </form>
      </Card>

      {/* Loading Skeletons */}
      {loading && (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      )}

      {/* Ambiguous Candidates */}
      {!loading && candidates && (
        <Card className="space-y-3">
          <p className="text-sm font-medium text-[var(--color-text)]">{t('ambiguousTitle')}</p>
          <div className="flex flex-wrap gap-2">
            {candidates.list.map((c) => (
              <Button
                key={c._id}
                type="button"
                variant="secondary"
                onClick={() => {
                  if (candidates.field === 'to') {
                    pushUrl(fromSlug || fromInput, c.slug, womenOnly, sort);
                  } else {
                    pushUrl(c.slug, toSlug || toInput, womenOnly, sort);
                  }
                }}
              >
                {c.name}
              </Button>
            ))}
          </div>
        </Card>
      )}

      {/* Error State */}
      {!loading && errorMsg && (
        <Card className="space-y-3">
          <p className="text-sm font-medium text-[var(--color-danger)]">{errorMsg}</p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => runPlan(fromSlug || fromInput, toSlug || toInput, womenOnly, sort)}
          >
            {t('retry')}
          </Button>
        </Card>
      )}

      {/* Results */}
      {!loading && data && (
        <div className="space-y-8">
          <div aria-live="polite" className="text-lg font-bold text-[var(--color-text)]">
            {t('directCount', { count: data.count })}
          </div>

          {data.results.length === 0 ? (
            data.reason === 'no_connection_found' && (!data.journeys || data.journeys.length === 0) ? (
              <Card className="space-y-4">
                <p className="text-sm font-medium text-[var(--color-text)]">{t('noConnectionFound')}</p>
                {data.suggestions && data.suggestions.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[var(--color-text)]">{t('suggestionsTitle')}</p>
                    <div className="flex flex-wrap gap-2">
                      {data.suggestions.map((s) => (
                        <Link key={s._id} href={`/plan?from=${encodeURIComponent(s.slug)}`}>
                          <Button variant="secondary" type="button">
                            {s.name}
                          </Button>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap gap-3">
                  <Link href="/areas" className="inline-block">
                    <Button variant="secondary" type="button">
                      {t('browseAreas')}
                    </Button>
                  </Link>
                  <Link href="/routes" className="inline-block">
                    <Button variant="secondary" type="button">
                      {t('browseRoutes')}
                    </Button>
                  </Link>
                </div>
              </Card>
            ) : (
              <Card className="space-y-4">
                <p className="text-sm text-[var(--color-muted)]">{t('noDirectTitle')}</p>
                {data.suggestions && data.suggestions.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[var(--color-text)]">{t('suggestionsTitle')}</p>
                    <div className="flex flex-wrap gap-2">
                      {data.suggestions.map((s) => (
                        <Link key={s._id} href={`/plan?from=${encodeURIComponent(s.slug)}`}>
                          <Button variant="secondary" type="button">
                            {s.name}
                          </Button>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
                <Link href="/routes" className="inline-block">
                  <Button variant="secondary" type="button">
                    {t('browseRoutes')}
                  </Button>
                </Link>
              </Card>
            )
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {data.results.map((entry, idx) => renderResultCard(entry, idx, data, false))}
            </div>
          )}

          {data.viaRelatedStops && data.viaRelatedStops.length > 0 && (
            <section className="space-y-4 border-t border-[var(--color-border)] pt-6">
              <h2 className="text-lg font-bold text-[var(--color-text)]">{t('viaRelatedTitle')}</h2>
              <div className="grid gap-4 md:grid-cols-2">
                {data.viaRelatedStops.map((entry, idx) => renderResultCard(entry, idx, data, true))}
              </div>
            </section>
          )}

          {data.journeys && data.journeys.length > 0 && (
            <section className="space-y-4 border-t border-[var(--color-border)] pt-6">
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-[var(--color-text)]">
                  {data.results.length === 0 ? t('journeysTitle') : t('journeysAltTitle')}
                </h2>
                <p aria-live="polite" className="text-sm text-[var(--color-muted)]">
                  {t('journeysCount', { count: data.journeys.length })}
                </p>
              </div>
              <div className="space-y-4">
                {data.journeys.map((journey, idx) => renderJourneyCard(journey, idx, data))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
