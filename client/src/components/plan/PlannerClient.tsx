'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ArrowLeftRight, ArrowRight, MapPin } from 'lucide-react';
import { Link, useRouter } from '@/i18n/routing';
import { StopCombobox } from '@/components/search/StopCombobox';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { SaveButton } from '@/components/saved/SaveButton';
import type { PlanResponse, PlanResultEntry } from '@/types/transit';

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

  function renderResultCard(entry: PlanResultEntry, idx: number) {
    const fareText =
      entry.fare.min === entry.fare.max ? `${entry.fare.min}` : `${entry.fare.min}–${entry.fare.max}`;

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
          <Link href={`/routes/${entry.route.slug}`}>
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
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {data.results.map((entry, idx) => renderResultCard(entry, idx))}
            </div>
          )}

          {data.viaRelatedStops && data.viaRelatedStops.length > 0 && (
            <section className="space-y-4 border-t border-[var(--color-border)] pt-6">
              <h2 className="text-lg font-bold text-[var(--color-text)]">{t('viaRelatedTitle')}</h2>
              <div className="grid gap-4 md:grid-cols-2">
                {data.viaRelatedStops.map((entry, idx) => renderResultCard(entry, idx))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
