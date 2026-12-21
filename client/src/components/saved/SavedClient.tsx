'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Bus,
  Compass,
  HardDrive,
  Navigation,
  Trash2
} from 'lucide-react';
import { Link } from '@/i18n/routing';
import {
  clearAllSavedItems,
  getSavedItems,
  removeSavedItem,
  subscribeSaved,
  type SavedItem
} from '@/lib/saved';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5000/api/v1';

type SavedFilter = 'all' | 'route' | 'trip';

function formatSavedDate(timestamp: number, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-PK', {
      month: 'short',
      day: 'numeric'
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

export function SavedClient() {
  const t = useTranslations('saved');
  const locale = useLocale();

  const [items, setItems] = useState<SavedItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [invalidIds, setInvalidIds] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<SavedFilter>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      const list = getSavedItems();
      if (cancelled) return;
      setItems(list);
      setLoaded(true);

      const bad = new Set<string>();
      await Promise.all(
        list.map(async (item) => {
          try {
            if (item.type === 'route') {
              const r = await fetch(`${API_BASE}/routes/${encodeURIComponent(item.slug)}`);
              if (r.status === 404) bad.add(item.id);
            } else if (item.type === 'trip') {
              const r = await fetch(
                `${API_BASE}/plan?from=${encodeURIComponent(item.from)}&to=${encodeURIComponent(item.to)}`
              );
              if (r.status === 404) bad.add(item.id);
            }
          } catch {
            // Keep item if network is offline
          }
        })
      );
      if (!cancelled) setInvalidIds(bad);
    };

    const timer = setTimeout(load, 0);
    const unsub = subscribeSaved(() => {
      setItems(getSavedItems());
      setConfirmClear(false);
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      unsub();
    };
  }, []);

  const routeCount = useMemo(
    () => items.filter((item) => item.type === 'route').length,
    [items]
  );
  const tripCount = useMemo(
    () => items.filter((item) => item.type === 'trip').length,
    [items]
  );

  const visibleItems = useMemo(() => {
    if (filter === 'all') return items;
    return items.filter((item) => item.type === filter);
  }, [items, filter]);

  function handleClearAll() {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    clearAllSavedItems();
    setConfirmClear(false);
  }

  // Brief hydration skeleton so the empty state does not flash on load
  if (!loaded) {
    return (
      <div className="grid gap-3 sm:gap-4 md:grid-cols-2">
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className="h-36 animate-pulse rounded-[22px] border border-[#e0e5eb] bg-[#f8fafc] p-5"
          >
            <div className="h-5 w-24 rounded-full bg-slate-200" />
            <div className="mt-3 h-5 w-3/4 rounded-lg bg-slate-200" />
            <div className="mt-6 h-10 w-full rounded-full bg-slate-100" />
          </div>
        ))}
      </div>
    );
  }

  // Empty State (No saved items at all)
  if (items.length === 0) {
    return (
      <section
        className="card-clean flex flex-col items-center justify-center px-5 py-10 text-center sm:px-10 sm:py-16"
        style={{
          backgroundImage:
            'radial-gradient(360px 200px at 50% 0%, rgba(4, 118, 175, 0.09), transparent 72%)'
        }}
      >
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-[#0476af] ring-1 ring-sky-100 sm:h-16 sm:w-16">
          <Bookmark className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden="true" />
        </span>

        <h2 className="mt-4 font-heading text-xl font-bold text-[#0f131a] sm:text-2xl">
          {t('emptyTitle')}
        </h2>

        <p className="mt-2 max-w-md text-sm leading-relaxed text-[#5a6272]">
          {t('emptyDesc')}
        </p>

        {/* 1-row x 2-col CTAs on mobile, centered pills on desktop */}
        <div className="mt-6 grid w-full max-w-sm grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:max-w-none sm:items-center sm:justify-center sm:gap-3">
          <Link
            href="/plan"
            className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-full bg-[#0476af] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#03608f] sm:gap-2 sm:px-6 sm:text-sm"
          >
            <Navigation className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t('planTrip')}</span>
          </Link>

          <Link
            href="/routes"
            className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-full border border-[#dbe3ec] bg-white px-4 py-2.5 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af] hover:text-[#0476af] sm:gap-2 sm:px-6 sm:text-sm"
          >
            <Compass className="h-4 w-4 shrink-0 text-[#0476af]" aria-hidden="true" />
            <span className="truncate">{t('exploreRoutes')}</span>
          </Link>
        </div>

        <div className="mt-6 flex items-start gap-2 rounded-2xl border border-[#e8edf3] bg-[#f8fafc] px-3.5 py-2.5 text-start text-xs leading-relaxed text-[#5a6272] sm:items-center sm:border-0 sm:bg-transparent sm:p-0 sm:text-center">
          <HardDrive className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0476af] sm:mt-0" aria-hidden="true" />
          <span>{t('privacyNote')}</span>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Filter Tabs + Clear All Toolbar */}
      <div className="space-y-3 sm:flex sm:items-center sm:justify-between sm:space-y-0 sm:rounded-[24px] sm:border sm:border-[#e0e5eb] sm:bg-[#f8fafc] sm:p-3">
        <div className="grid w-full grid-cols-3 gap-1 rounded-full border border-[#e0e5eb] bg-[#f8fafc] p-1 sm:inline-flex sm:w-auto sm:bg-white">
          {(
            [
              { key: 'all', label: t('filterAll'), count: items.length },
              { key: 'route', label: t('filterRoutes'), count: routeCount },
              { key: 'trip', label: t('filterTrips'), count: tripCount }
            ] as const
          ).map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setFilter(tab.key);
                  setConfirmClear(false);
                }}
                className={`inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition-all sm:px-4 sm:text-sm ${
                  active
                    ? 'bg-[#0476af] text-white shadow-xs'
                    : 'text-[#5a6272] hover:text-[#0f131a]'
                }`}
              >
                <span className="truncate">{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-[#5a6272] sm:bg-[#f1f5f9]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-3 px-0.5 sm:justify-end sm:px-0">
          <span className="text-xs font-medium text-[#5a6272] sm:hidden">
            {visibleItems.length} / {items.length} {t('saved')}
          </span>
          <button
            type="button"
            onClick={handleClearAll}
            onBlur={() => setConfirmClear(false)}
            className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors sm:min-h-[38px] ${
              confirmClear
                ? 'border-rose-300 bg-rose-50 text-rose-700'
                : 'border-[#e0e5eb] bg-white text-[#5a6272] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600'
            }`}
          >
            <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{confirmClear ? t('confirmClear') : t('clearAll')}</span>
          </button>
        </div>
      </div>

      {/* Filtered Empty State */}
      {visibleItems.length === 0 ? (
        <div className="rounded-[22px] border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-5 py-10 text-center">
          <p className="text-sm font-medium text-[#5a6272]">{t('emptyFilterTitle')}</p>
        </div>
      ) : (
        /* Saved Items Grid (1-col mobile, 2-col desktop) */
        <div className="grid gap-3 sm:gap-4 md:grid-cols-2">
          {visibleItems.map((item) => {
            const isRoute = item.type === 'route';
            const isInvalid = invalidIds.has(item.id);
            const href = isRoute
              ? `/routes/${item.slug}`
              : `/plan?from=${encodeURIComponent(item.from)}&to=${encodeURIComponent(item.to)}`;
            const dateLabel = item.savedAt ? formatSavedDate(item.savedAt, locale) : '';

            return (
              <article
                key={item.id}
                className="card-clean flex flex-col justify-between gap-4 p-4 sm:p-5"
                style={{
                  backgroundImage: isRoute
                    ? 'radial-gradient(240px 140px at 100% 0%, rgba(4, 118, 175, 0.08), transparent 72%)'
                    : 'radial-gradient(240px 140px at 100% 0%, rgba(16, 185, 129, 0.09), transparent 72%)'
                }}
              >
                {/* Top Info Row */}
                <div className="flex items-start gap-3">
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                      isRoute
                        ? 'bg-sky-50 text-[#0476af]'
                        : 'bg-emerald-50 text-emerald-600'
                    }`}
                  >
                    {isRoute ? (
                      <Bus className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Navigation className="h-5 w-5" aria-hidden="true" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          isRoute
                            ? 'bg-sky-50 text-[#0476af]'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {isRoute ? t('badgeRoute') : t('badgeTrip')}
                      </span>
                      {dateLabel ? (
                        <span className="shrink-0 text-[11px] font-medium text-[#5a6272]">
                          {t('savedOn', { date: dateLabel })}
                        </span>
                      ) : null}
                    </div>

                    <h2 className="line-clamp-2 font-heading text-base font-bold leading-snug text-[#0f131a] sm:text-lg">
                      {item.label}
                    </h2>

                    {isInvalid && (
                      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{t('unavailable')}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Bottom Action Bar */}
                <div className="flex items-center gap-2 border-t border-[#e0e5eb]/80 pt-3">
                  {!isInvalid ? (
                    <Link
                      href={href}
                      className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full bg-[#0476af] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#03608f] sm:text-sm"
                    >
                      <span>{isRoute ? t('viewRoute') : t('runTrip')}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 rtl:rotate-180" aria-hidden="true" />
                    </Link>
                  ) : (
                    <div className="flex-1" />
                  )}

                  <button
                    type="button"
                    aria-label={`${t('remove')} ${item.label}`}
                    onClick={() => removeSavedItem(item.id)}
                    className="inline-flex min-h-[42px] min-w-[42px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#e0e5eb] bg-white text-[#5a6272] transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Subtle Local Privacy Footnote */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#e8edf3] bg-[#f8fafc] px-4 py-3 text-start text-xs leading-relaxed text-[#5a6272] sm:items-center sm:justify-center sm:border-0 sm:bg-transparent sm:px-0 sm:py-1 sm:text-center">
        <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-[#0476af] sm:mt-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
        <span>{t('privacyNote')}</span>
      </div>
    </div>
  );
}
