'use client';

import React, { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import {
  Bus,
  ChevronDown,
  Compass,
  Loader2,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X
} from 'lucide-react';
import { Link, usePathname, useRouter } from '@/i18n/routing';
import { RouteCard } from '@/components/routes/RouteCard';
import type { Category, RouteItem } from '@/types/transit';

interface RoutesExplorerProps {
  routes: RouteItem[];
  hasError: boolean;
  totalRoutes: number;
  categories: Category[];
  minFareBound: number;
  maxFareBound: number;
  currentCategory?: string;
  currentMaxFare?: number;
  currentWomenOnly?: boolean;
  currentSort?: 'code' | 'fare' | 'stops';
}

const CATEGORY_DOT: Record<string, string> = {
  red_bus: '#dc2626',
  ev_bus: '#059669',
  pink_bus: '#db2777',
  brt: '#0284c7',
  double_decker: '#7c3aed',
  mini_bus: '#d97706',
  coach: '#4f46e5',
  named_route: '#334155',
  other: '#0476af'
};

export function RoutesExplorer({
  routes,
  hasError,
  totalRoutes,
  categories,
  minFareBound,
  maxFareBound,
  currentCategory = '',
  currentMaxFare,
  currentWomenOnly = false,
  currentSort = 'code'
}: RoutesExplorerProps) {
  const t = useTranslations('routes');
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const [optimisticCategory, setOptimisticCategory] = useState(currentCategory);
  const [quickQuery, setQuickQuery] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sliderFare, setSliderFare] = useState(currentMaxFare ?? maxFareBound);
  const filterPopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOptimisticCategory(currentCategory);
  }, [currentCategory]);

  useEffect(() => {
    setSliderFare(currentMaxFare ?? maxFareBound);
  }, [currentMaxFare, maxFareBound]);

  // Close desktop popover on outside click or Escape
  useEffect(() => {
    if (!filtersOpen) return;
    function onPointerDown(e: MouseEvent) {
      if (filterPopoverRef.current && !filterPopoverRef.current.contains(e.target as Node)) {
        setFiltersOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setFiltersOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [filtersOpen]);

  const catMap = useMemo(
    () => new Map(categories.map((c) => [c.key, c.displayName || c.name])),
    [categories]
  );

  const effectiveMaxFare = currentMaxFare ?? maxFareBound;
  const totalCategoryRoutes = categories.reduce((s, c) => s + (c.routeCount || 0), 0);

  const farePresets = useMemo(() => {
    return [80, 100, 120].filter((v) => v >= minFareBound && v < maxFareBound);
  }, [minFareBound, maxFareBound]);

  // Count active panel filters (Sort, Max Fare, Women-only) for the Filter button badge
  const activePanelFilterCount =
    (currentSort !== 'code' ? 1 : 0) +
    (currentMaxFare !== undefined && currentMaxFare < maxFareBound ? 1 : 0) +
    (currentWomenOnly ? 1 : 0);

  const hasServerFilters = Boolean(currentCategory || activePanelFilterCount > 0);

  const filteredRoutes = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return routes;
    return routes.filter((r) => {
      const catLabel = (catMap.get(r.category) || r.categoryName || '').toLowerCase();
      return (
        r.code.toLowerCase().includes(q) ||
        r.origin.name.toLowerCase().includes(q) ||
        r.destination.name.toLowerCase().includes(q) ||
        catLabel.includes(q)
      );
    });
  }, [routes, quickQuery, catMap]);

  function updateParams(updates: Record<string, string | undefined>) {
    const params = new URLSearchParams();
    let nextCat = updates.category !== undefined ? updates.category : currentCategory;
    const nextMax = updates.maxFare !== undefined ? updates.maxFare : String(effectiveMaxFare);
    let nextWomen =
      updates.womenOnly !== undefined ? updates.womenOnly : currentWomenOnly ? 'true' : '';
    const nextSort = updates.sort !== undefined ? updates.sort : currentSort;

    // Prevent mutually exclusive filter combinations (e.g., EV Bus + Women-only -> 0 routes)
    if (updates.category !== undefined && updates.category && updates.category !== 'pink_bus') {
      nextWomen = '';
    }
    if (updates.womenOnly === 'true' && nextCat && nextCat !== 'pink_bus') {
      nextCat = '';
    }

    if (nextCat) params.set('category', nextCat);
    if (nextMax && Number(nextMax) < maxFareBound) params.set('maxFare', nextMax);
    if (nextWomen === 'true') params.set('womenOnly', 'true');
    if (nextSort && nextSort !== 'code') params.set('sort', nextSort);

    setOptimisticCategory(nextCat);

    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `${pathname}?${qs}` : pathname);
    });
  }

  function clearAll() {
    setOptimisticCategory('');
    setSliderFare(maxFareBound);
    setQuickQuery('');
    setFiltersOpen(false);
    startTransition(() => {
      router.push(pathname);
    });
  }

  const activeCategoryLabel = currentCategory ? catMap.get(currentCategory) || currentCategory : '';

  const filterControlsBody = (
    <div className="space-y-5">
      {/* Sort By */}
      <div className="space-y-2">
        <span className="block text-xs font-bold uppercase tracking-wider text-[#5a6272]">
          {t('sortBy')}
        </span>
        <div className="grid grid-cols-3 gap-1.5 rounded-full border border-[#e0e5eb] bg-[#f8fafc] p-1">
          {(
            [
              { key: 'code', label: t('sortCode') },
              { key: 'fare', label: t('sortFare') },
              { key: 'stops', label: t('sortStops') }
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => updateParams({ sort: item.key })}
              className={`min-h-[36px] cursor-pointer rounded-full px-2.5 py-1 text-xs font-semibold transition-all ${
                currentSort === item.key
                  ? 'bg-white text-[#0476af] shadow-2xs ring-1 ring-[#e0e5eb]'
                  : 'text-[#5a6272] hover:text-[#0f131a]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Max Fare Presets + Slider */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <label
            htmlFor="panel-fare-slider"
            className="font-bold uppercase tracking-wider text-[#5a6272]"
          >
            {t('maxFare')}
          </label>
          <span className="rounded-full bg-[#0476af]/10 px-2.5 py-0.5 font-bold text-[#0476af]">
            Rs {sliderFare}
          </span>
        </div>

        {farePresets.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSliderFare(maxFareBound);
                updateParams({ maxFare: String(maxFareBound) });
              }}
              className={`min-h-[32px] cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                effectiveMaxFare >= maxFareBound
                  ? 'border-[#0476af] bg-[#0476af] text-white'
                  : 'border-[#e0e5eb] bg-[#f8fafc] text-[#5a6272] hover:text-[#0f131a]'
              }`}
            >
              {t('fareAny')}
            </button>
            {farePresets.map((cap) => (
              <button
                key={cap}
                type="button"
                onClick={() => {
                  setSliderFare(cap);
                  updateParams({ maxFare: String(cap) });
                }}
                className={`min-h-[32px] cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                  effectiveMaxFare === cap
                    ? 'border-[#0476af] bg-[#0476af] text-white'
                    : 'border-[#e0e5eb] bg-[#f8fafc] text-[#5a6272] hover:text-[#0f131a]'
                }`}
              >
                ≤ {cap}
              </button>
            ))}
          </div>
        )}

        <input
          id="panel-fare-slider"
          type="range"
          min={minFareBound}
          max={maxFareBound}
          step={10}
          value={sliderFare}
          onChange={(e) => setSliderFare(Number(e.target.value))}
          onMouseUp={(e) => updateParams({ maxFare: e.currentTarget.value })}
          onTouchEnd={(e) => updateParams({ maxFare: e.currentTarget.value })}
          onKeyUp={(e) => updateParams({ maxFare: e.currentTarget.value })}
          className="w-full cursor-pointer accent-[#0476af]"
        />
        <div className="flex justify-between text-[11px] text-[#94a3b8]">
          <span>Rs {minFareBound}</span>
          <span>Rs {maxFareBound}</span>
        </div>
      </div>

      {/* Women-only Pink Bus Toggle */}
      <button
        type="button"
        role="switch"
        aria-checked={currentWomenOnly}
        onClick={() => updateParams({ womenOnly: currentWomenOnly ? '' : 'true' })}
        className={`flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-2xl border px-4 py-2.5 text-sm font-semibold transition-all ${
          currentWomenOnly
            ? 'border-pink-500 bg-pink-50 text-pink-800'
            : 'border-[#e0e5eb] bg-[#f8fafc] text-[#0f131a] hover:border-pink-300 hover:bg-pink-50/50'
        }`}
      >
        <span className="inline-flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-pink-600" aria-hidden="true" />
          <span>{t('womenOnly')}</span>
        </span>
        <span
          className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
            currentWomenOnly ? 'bg-pink-600' : 'bg-slate-200'
          }`}
        >
          <span
            className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
              currentWomenOnly ? 'translate-x-4 rtl:-translate-x-4' : 'translate-x-0'
            }`}
          />
        </span>
      </button>

      {/* Panel Footer Actions */}
      <div className="flex items-center gap-2.5 border-t border-[#e8edf3] pt-3">
        <button
          type="button"
          onClick={clearAll}
          className="min-h-[40px] flex-1 cursor-pointer rounded-full border border-[#e0e5eb] bg-white px-4 text-xs font-semibold text-[#5a6272] transition-colors hover:border-[#0f131a]/30 hover:text-[#0f131a]"
        >
          {t('clearFilters')}
        </button>
        <button
          type="button"
          onClick={() => {
            if (sliderFare !== effectiveMaxFare) {
              updateParams({ maxFare: String(sliderFare) });
            }
            setFiltersOpen(false);
          }}
          className="min-h-[40px] flex-1 cursor-pointer rounded-full bg-[#0476af] px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#03608f]"
        >
          {t('applyFilters')}
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* =====================================================================
          FLOATING ROUTE SEARCH & FILTER COMMAND DOCK
         ===================================================================== */}
      <div className="rounded-[28px] border border-[#e0e5eb] bg-white p-5 shadow-[0_24px_60px_-24px_rgba(11,14,20,0.22)] sm:p-7">
        <div className="space-y-5">
          {/* Row 1: Prominent Search Bar + Compact Filters Dropdown Button */}
          <div className="flex flex-col gap-3 md:flex-row md:items-end">
            <div className="flex-1">
              <label htmlFor="routes-quick-filter" className="mb-1.5 flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full bg-[#0476af] ring-4 ring-sky-100"
                  aria-hidden="true"
                />
                <span className="text-xs font-bold uppercase tracking-wider text-[#5a6272]">
                  {t('title')}
                </span>
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0476af]"
                  aria-hidden="true"
                />
                <input
                  id="routes-quick-filter"
                  type="text"
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  placeholder={t('quickFilterPlaceholder')}
                  className="min-h-[48px] w-full rounded-[14px] border border-[#e0e5eb] bg-[#f8fafc] pe-10 ps-10 py-2.5 text-sm font-medium text-[#0f131a] placeholder:font-normal placeholder:text-[#94a3b8] transition-all focus:border-[#0476af] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0476af]/10"
                />
                {quickQuery && (
                  <button
                    type="button"
                    onClick={() => setQuickQuery('')}
                    aria-label="Clear filter"
                    className="absolute end-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[#94a3b8] hover:bg-slate-100 hover:text-[#0f131a]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Filters Popover Trigger Button (Right beside Search Bar) */}
            <div ref={filterPopoverRef} className="relative shrink-0">
              <button
                type="button"
                aria-expanded={filtersOpen}
                onClick={() => setFiltersOpen((prev) => !prev)}
                className={`inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-full py-2 pe-3.5 ps-5 text-sm font-semibold shadow-lg transition-all md:w-auto ${
                  filtersOpen || activePanelFilterCount > 0
                    ? 'bg-[#0476af] text-white shadow-[#0476af]/25 hover:bg-[#03608f]'
                    : 'bg-[#0476af] text-white shadow-[#0476af]/25 hover:bg-[#03608f]'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                <span>{t('filters')}</span>
                {activePanelFilterCount > 0 ? (
                  <span className="flex h-6 min-w-[24px] items-center justify-center rounded-full bg-white px-1.5 text-xs font-extrabold text-[#0476af]">
                    {activePanelFilterCount}
                  </span>
                ) : (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-white">
                    <ChevronDown
                      className={`h-4 w-4 transition-transform duration-200 ${
                        filtersOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </span>
                )}
              </button>

              {/* Desktop Popover Panel */}
              {filtersOpen && (
                <div className="absolute end-0 top-full z-40 mt-2.5 hidden w-[360px] rounded-[24px] border border-[#e0e5eb] bg-white p-5 shadow-[0_24px_60px_-16px_rgba(11,14,20,0.28)] md:block">
                  {filterControlsBody}
                </div>
              )}
            </div>
          </div>

          {/* Row 2: Color-Coded Fleet Filter Pills Strip */}
          <div className="flex flex-wrap items-center gap-2 border-t border-[#e8edf3] pt-4">
            <button
              type="button"
              onClick={() => updateParams({ category: '' })}
              aria-pressed={!optimisticCategory}
              className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-semibold transition-all ${
                !optimisticCategory
                  ? 'border-[#0476af] bg-[#0476af] text-white shadow-xs'
                  : 'border-[#e0e5eb] bg-[#f8fafc] text-[#334155] hover:border-[#0476af]/50 hover:bg-sky-50 hover:text-[#0476af]'
              }`}
            >
              <span>{t('allCategories')}</span>
              {totalCategoryRoutes > 0 && (
                <span className={!optimisticCategory ? 'text-white/80' : 'text-[#5a6272]'}>
                  ({totalCategoryRoutes})
                </span>
              )}
            </button>

            {categories.map((cat) => {
              const active = optimisticCategory === cat.key;
              const dotColor = CATEGORY_DOT[cat.key] || CATEGORY_DOT.other;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => updateParams({ category: cat.key })}
                  aria-pressed={active}
                  className={`inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-medium transition-all ${
                    active
                      ? 'border-[#0476af] bg-[#0476af]/10 font-semibold text-[#0476af] shadow-2xs'
                      : 'border-[#e0e5eb] bg-[#f8fafc] text-[#334155] hover:border-[#0476af]/50 hover:bg-white'
                  }`}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: dotColor }}
                    aria-hidden="true"
                  />
                  <span>{cat.displayName || cat.name}</span>
                  <span className="opacity-70">({cat.routeCount})</span>
                </button>
              );
            })}

            {isPending && (
              <span className="inline-flex items-center px-2 text-[#0476af]">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              </span>
            )}
          </div>
        </div>
      </div>

      {/* =====================================================================
          RESULTS META & DISMISSIBLE ACTIVE FILTER CHIPS BAR
         ===================================================================== */}
      {!hasError && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#5a6272] sm:text-sm">
              {t('showingCount', { shown: filteredRoutes.length, total: totalRoutes })}
            </span>

            {(hasServerFilters || quickQuery) && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-[#94a3b8]">{t('activeFiltersLabel')}</span>

                {currentCategory && (
                  <button
                    type="button"
                    onClick={() => updateParams({ category: '' })}
                    className="inline-flex items-center gap-1 rounded-full bg-[#0476af]/10 px-2.5 py-0.5 text-xs font-semibold text-[#0476af] hover:bg-[#0476af]/20"
                  >
                    <span>{activeCategoryLabel}</span>
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}

                {currentSort !== 'code' && (
                  <button
                    type="button"
                    onClick={() => updateParams({ sort: 'code' })}
                    className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-[#334155] hover:bg-slate-200"
                  >
                    <span>{currentSort === 'fare' ? t('sortFare') : t('sortStops')}</span>
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}

                {currentMaxFare !== undefined && currentMaxFare < maxFareBound && (
                  <button
                    type="button"
                    onClick={() => updateParams({ maxFare: String(maxFareBound) })}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    <span>{t('fareUpTo', { fare: currentMaxFare })}</span>
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}

                {currentWomenOnly && (
                  <button
                    type="button"
                    onClick={() => updateParams({ womenOnly: '' })}
                    className="inline-flex items-center gap-1 rounded-full bg-pink-50 px-2.5 py-0.5 text-xs font-semibold text-pink-700 hover:bg-pink-100"
                  >
                    <span>{t('womenOnlyBadge')}</span>
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={clearAll}
                  className="inline-flex items-center gap-1 rounded-full border border-[#e0e5eb] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#5a6272] hover:border-[#0f131a]/30 hover:text-[#0f131a]"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>{t('clearFilters')}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          RESULTS DISPLAY: 3-COLUMN ROUTE CARDS GRID
         ===================================================================== */}
      {hasError ? (
        <div className="card-clean space-y-4 p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <Compass className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="font-heading text-lg font-bold text-[#0f131a]">{t('errorTitle')}</p>
          <div>
            <Link
              href="/routes"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#0476af] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#03608f]"
            >
              {t('retry')}
            </Link>
          </div>
        </div>
      ) : routes.length === 0 ? (
        <div className="card-clean space-y-4 p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-[#0476af]">
            <Bus className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="font-heading text-lg font-bold text-[#0f131a]">{t('emptyTitle')}</p>
          <div>
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#e0e5eb] bg-white px-6 text-sm font-semibold text-[#0f131a] transition-colors hover:border-[#0476af] hover:text-[#0476af]"
            >
              {t('clearFilters')}
            </button>
          </div>
        </div>
      ) : filteredRoutes.length === 0 ? (
        <div className="card-clean space-y-4 p-10 text-center">
          <p className="text-sm font-semibold text-[#0f131a]">
            {t('noQuickMatches', { query: quickQuery })}
          </p>
          <button
            type="button"
            onClick={() => setQuickQuery('')}
            className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-[#e0e5eb] bg-white px-5 text-xs font-semibold text-[#0476af] hover:border-[#0476af]"
          >
            {t('clearFilters')}
          </button>
        </div>
      ) : (
        <div
          className={`grid gap-5 sm:grid-cols-2 lg:grid-cols-3 transition-opacity ${
            isPending ? 'opacity-60' : 'opacity-100'
          }`}
        >
          {filteredRoutes.map((r) => {
            const fareText =
              r.fare.min === r.fare.max ? `${r.fare.min}` : `${r.fare.min}–${r.fare.max}`;
            return (
              <RouteCard
                key={r._id}
                route={r}
                categoryLabel={catMap.get(r.category) || r.categoryName}
                estFareLabel={t('estFare', { fare: fareText })}
                stopsLabel={t('stopsCount', { count: r.stopCount })}
                womenOnlyLabel={t('womenOnlyBadge')}
              />
            );
          })}
        </div>
      )}

      {/* =====================================================================
          MOBILE FILTER BOTTOM SHEET
         ===================================================================== */}
      {filtersOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-xs md:hidden">
          <div className="w-full space-y-5 rounded-t-[28px] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-bold text-[#0f131a]">{t('filters')}</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setFiltersOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e0e5eb] text-[#0f131a]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {filterControlsBody}
          </div>
        </div>
      )}
    </div>
  );
}
