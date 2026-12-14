'use client';

import React, { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowRight, Bus, MapPin, Search, X } from 'lucide-react';
import { Link } from '@/i18n/routing';

export interface StopSummaryItem {
  _id: string;
  slug: string;
  name: string;
  displayName?: string;
  routeCount: number;
}

const HUB_WASHES = [
  'radial-gradient(220px 160px at 100% 0%, rgba(4, 118, 175, 0.12), transparent 72%)',
  'radial-gradient(220px 160px at 100% 0%, rgba(5, 150, 105, 0.11), transparent 72%)',
  'radial-gradient(220px 160px at 100% 0%, rgba(99, 102, 241, 0.11), transparent 72%)',
  'radial-gradient(220px 160px at 100% 0%, rgba(217, 119, 6, 0.12), transparent 72%)'
];

export function AreasClient({ stops }: { stops: StopSummaryItem[] }) {
  const t = useTranslations('areas');
  const tRoutes = useTranslations('routes');

  const [filter, setFilter] = useState('');
  const [sortMode, setSortMode] = useState<'alpha' | 'popular'>('alpha');
  const [selectedLetter, setSelectedLetter] = useState<string>('ALL');

  // Top 8 busiest Karachi transit hubs (by routeCount)
  const topHubs = useMemo(() => {
    return [...stops].sort((a, b) => b.routeCount - a.routeCount).slice(0, 8);
  }, [stops]);

  // Available starting letters from the full stop list
  const availableLetters = useMemo(() => {
    const set = new Set<string>();
    for (const s of stops) {
      const ch = (s.name[0] || '#').toUpperCase();
      set.add(/[A-Z]/.test(ch) ? ch : '#');
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [stops]);

  // Filtered list (search + optional letter filter)
  const filteredStops = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return stops.filter((s) => {
      if (q) {
        const matchesName = s.name.toLowerCase().includes(q);
        const matchesDisplay = s.displayName?.toLowerCase().includes(q) ?? false;
        if (!matchesName && !matchesDisplay) return false;
      }
      if (!q && sortMode === 'alpha' && selectedLetter !== 'ALL') {
        const ch = (s.name[0] || '#').toUpperCase();
        const key = /[A-Z]/.test(ch) ? ch : '#';
        if (key !== selectedLetter) return false;
      }
      return true;
    });
  }, [stops, filter, sortMode, selectedLetter]);

  // Grouped A–Z view OR flat Most-Connected view
  const grouped = useMemo(() => {
    const map = new Map<string, StopSummaryItem[]>();
    for (const s of filteredStops) {
      const ch = (s.name[0] || '#').toUpperCase();
      const key = /[A-Z]/.test(ch) ? ch : '#';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(s);
    }
    return Array.from(map.entries())
      .map(
        ([letter, list]) =>
          [letter, list.sort((a, b) => a.name.localeCompare(b.name))] as [
            string,
            StopSummaryItem[]
          ]
      )
      .sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredStops]);

  const popularSorted = useMemo(() => {
    return [...filteredStops].sort(
      (a, b) => b.routeCount - a.routeCount || a.name.localeCompare(b.name)
    );
  }, [filteredStops]);

  const isSearching = filter.trim().length > 0;

  return (
    <div className="space-y-10">
      {/* =====================================================================
          SECTION 1: TOP CONNECTED TRANSIT HUBS (Hidden while actively searching)
         ===================================================================== */}
      {!isSearching && topHubs.length > 0 && (
        <section className="space-y-5">
          <div className="space-y-1">
            <p className="font-mono-eyebrow text-[#0476af]">{t('majorHubsEyebrow')}</p>
            <h2 className="font-heading text-2xl font-bold tracking-tight text-[#0f131a] sm:text-3xl">
              {t('majorHubsTitle')}
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {topHubs.map((hub, idx) => (
              <Link
                key={hub._id}
                href={`/areas/${hub.slug}`}
                style={{ backgroundImage: HUB_WASHES[idx % HUB_WASHES.length] }}
                className="card-clean group flex flex-col justify-between p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-[#0476af]">
                    <MapPin className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="rounded-full border border-[#e0e5eb] bg-white/90 px-2.5 py-0.5 text-xs font-bold text-[#0476af]">
                    {tRoutes('routesCount', { count: hub.routeCount })}
                  </span>
                </div>

                <div className="mt-4 flex items-end justify-between gap-2">
                  <h3 className="font-heading line-clamp-1 text-lg font-bold text-[#0f131a] group-hover:text-[#0476af]">
                    {hub.displayName || hub.name}
                  </h3>
                  <span
                    aria-hidden="true"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#e0e5eb] bg-white text-[#0f131a] transition-all duration-300 group-hover:border-[#0f131a] group-hover:bg-[#0f131a] group-hover:text-white"
                  >
                    <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* =====================================================================
          SECTION 2: SEARCH, SORT & A–Z QUICK-JUMP TOOLBAR
         ===================================================================== */}
      <section className="space-y-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <p className="font-mono-eyebrow text-[#0476af]">{t('allStopsEyebrow')}</p>
            <h2 className="font-heading text-2xl font-bold tracking-tight text-[#0f131a] sm:text-3xl">
              {t('allStopsTitle')}
            </h2>
          </div>

          <span className="inline-flex w-fit items-center rounded-full border border-[#e0e5eb] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#5a6272]">
            {t('showingCount', { count: filteredStops.length })}
          </span>
        </div>

        {/* Clean Control Card */}
        <div className="space-y-4 rounded-[24px] border border-[#e0e5eb] bg-white p-4 shadow-xs sm:p-5">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            {/* Search Pill Input */}
            <div className="relative flex-1 md:max-w-md">
              <Search
                className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0476af]"
                aria-hidden="true"
              />
              <input
                id="areas-filter"
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder={t('filterPlaceholder')}
                className="min-h-[44px] w-full rounded-full border border-[#e0e5eb] bg-[#f8fafc] pe-10 ps-11 text-sm text-[#0f131a] placeholder:text-[#5a6272] transition-colors focus:border-[#0476af] focus:bg-white focus:outline-none"
              />
              {filter && (
                <button
                  type="button"
                  onClick={() => setFilter('')}
                  aria-label={t('clearSearch')}
                  className="absolute end-3 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#5a6272] hover:bg-slate-200/70 hover:text-[#0f131a]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Sort Segmented Pills */}
            <div className="inline-flex rounded-full border border-[#e0e5eb] bg-[#f8fafc] p-1">
              <button
                type="button"
                onClick={() => setSortMode('alpha')}
                className={`min-h-[36px] cursor-pointer rounded-full px-4 text-xs font-semibold transition-all ${
                  sortMode === 'alpha'
                    ? 'bg-[#0476af] text-white shadow-xs'
                    : 'text-[#5a6272] hover:text-[#0f131a]'
                }`}
              >
                {t('sortAlpha')}
              </button>
              <button
                type="button"
                onClick={() => setSortMode('popular')}
                className={`min-h-[36px] cursor-pointer rounded-full px-4 text-xs font-semibold transition-all ${
                  sortMode === 'popular'
                    ? 'bg-[#0476af] text-white shadow-xs'
                    : 'text-[#5a6272] hover:text-[#0f131a]'
                }`}
              >
                {t('sortPopular')}
              </button>
            </div>
          </div>

          {/* Interactive A–Z Quick-Filter Pill Strip (shown in A–Z mode when not searching) */}
          {sortMode === 'alpha' && !isSearching && availableLetters.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-[#e0e5eb]/80 pt-3.5">
              <button
                type="button"
                onClick={() => setSelectedLetter('ALL')}
                className={`inline-flex h-8 cursor-pointer items-center justify-center rounded-full px-3 text-xs font-semibold transition-colors ${
                  selectedLetter === 'ALL'
                    ? 'bg-[#0f131a] text-white'
                    : 'bg-[#f8fafc] text-[#5a6272] hover:bg-sky-50 hover:text-[#0476af]'
                }`}
              >
                {t('allLetters')}
              </button>
              {availableLetters.map((letter) => (
                <button
                  key={letter}
                  type="button"
                  onClick={() => setSelectedLetter(letter)}
                  className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                    selectedLetter === letter
                      ? 'bg-[#0476af] text-white shadow-xs'
                      : 'bg-[#f8fafc] text-[#5a6272] hover:bg-sky-50 hover:text-[#0476af]'
                  }`}
                >
                  {letter}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* =====================================================================
            SECTION 3: STOP CARDS DIRECTORY
           ===================================================================== */}
        {filteredStops.length === 0 ? (
          <div className="card-clean space-y-4 p-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-[#0476af]">
              <MapPin className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="font-heading text-lg font-bold text-[#0f131a]">{t('emptyTitle')}</p>
            <div>
              <button
                type="button"
                onClick={() => {
                  setFilter('');
                  setSelectedLetter('ALL');
                }}
                className="inline-flex min-h-[42px] cursor-pointer items-center justify-center rounded-full bg-[#0476af] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#03608f]"
              >
                {t('clearSearch')}
              </button>
            </div>
          </div>
        ) : sortMode === 'popular' || isSearching ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {popularSorted.map((stop) => (
              <Link
                key={stop._id}
                href={`/areas/${stop.slug}`}
                className="group flex min-h-[58px] items-center justify-between gap-3 rounded-2xl border border-[#e0e5eb] bg-white px-4 py-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0476af]/45 hover:shadow-md"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#0476af] transition-colors group-hover:bg-[#0476af] group-hover:text-white">
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="truncate text-sm font-semibold text-[#0f131a] group-hover:text-[#0476af]">
                    {stop.displayName || stop.name}
                  </span>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#f8fafc] px-2.5 py-1 text-xs font-semibold text-[#5a6272] ring-1 ring-[#e0e5eb]">
                  <Bus className="h-3 w-3 text-[#0476af]" aria-hidden="true" />
                  <span>{stop.routeCount}</span>
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="space-y-8">
            {grouped.map(([letter, list]) => (
              <div key={letter} className="space-y-3.5">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0476af] font-heading text-base font-bold text-white shadow-xs">
                    {letter}
                  </span>
                  <span className="font-mono-eyebrow text-[11px] text-[#5a6272]">
                    {t('showingCount', { count: list.length })}
                  </span>
                  <span className="h-px flex-1 bg-[#e0e5eb]" aria-hidden="true" />
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {list.map((stop) => (
                    <Link
                      key={stop._id}
                      href={`/areas/${stop.slug}`}
                      className="group flex min-h-[54px] items-center justify-between gap-3 rounded-2xl border border-[#e0e5eb] bg-white px-4 py-2.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0476af]/45 hover:shadow-md"
                    >
                      <span className="truncate text-sm font-semibold text-[#0f131a] group-hover:text-[#0476af]">
                        {stop.displayName || stop.name}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#f8fafc] px-2.5 py-1 text-xs font-semibold text-[#5a6272] ring-1 ring-[#e0e5eb]">
                        <Bus className="h-3 w-3 text-[#0476af]" aria-hidden="true" />
                        <span>{stop.routeCount}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
