'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { SlidersHorizontal, X, ShieldCheck, ArrowUpDown, RotateCcw, Loader2 } from 'lucide-react';
import { useRouter, usePathname } from '@/i18n/routing';
import type { Category } from '@/types/transit';

interface RouteFiltersProps {
  categories: Category[];
  minFareBound: number;
  maxFareBound: number;
  currentCategory?: string;
  currentMaxFare?: number;
  currentWomenOnly?: boolean;
  currentSort?: string;
}

const CATEGORY_DOT: Record<string, string> = {
  red_bus: '#dc2626',
  ev_bus: '#059669',
  pink_bus: '#db2777',
  brt: '#0284c7',
  double_decker: '#7c3aed',
  mini_bus: '#d97706',
  coach: '#4f46e5',
  named_route: '#475569',
  other: '#0476af'
};

export function RouteFilters({
  categories,
  minFareBound,
  maxFareBound,
  currentCategory = '',
  currentMaxFare,
  currentWomenOnly = false,
  currentSort = 'code'
}: RouteFiltersProps) {
  const t = useTranslations('routes');
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const [optimisticCategory, setOptimisticCategory] = useState(currentCategory);
  const [sliderFare, setSliderFare] = useState(currentMaxFare ?? maxFareBound);

  useEffect(() => {
    setOptimisticCategory(currentCategory);
  }, [currentCategory]);

  useEffect(() => {
    setSliderFare(currentMaxFare ?? maxFareBound);
  }, [currentMaxFare, maxFareBound]);

  const effectiveMaxFare = currentMaxFare ?? maxFareBound;
  const hasActiveFilters = Boolean(
    currentCategory ||
      (currentMaxFare !== undefined && currentMaxFare < maxFareBound) ||
      currentWomenOnly ||
      currentSort !== 'code'
  );

  function updateParams(updates: Record<string, string | undefined>) {
    const params = new URLSearchParams();
    let nextCat = updates.category !== undefined ? updates.category : currentCategory;
    const nextMax = updates.maxFare !== undefined ? updates.maxFare : String(effectiveMaxFare);
    let nextWomen =
      updates.womenOnly !== undefined ? updates.womenOnly : currentWomenOnly ? 'true' : '';
    const nextSort = updates.sort !== undefined ? updates.sort : currentSort;

    // Prevent impossible filter combinations (e.g., EV Bus + Women-only -> 0 routes)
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
    setMobileOpen(false);
    startTransition(() => {
      router.push(pathname);
    });
  }

  const totalCategoryRoutes = categories.reduce((s, c) => s + (c.routeCount || 0), 0);

  return (
    <div className="space-y-4">
      {/* Row 1: Color-Coded Fleet Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => updateParams({ category: '' })}
          aria-pressed={!optimisticCategory}
          className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-semibold transition-all sm:text-sm ${
            !optimisticCategory
              ? 'border-[#0476af] bg-[#0476af] text-white shadow-xs'
              : 'border-[#e0e5eb] bg-white text-[#0f131a] hover:border-[#0476af]/40 hover:text-[#0476af]'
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
              className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-medium transition-all sm:text-sm ${
                active
                  ? 'border-[#0476af] bg-[#0476af]/10 font-semibold text-[#0476af] shadow-xs'
                  : 'border-[#e0e5eb] bg-white text-[#0f131a] hover:border-[#0476af]/40'
              }`}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: dotColor }}
                aria-hidden="true"
              />
              <span>{cat.displayName || cat.name}</span>
              <span className="text-xs opacity-70">({cat.routeCount})</span>
            </button>
          );
        })}

        {isPending && (
          <span className="inline-flex items-center gap-1.5 px-2 text-xs font-medium text-[#0476af]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          </span>
        )}
      </div>

      {/* Row 2: Modern Horizontal Controls Toolbar (Desktop) */}
      <div className="hidden flex-wrap items-center justify-between gap-4 rounded-[20px] border border-[#e0e5eb] bg-white px-5 py-3.5 shadow-xs md:flex">
        {/* Left: Sort + Fare Slider */}
        <div className="flex flex-wrap items-center gap-5">
          {/* Sort Dropdown */}
          <div className="flex items-center gap-2">
            <ArrowUpDown className="h-4 w-4 text-[#0476af]" aria-hidden="true" />
            <label htmlFor="route-sort" className="text-xs font-semibold text-[#5a6272]">
              {t('sortBy')}
            </label>
            <select
              id="route-sort"
              value={currentSort}
              onChange={(e) => updateParams({ sort: e.target.value })}
              className="min-h-[38px] cursor-pointer rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-3.5 text-xs font-semibold text-[#0f131a] transition-colors focus:border-[#0476af] focus:outline-none"
            >
              <option value="code">{t('sortCode')}</option>
              <option value="fare">{t('sortFare')}</option>
              <option value="stops">{t('sortStops')}</option>
            </select>
          </div>

          <span className="h-5 w-px bg-[#e0e5eb]" aria-hidden="true" />

          {/* Compact Max Fare Range (commits on release so it doesn't spam requests) */}
          <div className="flex items-center gap-3">
            <label htmlFor="fare-slider" className="text-xs font-semibold text-[#5a6272]">
              {t('maxFare')}:
            </label>
            <input
              id="fare-slider"
              type="range"
              min={minFareBound}
              max={maxFareBound}
              step={10}
              value={sliderFare}
              onChange={(e) => setSliderFare(Number(e.target.value))}
              onMouseUp={(e) => updateParams({ maxFare: e.currentTarget.value })}
              onTouchEnd={(e) => updateParams({ maxFare: e.currentTarget.value })}
              onKeyUp={(e) => updateParams({ maxFare: e.currentTarget.value })}
              className="w-32 cursor-pointer accent-[#0476af]"
            />
            <span className="min-w-[60px] rounded-full bg-[#0476af]/10 px-2.5 py-0.5 text-center text-xs font-bold text-[#0476af]">
              Rs {sliderFare}
            </span>
          </div>
        </div>

        {/* Right: Women-Only Toggle Pill + Clear Button */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            role="switch"
            aria-checked={currentWomenOnly}
            onClick={() => updateParams({ womenOnly: currentWomenOnly ? '' : 'true' })}
            className={`inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold transition-all ${
              currentWomenOnly
                ? 'border-pink-500 bg-pink-600 text-white shadow-xs'
                : 'border-[#e0e5eb] bg-white text-[#0f131a] hover:border-pink-300 hover:bg-pink-50/60 hover:text-pink-700'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('womenOnly')}</span>
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border border-[#e0e5eb] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#5a6272] transition-colors hover:border-[#0f131a]/30 hover:text-[#0f131a]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('clearFilters')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Compact Filter Trigger */}
      <div className="flex items-center gap-2 md:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full border border-[#e0e5eb] bg-white px-4 py-2 text-sm font-semibold text-[#0f131a] shadow-xs"
        >
          <SlidersHorizontal className="h-4 w-4 text-[#0476af]" aria-hidden="true" />
          <span>{t('filters')}</span>
        </button>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearAll}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#e0e5eb] bg-white px-4 py-2 text-xs font-semibold text-[#5a6272]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('clearFilters')}</span>
          </button>
        )}
      </div>

      {/* Mobile Bottom Sheet */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-xs md:hidden">
          <div className="w-full space-y-5 rounded-t-[28px] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-bold text-[#0f131a]">{t('filters')}</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e0e5eb] text-[#0f131a]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="mobile-route-sort"
                  className="block text-xs font-semibold text-[#5a6272]"
                >
                  {t('sortBy')}
                </label>
                <select
                  id="mobile-route-sort"
                  value={currentSort}
                  onChange={(e) => updateParams({ sort: e.target.value })}
                  className="min-h-[44px] w-full rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-4 text-sm font-medium text-[#0f131a]"
                >
                  <option value="code">{t('sortCode')}</option>
                  <option value="fare">{t('sortFare')}</option>
                  <option value="stops">{t('sortStops')}</option>
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="mobile-fare-slider" className="font-semibold text-[#5a6272]">
                    {t('maxFare')}
                  </label>
                  <span className="font-bold text-[#0476af]">Rs {sliderFare}</span>
                </div>
                <input
                  id="mobile-fare-slider"
                  type="range"
                  min={minFareBound}
                  max={maxFareBound}
                  step={10}
                  value={sliderFare}
                  onChange={(e) => setSliderFare(Number(e.target.value))}
                  onMouseUp={(e) => updateParams({ maxFare: e.currentTarget.value })}
                  onTouchEnd={(e) => updateParams({ maxFare: e.currentTarget.value })}
                  className="w-full accent-[#0476af]"
                />
                <div className="flex justify-between text-[11px] text-[#5a6272]">
                  <span>Rs {minFareBound}</span>
                  <span>Rs {maxFareBound}</span>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={currentWomenOnly}
                onClick={() => updateParams({ womenOnly: currentWomenOnly ? '' : 'true' })}
                className={`flex min-h-[44px] w-full items-center justify-between rounded-2xl border px-4 py-2.5 text-sm font-semibold ${
                  currentWomenOnly
                    ? 'border-pink-500 bg-pink-50 text-pink-800'
                    : 'border-[#e0e5eb] bg-white text-[#0f131a]'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-pink-600" aria-hidden="true" />
                  <span>{t('womenOnly')}</span>
                </span>
                <span
                  className={`h-5 w-9 rounded-full p-0.5 transition-colors ${
                    currentWomenOnly ? 'bg-pink-600' : 'bg-slate-200'
                  }`}
                >
                  <span
                    className={`block h-4 w-4 rounded-full bg-white transition-transform ${
                      currentWomenOnly ? 'translate-x-4 rtl:-translate-x-4' : ''
                    }`}
                  />
                </span>
              </button>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={clearAll}
                  className="min-h-[44px] flex-1 rounded-full border border-[#e0e5eb] bg-white px-4 text-sm font-semibold text-[#0f131a]"
                >
                  {t('clearFilters')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (sliderFare !== effectiveMaxFare) {
                      updateParams({ maxFare: String(sliderFare) });
                    }
                    setMobileOpen(false);
                  }}
                  className="min-h-[44px] flex-1 rounded-full bg-[#0476af] px-4 text-sm font-semibold text-white"
                >
                  {t('applyFilters')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
