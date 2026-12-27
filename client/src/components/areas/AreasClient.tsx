'use client';

import React, { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowRight, Bus, MapPin, Search, X } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { findFuzzySuggestions, normalizeText } from '@/utils/fuzzy';

export interface StopSummaryItem {
  _id: string;
  slug: string;
  name: string;
  displayName?: string;
  routeCount: number;
}

export function AreasClient({
  stops,
  heroSlot
}: {
  stops: StopSummaryItem[];
  heroSlot?: React.ReactNode;
}) {
  const t = useTranslations('areas');
  const tRoutes = useTranslations('routes');

  const [filter, setFilter] = useState('');
  const [sortMode, setSortMode] = useState<'alpha' | 'popular'>('alpha');

  // Top 8 busiest Karachi transit hubs (by routeCount)
  const topHubs = useMemo(() => {
    return [...stops].sort((a, b) => b.routeCount - a.routeCount).slice(0, 8);
  }, [stops]);

  // Filtered list by search query + 1-2 character typo auto-correct ("Do you mean: ...")
  const { filteredStops, didYouMeanList, autoCorrectedTerm } = useMemo(() => {
    const q = filter.trim();
    if (!q) {
      return { filteredStops: stops, didYouMeanList: [] as string[], autoCorrectedTerm: null as string | null };
    }
    const qLower = q.toLowerCase();
    const qNorm = normalizeText(q);
    const direct = stops.filter((s) => {
      const matchesName =
        s.name.toLowerCase().includes(qLower) || normalizeText(s.name).includes(qNorm);
      const matchesDisplay =
        (s.displayName?.toLowerCase().includes(qLower) ?? false) ||
        (s.displayName ? normalizeText(s.displayName).includes(qNorm) : false);
      return matchesName || matchesDisplay;
    });
    if (direct.length > 0) {
      return { filteredStops: direct, didYouMeanList: [] as string[], autoCorrectedTerm: null as string | null };
    }

    const fuzzyHits = findFuzzySuggestions(
      q,
      stops.map((s) => ({
        label: s.displayName || s.name,
        weight: s.routeCount || 0,
        meta: s
      })),
      6
    );
    if (fuzzyHits.length === 0) {
      return { filteredStops: [] as StopSummaryItem[], didYouMeanList: [] as string[], autoCorrectedTerm: null as string | null };
    }

    const matchedStops = fuzzyHits
      .map((h) => h.meta)
      .filter((s): s is StopSummaryItem => Boolean(s));
    return {
      filteredStops: matchedStops,
      didYouMeanList: fuzzyHits.slice(0, 3).map((h) => h.label),
      autoCorrectedTerm: fuzzyHits[0].label
    };
  }, [stops, filter]);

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

  const searchCard = (
    <div
      className="rounded-[28px] bg-white p-5 sm:p-7"
      style={{
        border: '1px solid #e6ebf1',
        boxShadow: '0 24px 64px -22px rgba(15, 19, 26, 0.12)'
      }}
    >
      {/* Top Card Header Strip (Matches Plan Trip Card) */}
      <div className="flex items-center justify-between gap-3 border-b border-[#e8edf3] pb-4">
        <label htmlFor="areas-filter" className="flex items-center gap-2">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#0476af] ring-4 ring-sky-100"
            aria-hidden="true"
          />
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[#5a6272]">
            {t('allStopsTitle')}
          </span>
        </label>
        <span className="font-mono text-[11px] font-extrabold text-[#0476af]">
          {t('showingCount', { count: filteredStops.length })}
        </span>
      </div>

      {/* Search Input Row */}
      <div className="mt-5 space-y-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute start-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#0476af]"
            aria-hidden="true"
          />
          <input
            id="areas-filter"
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={t('filterPlaceholder')}
            className="min-h-[52px] w-full rounded-2xl border border-[#e0e5eb] bg-[#f8fafc] pe-11 ps-11 py-3 text-sm font-medium text-[#0f131a] placeholder:font-normal placeholder:text-[#94a3b8] transition-all focus:border-[#0476af] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0476af]/10 sm:text-[15px]"
          />
          {filter && (
            <button
              type="button"
              onClick={() => setFilter('')}
              aria-label={t('clearSearch')}
              className="absolute end-2.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#94a3b8] hover:bg-slate-100 hover:text-[#0f131a]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Hairline Divider */}
        <div className="h-px bg-[#e8edf3]" aria-hidden="true" />

        {/* Full-Width 1x2 Sort Toggle (Matches Plan Trip Controls Rhythm) */}
        <div className="grid grid-cols-2 gap-1.5 rounded-full border border-[#e0e5eb] bg-[#f8fafc] p-1">
          <button
            type="button"
            onClick={() => setSortMode('alpha')}
            className={`min-h-[42px] cursor-pointer rounded-full px-4 text-xs font-semibold transition-colors sm:text-sm ${
              sortMode === 'alpha'
                ? 'bg-[#0476af] text-white'
                : 'text-[#5a6272] hover:text-[#0f131a]'
            }`}
          >
            {t('sortAlpha')}
          </button>
          <button
            type="button"
            onClick={() => setSortMode('popular')}
            className={`min-h-[42px] cursor-pointer rounded-full px-4 text-xs font-semibold transition-colors sm:text-sm ${
              sortMode === 'popular'
                ? 'bg-[#0476af] text-white'
                : 'text-[#5a6272] hover:text-[#0f131a]'
            }`}
          >
            {t('sortPopular')}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-10 sm:space-y-12">
      {/* =====================================================================
          SPLIT HERO ROW: TITLE ON LEFT, SEARCH CARD ON RIGHT (Matches Plan Trip)
         ===================================================================== */}
      {heroSlot ? (
        <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-10">
          <div className="min-w-0">{heroSlot}</div>
          <div className="w-full">{searchCard}</div>
        </div>
      ) : (
        searchCard
      )}

      {/* =====================================================================
          SECTION 1: TOP CONNECTED TRANSIT HUBS (Hidden while searching)
         ===================================================================== */}
      {!isSearching && topHubs.length > 0 && (
        <section className="space-y-5 border-t border-[#e6ebf1] pt-8 sm:pt-10">
          <div className="space-y-1">
            <p className="font-mono-eyebrow text-[#0476af]">{t('majorHubsEyebrow')}</p>
            <h2 className="font-heading text-2xl font-bold tracking-tight text-[#0f131a] sm:text-3xl">
              {t('majorHubsTitle')}
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {topHubs.map((hub) => (
              <Link
                key={hub._id}
                href={`/areas/${hub.slug}`}
                className="group flex flex-col justify-between rounded-[22px] border border-[#e6ebf1] bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0476af]/45 hover:shadow-[0_18px_40px_-24px_rgba(15,19,26,0.18)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e8f5fd] text-[#0476af]">
                    <MapPin className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-2.5 py-0.5 text-xs font-bold text-[#0476af]">
                    {tRoutes('routesCount', { count: hub.routeCount })}
                  </span>
                </div>

                <div className="mt-4 flex items-end justify-between gap-2">
                  <h3 className="font-heading line-clamp-1 text-lg font-bold text-[#0f131a] group-hover:text-[#0476af]">
                    {hub.displayName || hub.name}
                  </h3>
                  <span
                    aria-hidden="true"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#e0e5eb] bg-white text-[#0f131a] transition-all duration-200 group-hover:border-[#0476af] group-hover:bg-[#0476af] group-hover:text-white"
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
          SECTION 2: FULL STOP CARDS DIRECTORY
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

        {/* Do you mean auto-correct banner for 1-2 letter typos */}
        {didYouMeanList.length > 0 && (
          <div
            role="status"
            className="flex flex-wrap items-center gap-2 rounded-2xl border border-sky-200/80 bg-sky-50/70 px-4 py-3 text-sm text-[#0f131a]"
          >
            <span className="font-semibold text-[#5a6272]">{t('didYouMean')}</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {didYouMeanList.map((suggestion, idx) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setFilter(suggestion)}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-bold transition-all sm:text-sm ${
                    idx === 0
                      ? 'bg-[#0476af] text-white shadow-xs hover:bg-[#03608f]'
                      : 'border border-sky-200 bg-white text-[#0476af] hover:border-[#0476af] hover:bg-sky-50'
                  }`}
                >
                  {suggestion}
                </button>
              ))}
            </div>
            {autoCorrectedTerm && (
              <span className="ms-auto text-xs font-medium text-[#5a6272]">
                {t('showingAutoCorrect', { term: autoCorrectedTerm })}
              </span>
            )}
          </div>
        )}

        {/* Quick A–Z Jump Pills (Alpha browse mode only) */}
        {!isSearching && sortMode === 'alpha' && grouped.length > 1 && (
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
            {grouped.map(([letter]) => (
              <a
                key={letter}
                href={`#stops-letter-${letter}`}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e0e5eb] bg-white font-heading text-xs font-bold text-[#0f131a] transition-colors hover:border-[#0476af] hover:bg-[#e8f5fd] hover:text-[#0476af]"
              >
                {letter}
              </a>
            ))}
          </div>
        )}

        {filteredStops.length === 0 ? (
          <div className="card-clean space-y-4 p-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-[#0476af]">
              <MapPin className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="font-heading text-lg font-bold text-[#0f131a]">{t('emptyTitle')}</p>
            <div>
              <button
                type="button"
                onClick={() => setFilter('')}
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
              <div
                key={letter}
                id={`stops-letter-${letter}`}
                className="scroll-mt-24 space-y-3.5"
              >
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
