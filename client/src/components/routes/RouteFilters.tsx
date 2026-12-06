'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import { SlidersHorizontal, X } from 'lucide-react';
import { useRouter, usePathname } from '@/i18n/routing';
import { Button } from '@/components/ui/Button';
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

  const effectiveMaxFare = currentMaxFare ?? maxFareBound;

  function updateParams(updates: Record<string, string | undefined>) {
    const params = new URLSearchParams();
    const nextCat = updates.category !== undefined ? updates.category : currentCategory;
    const nextMax = updates.maxFare !== undefined ? updates.maxFare : String(effectiveMaxFare);
    const nextWomen = updates.womenOnly !== undefined ? updates.womenOnly : currentWomenOnly ? 'true' : '';
    const nextSort = updates.sort !== undefined ? updates.sort : currentSort;

    if (nextCat) params.set('category', nextCat);
    if (nextMax && Number(nextMax) < maxFareBound) params.set('maxFare', nextMax);
    if (nextWomen === 'true') params.set('womenOnly', 'true');
    if (nextSort && nextSort !== 'code') params.set('sort', nextSort);

    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  function clearAll() {
    router.push(pathname);
    setMobileOpen(false);
  }

  const filterBody = (
    <div className="space-y-6">
      {/* Sort */}
      <div className="space-y-2">
        <label htmlFor="route-sort" className="block text-sm font-semibold text-[var(--color-text)]">
          {t('sortBy')}
        </label>
        <select
          id="route-sort"
          value={currentSort}
          onChange={(e) => updateParams({ sort: e.target.value })}
          className="min-h-[44px] w-full rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-text)]"
        >
          <option value="code">{t('sortCode')}</option>
          <option value="fare">{t('sortFare')}</option>
          <option value="stops">{t('sortStops')}</option>
        </select>
      </div>

      {/* Fare Range Slider */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <label htmlFor="fare-slider" className="font-semibold text-[var(--color-text)]">
            {t('maxFare')}
          </label>
          <span className="font-semibold text-[var(--color-primary)]">Rs {effectiveMaxFare}</span>
        </div>
        <input
          id="fare-slider"
          type="range"
          min={minFareBound}
          max={maxFareBound}
          step={10}
          value={effectiveMaxFare}
          onChange={(e) => updateParams({ maxFare: e.target.value })}
          className="w-full accent-[var(--color-primary)]"
        />
        <div className="flex justify-between text-xs text-[var(--color-muted)]">
          <span>Rs {minFareBound}</span>
          <span>Rs {maxFareBound}</span>
        </div>
      </div>

      {/* Women-only toggle */}
      <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-[12px] border border-[var(--color-border)] px-3.5 py-2">
        <span className="text-sm font-medium text-[var(--color-text)]">{t('womenOnly')}</span>
        <input
          type="checkbox"
          checked={currentWomenOnly}
          onChange={(e) => updateParams({ womenOnly: e.target.checked ? 'true' : '' })}
          className="h-5 w-5 accent-pink-600"
        />
      </label>

      {/* Clear */}
      <Button variant="secondary" type="button" onClick={clearAll} className="w-full">
        {t('clearFilters')}
      </Button>
    </div>
  );

  return (
    <>
      {/* Category Tabs */}
      <div className="col-span-full flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => updateParams({ category: '' })}
          className={`min-h-[44px] rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
            !currentCategory
              ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
              : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-slate-50'
          }`}
        >
          {t('allCategories')}
        </button>
        {categories.map((cat) => {
          const active = currentCategory === cat.key;
          return (
            <button
              key={cat.key}
              type="button"
              onClick={() => updateParams({ category: cat.key })}
              className={`min-h-[44px] rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-slate-50'
              }`}
            >
              {cat.displayName || cat.name} ({cat.routeCount})
            </button>
          );
        })}
      </div>

      {/* Mobile Filter Trigger */}
      <div className="col-span-full md:hidden">
        <Button
          type="button"
          variant="secondary"
          onClick={() => setMobileOpen(true)}
          className="w-full"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          <span>{t('filters')}</span>
        </Button>
      </div>

      {/* Desktop Sidebar */}
      <aside className="hidden rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 md:col-span-4 md:block lg:col-span-3">
        {filterBody}
      </aside>

      {/* Mobile Bottom Sheet */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/40 md:hidden">
          <div className="w-full rounded-t-[20px] bg-[var(--color-surface)] p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--color-text)]">{t('filters')}</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setMobileOpen(false)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[12px] hover:bg-slate-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {filterBody}
          </div>
        </div>
      )}
    </>
  );
}
