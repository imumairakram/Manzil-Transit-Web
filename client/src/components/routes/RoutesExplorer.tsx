'use client';

import React, { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  ArrowLeft,
  ArrowRight,
  Bus,
  Compass,
  Loader2,
  MapPin,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X
} from 'lucide-react';
import { Link, usePathname, useRouter } from '@/i18n/routing';
import { RouteCard } from '@/components/routes/RouteCard';
import { findFuzzySuggestions, type FuzzyCandidate } from '@/utils/fuzzy';
import type { AutocompleteStop, Category, RouteItem } from '@/types/transit';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5000/api/v1';

interface RoutesExplorerProps {
  heroSlot?: React.ReactNode;
  routes: RouteItem[];
  allRoutes?: RouteItem[];
  hasError: boolean;
  totalRoutes: number;
  categories: Category[];
  minFareBound: number;
  maxFareBound: number;
  currentCategory?: string;
  currentMaxFare?: number;
  currentWomenOnly?: boolean;
  currentSort?: 'code' | 'fare' | 'stops';
  currentPage?: number;
  totalPages?: number;
  pageHrefs?: { page: number; href: string }[];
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

function normalizeSearch(str: string): string {
  return str
    .toLowerCase()
    .replace(/[.\-'/]/g, ' ')
    .replace(/\b(chowrangi|chaurangi|chorangi)\b/g, 'chorangi')
    .replace(/\b(bhains|bhens)\b/g, 'bhains')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactCode(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function RoutesExplorer({
  heroSlot,
  routes,
  allRoutes,
  hasError,
  totalRoutes,
  categories,
  minFareBound,
  maxFareBound,
  currentCategory = '',
  currentMaxFare,
  currentWomenOnly = false,
  currentSort = 'code',
  currentPage = 1,
  totalPages = 1,
  pageHrefs = []
}: RoutesExplorerProps) {
  const t = useTranslations('routes');
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const [optimisticCategory, setOptimisticCategory] = useState(currentCategory);
  const [quickQuery, setQuickQuery] = useState('');
  const [selectedStop, setSelectedStop] = useState<AutocompleteStop | null>(null);
  const [stopSuggestions, setStopSuggestions] = useState<AutocompleteStop[]>([]);
  const [stopsLoading, setStopsLoading] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sliderFare, setSliderFare] = useState(currentMaxFare ?? maxFareBound);

  const filterPopoverRef = useRef<HTMLDivElement>(null);
  const mobileSheetRef = useRef<HTMLDivElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const searchPool = allRoutes && allRoutes.length > 0 ? allRoutes : routes;

  useEffect(() => {
    setOptimisticCategory(currentCategory);
  }, [currentCategory]);

  useEffect(() => {
    setSliderFare(currentMaxFare ?? maxFareBound);
  }, [currentMaxFare, maxFareBound]);

  // Close filter popover on outside click or Escape (never when clicking inside mobile sheet)
  useEffect(() => {
    if (!filtersOpen) return;
    function onPointerDown(e: MouseEvent) {
      const target = e.target as Node;
      const inPopover = filterPopoverRef.current?.contains(target) ?? false;
      const inMobileSheet = mobileSheetRef.current?.contains(target) ?? false;
      if (!inPopover && !inMobileSheet) {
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

  // Close stop autocomplete dropdown on outside click or Escape
  useEffect(() => {
    if (!dropdownOpen) return;
    function onPointerDown(e: MouseEvent) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setDropdownOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [dropdownOpen]);

  // Debounced live stop autocomplete (resolves canonical stops, aliases like Shan Chorangi, and Urdu names)
  useEffect(() => {
    const trimmed = quickQuery.trim();
    if (selectedStop || trimmed.length < 2) {
      setStopSuggestions([]);
      setStopsLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setStopsLoading(true);
      try {
        const lang = locale === 'ur' ? 'ur' : 'en';
        const res = await fetch(
          `${API_BASE}/stops/autocomplete?q=${encodeURIComponent(trimmed)}&limit=8&lang=${lang}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error('Autocomplete failed');
        const json = await res.json();
        setStopSuggestions(Array.isArray(json.stops) ? json.stops : []);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setStopSuggestions([]);
        }
      } finally {
        setStopsLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [quickQuery, selectedStop, locale]);

  const catMap = useMemo(
    () => new Map(categories.map((c) => [c.key, c.displayName || c.name])),
    [categories]
  );

  const effectiveMaxFare = currentMaxFare ?? maxFareBound;
  const totalCategoryRoutes = categories.reduce((s, c) => s + (c.routeCount || 0), 0);

  const farePresets = useMemo(() => {
    return [80, 100, 120].filter((v) => v >= minFareBound && v < maxFareBound);
  }, [minFareBound, maxFareBound]);

  const activeFilterCount =
    (currentCategory ? 1 : 0) +
    (currentSort !== 'code' ? 1 : 0) +
    (currentMaxFare !== undefined && currentMaxFare < maxFareBound ? 1 : 0) +
    (currentWomenOnly ? 1 : 0);

  const isSearching = Boolean(selectedStop || quickQuery.trim().length > 0);
  const hasServerFilters = activeFilterCount > 0;

  // Build searchable dictionary of all bus codes, fleet names, and stops for "Do you mean" spell correction
  const fuzzyDictionary = useMemo<FuzzyCandidate<{ type: 'code' | 'fleet' | 'stop' }>[]>(() => {
    const list: FuzzyCandidate<{ type: 'code' | 'fleet' | 'stop' }>[] = [];
    const stopCountMap = new Map<string, { name: string; count: number }>();

    for (const r of searchPool) {
      list.push({ label: r.code, weight: 200, meta: { type: 'code' } });
      const addStop = (name?: string) => {
        if (!name) return;
        const key = normalizeSearch(name);
        const prev = stopCountMap.get(key);
        if (prev) prev.count += 1;
        else stopCountMap.set(key, { name, count: 1 });
      };
      addStop(r.origin.name);
      addStop(r.destination.name);
      if (Array.isArray(r.stops)) {
        for (const st of r.stops) addStop(st.name);
      }
    }

    for (const cat of categories) {
      list.push({
        label: cat.displayName || cat.name,
        weight: 120 + (cat.routeCount || 0),
        meta: { type: 'fleet' }
      });
    }

    for (const entry of stopCountMap.values()) {
      list.push({ label: entry.name, weight: 20 + entry.count, meta: { type: 'stop' } });
    }

    return list;
  }, [searchPool, categories]);

  const filterPoolForTerm = useMemo(() => {
    return (rawTerm: string, suggestionsForTerm: AutocompleteStop[]) => {
      const qLower = rawTerm.toLowerCase();
      const qNorm = normalizeSearch(rawTerm);
      const qCompact = compactCode(rawTerm);

      const exactStopMatches = suggestionsForTerm.filter(
        (s) =>
          normalizeSearch(s.name) === qNorm ||
          (Array.isArray(s.aliases) && s.aliases.some((a) => normalizeSearch(a) === qNorm))
      );
      const activeStopMatches = exactStopMatches.length > 0 ? exactStopMatches : suggestionsForTerm;
      const matchedStopIdSet = new Set(activeStopMatches.map((s) => String(s._id)));

      const scored: { route: RouteItem; rank: number; idx: number }[] = [];

      searchPool.forEach((r, idx) => {
        const codeLower = r.code.toLowerCase();
        const codeCompact = compactCode(r.code);
        const originNorm = normalizeSearch(r.origin.name);
        const destNorm = normalizeSearch(r.destination.name);
        const catLabel = (catMap.get(r.category) || r.categoryName || '').toLowerCase();
        const catNorm = normalizeSearch(catLabel);

        // Rank 0: Exact bus code match (handles "R-1", "r1", "R 1", "w11", "4l", "marwat")
        if (codeLower === qLower || (qCompact.length > 0 && codeCompact === qCompact)) {
          scored.push({ route: r, rank: 0, idx });
          return;
        }

        // Rank 1: Bus code starts with query (e.g. "R-1" -> R-10, R-11; "EV" -> EV-1..EV-5)
        if (
          codeLower.startsWith(qLower) ||
          (qCompact.length > 0 && codeCompact.startsWith(qCompact))
        ) {
          scored.push({ route: r, rank: 1, idx });
          return;
        }

        // Rank 2: Exact stop / alias match resolved via autocomplete API (e.g. "Shan Chorangi", "NIPA")
        if (matchedStopIdSet.size > 0) {
          const hasStopId =
            (Array.isArray(r.stops) &&
              r.stops.some((st) => matchedStopIdSet.has(String(st.stopId)))) ||
            matchedStopIdSet.has(String(r.origin.stopId)) ||
            matchedStopIdSet.has(String(r.destination.stopId));

          if (hasStopId) {
            const isEndpoint =
              matchedStopIdSet.has(String(r.origin.stopId)) ||
              matchedStopIdSet.has(String(r.destination.stopId));
            scored.push({ route: r, rank: isEndpoint ? 2 : 3, idx });
            return;
          }
          if (exactStopMatches.length > 0) {
            if (codeLower.includes(qLower) || (qCompact.length > 1 && codeCompact.includes(qCompact))) {
              scored.push({ route: r, rank: 2, idx });
            }
            return;
          }
        }

        // Rank 2-3: Route code contains query, or origin/destination/fleet matches
        if (codeLower.includes(qLower) || (qCompact.length > 1 && codeCompact.includes(qCompact))) {
          scored.push({ route: r, rank: 2, idx });
          return;
        }

        if (originNorm.includes(qNorm) || destNorm.includes(qNorm)) {
          const exactEndpoint = originNorm === qNorm || destNorm === qNorm;
          scored.push({ route: r, rank: exactEndpoint ? 2 : 3, idx });
          return;
        }

        if (catLabel.includes(qLower) || catNorm.includes(qNorm)) {
          scored.push({ route: r, rank: 4, idx });
          return;
        }

        // Rank 5: Any intermediate stop name along the route matches
        if (
          Array.isArray(r.stops) &&
          r.stops.length > 0 &&
          r.stops.some((st) => normalizeSearch(st.name).includes(qNorm))
        ) {
          scored.push({ route: r, rank: 5, idx });
        }
      });

      scored.sort((a, b) => a.rank - b.rank || a.idx - b.idx);
      return scored.map((item) => item.route);
    };
  }, [searchPool, catMap]);

  // Stop-aware, code-aware & fuzzy typo auto-correct across ALL 77 routes (pages 1..4)
  const { filteredRoutes, didYouMeanList, autoCorrectedTerm } = useMemo(() => {
    // 1. Exact stop selected from autocomplete dropdown -> every route passing through that stop
    if (selectedStop) {
      const targetId = String(selectedStop._id);
      const targetNorm = normalizeSearch(selectedStop.name);
      const matched = searchPool.filter((r) => {
        if (Array.isArray(r.stops) && r.stops.length > 0) {
          return r.stops.some(
            (st) => String(st.stopId) === targetId || normalizeSearch(st.name) === targetNorm
          );
        }
        return (
          String(r.origin.stopId) === targetId ||
          String(r.destination.stopId) === targetId ||
          normalizeSearch(r.origin.name) === targetNorm ||
          normalizeSearch(r.destination.name) === targetNorm
        );
      });
      return { filteredRoutes: matched, didYouMeanList: [] as string[], autoCorrectedTerm: null as string | null };
    }

    const rawQ = quickQuery.trim();
    if (!rawQ) {
      return { filteredRoutes: routes, didYouMeanList: [] as string[], autoCorrectedTerm: null as string | null };
    }

    const directMatches = filterPoolForTerm(rawQ, stopSuggestions);
    if (directMatches.length > 0) {
      return { filteredRoutes: directMatches, didYouMeanList: [] as string[], autoCorrectedTerm: null as string | null };
    }

    // 2. Zero exact matches -> 1-2 character typo auto-correct ("Do you mean: ...")
    const fuzzyHits = findFuzzySuggestions(rawQ, fuzzyDictionary, 4);
    if (fuzzyHits.length === 0) {
      return { filteredRoutes: [] as RouteItem[], didYouMeanList: [] as string[], autoCorrectedTerm: null as string | null };
    }

    const topTerm = fuzzyHits[0].label;
    const autoMatches = filterPoolForTerm(topTerm, []);
    return {
      filteredRoutes: autoMatches,
      didYouMeanList: fuzzyHits.map((h) => h.label),
      autoCorrectedTerm: autoMatches.length > 0 ? topTerm : null
    };
  }, [routes, searchPool, quickQuery, selectedStop, stopSuggestions, filterPoolForTerm, fuzzyDictionary]);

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

  function clearSearch() {
    setQuickQuery('');
    setSelectedStop(null);
    setStopSuggestions([]);
    setDropdownOpen(false);
  }

  function clearAll() {
    setOptimisticCategory('');
    setSliderFare(maxFareBound);
    clearSearch();
    setFiltersOpen(false);
    startTransition(() => {
      router.push(pathname);
    });
  }

  function handleSelectStop(stop: AutocompleteStop) {
    setSelectedStop(stop);
    setQuickQuery(stop.displayName || stop.name);
    setDropdownOpen(false);
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setDropdownOpen(false);
    const trimmed = quickQuery.trim();
    if (!selectedStop && trimmed && stopSuggestions.length > 0) {
      const qNorm = normalizeSearch(trimmed);
      const exact = stopSuggestions.find(
        (s) =>
          normalizeSearch(s.name) === qNorm ||
          (Array.isArray(s.aliases) && s.aliases.some((a) => normalizeSearch(a) === qNorm))
      );
      if (exact) {
        handleSelectStop(exact);
      }
    }
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  const activeCategoryLabel = currentCategory ? catMap.get(currentCategory) || currentCategory : '';
  const showStopDropdown =
    dropdownOpen && !selectedStop && quickQuery.trim().length >= 2 && (stopsLoading || stopSuggestions.length > 0);

  const filterControlsBody = (
    <div className="space-y-5">
      {/* Bus Fleets (All Fleets + Individual Fleets) */}
      <div className="space-y-2.5 border-b border-[#e8edf3] pb-4">
        <div className="flex items-center justify-between">
          <span className="block text-xs font-bold uppercase tracking-wider text-[#5a6272]">
            {t('allCategories')}
          </span>
          {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0476af]" aria-hidden="true" />}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => updateParams({ category: '' })}
            aria-pressed={!optimisticCategory}
            className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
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
                className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all ${
                  active
                    ? 'border-[#0476af] bg-[#0476af]/10 font-semibold text-[#0476af]'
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
        </div>
      </div>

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

  const searchCard = (
    <form
      onSubmit={handleSearchSubmit}
      className="rounded-[28px] bg-white p-5 sm:p-7"
      style={{
        border: '1px solid #e6ebf1',
        boxShadow: '0 24px 64px -22px rgba(15, 19, 26, 0.12)'
      }}
    >
      {/* Top Card Header Strip (Matches Plan Trip Card) */}
      <div className="flex items-center justify-between gap-3 border-b border-[#e8edf3] pb-4">
        <label htmlFor="routes-quick-filter" className="flex items-center gap-2">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#0476af] ring-4 ring-sky-100"
            aria-hidden="true"
          />
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[#5a6272]">
            {t('title')}
          </span>
        </label>
        <span className="font-mono text-[11px] font-extrabold text-[#0476af]">
          {t('routesCount', { count: totalRoutes })}
        </span>
      </div>

      {/* Search Input + Filter Button */}
      <div className="mt-5 space-y-4">
        <div ref={searchBoxRef} className="relative">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0476af]"
                aria-hidden="true"
              />
              <input
                id="routes-quick-filter"
                type="text"
                autoComplete="off"
                value={quickQuery}
                onChange={(e) => {
                  setQuickQuery(e.target.value);
                  if (selectedStop) setSelectedStop(null);
                  setDropdownOpen(true);
                }}
                onFocus={() => {
                  if (!selectedStop && quickQuery.trim().length >= 2) {
                    setDropdownOpen(true);
                  }
                }}
                placeholder={t('quickFilterPlaceholder')}
                className="min-h-[52px] w-full rounded-2xl border border-[#e0e5eb] bg-[#f8fafc] pe-10 ps-11 py-3 text-sm font-medium text-[#0f131a] placeholder:font-normal placeholder:text-[#94a3b8] transition-all focus:border-[#0476af] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0476af]/10 sm:text-[15px]"
              />
              {(quickQuery || selectedStop) && (
                <button
                  type="button"
                  onClick={clearSearch}
                  aria-label="Clear filter"
                  className="absolute end-2 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#94a3b8] hover:bg-slate-100 hover:text-[#0f131a]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Unified Filter Icon Button right beside the Search Bar */}
            <div ref={filterPopoverRef} className="relative shrink-0">
              <button
                type="button"
                aria-expanded={filtersOpen}
                aria-label={t('filters')}
                title={t('filters')}
                onClick={() => setFiltersOpen((prev) => !prev)}
                className={`relative inline-flex h-[52px] w-[52px] shrink-0 cursor-pointer items-center justify-center rounded-2xl border transition-all ${
                  activeFilterCount > 0 || filtersOpen
                    ? 'border-[#0476af] bg-[#0476af]/10 text-[#0476af]'
                    : 'border-[#e0e5eb] bg-[#f8fafc] text-[#0f131a] hover:border-[#0476af]/50 hover:bg-white hover:text-[#0476af]'
                }`}
              >
                <SlidersHorizontal className="h-4.5 w-4.5" aria-hidden="true" />
                {activeFilterCount > 0 && (
                  <span className="absolute -end-1.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#0476af] px-1 text-[11px] font-extrabold text-white shadow-xs">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {/* Desktop Popover Panel (All Fleets + Sort + Max Fare + Women-Only) */}
              {filtersOpen && (
                <div className="absolute end-0 top-full z-40 mt-2.5 hidden max-h-[80vh] w-[420px] overflow-y-auto rounded-[24px] border border-[#e0e5eb] bg-white p-5 shadow-[0_24px_60px_-16px_rgba(11,14,20,0.28)] md:block">
                  {filterControlsBody}
                </div>
              )}
            </div>
          </div>

          {/* Stop Autocomplete Suggestions Dropdown */}
          {showStopDropdown && (
            <div className="absolute inset-x-0 top-full z-40 mt-2 overflow-hidden rounded-2xl border border-[#e0e5eb] bg-white shadow-[0_20px_50px_-15px_rgba(11,14,20,0.24)]">
              <div className="flex items-center justify-between border-b border-[#e8edf3] bg-[#f8fafc] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-[#5a6272]">
                <span>{t('matchingStopsHeader')}</span>
                {stopsLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0476af]" />}
              </div>
              <ul className="max-h-64 divide-y divide-[#f1f5f9] overflow-auto py-1">
                {stopSuggestions.map((stop) => (
                  <li key={stop._id}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectStop(stop);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-start transition-colors hover:bg-sky-50/70"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-[#0476af]">
                          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#0f131a]">
                            {stop.displayName || stop.name}
                          </p>
                          {stop.aliases && stop.aliases.length > 0 && (
                            <p className="truncate text-[11px] text-[#5a6272]">
                              {stop.aliases.slice(0, 3).join(' · ')}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#f8fafc] px-2.5 py-0.5 text-xs font-semibold text-[#0476af] ring-1 ring-[#e0e5eb]">
                        {t('routesCount', { count: stop.routeCount })}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Hairline Divider */}
        <div className="h-px bg-[#e8edf3]" aria-hidden="true" />

        {/* All Fleets Aligned 2-Column Grid (Between Search Field & Search Button — hidden on mobile) */}
        <div className="hidden space-y-1.5 md:block">
          <button
            type="button"
            onClick={() => updateParams({ category: '' })}
            aria-pressed={!optimisticCategory}
            className={`flex min-h-[36px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              !optimisticCategory
                ? 'border-[#0476af] bg-[#0476af] text-white'
                : 'border-[#e6ebf1] bg-[#f8fafc] text-[#0f131a] hover:border-[#0476af]/45 hover:bg-white hover:text-[#0476af]'
            }`}
          >
            <span className="truncate">{t('allCategories')}</span>
            {totalCategoryRoutes > 0 && (
              <span
                className={`shrink-0 font-mono text-[11px] font-bold tabular-nums ${
                  !optimisticCategory ? 'text-white/85' : 'text-[#5a6272]'
                }`}
              >
                {totalCategoryRoutes}
              </span>
            )}
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            {categories.map((cat) => {
              const active = optimisticCategory === cat.key;
              const dotColor = CATEGORY_DOT[cat.key] || CATEGORY_DOT.other;
              const rawLabel = cat.displayName || cat.name;
              const compactLabel = rawLabel
                .replace(/\s*\([^)]*\)\s*/g, '')
                .replace(/^Double Decker Bus$/i, 'Double Decker')
                .trim();
              return (
                <button
                  key={cat.key}
                  type="button"
                  title={rawLabel}
                  onClick={() => updateParams({ category: cat.key })}
                  aria-pressed={active}
                  className={`flex min-h-[36px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#0476af] bg-[#0476af] text-white'
                      : 'border-[#e6ebf1] bg-[#f8fafc] text-[#0f131a] hover:border-[#0476af]/45 hover:bg-white hover:text-[#0476af]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: active ? '#ffffff' : dotColor }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{compactLabel}</span>
                  </span>
                  <span
                    className={`shrink-0 font-mono text-[11px] font-bold tabular-nums ${
                      active ? 'text-white/85' : 'text-[#5a6272]'
                    }`}
                  >
                    {cat.routeCount}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Hairline Divider */}
        <div className="hidden h-px bg-[#e8edf3] md:block" aria-hidden="true" />

        {/* Full-Width Primary Search Button (Matches Plan Trip CTA) */}
        <button
          type="submit"
          className="inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#0476af] px-7 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#03608f]"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          <span>{locale === 'ur' ? 'تلاش کریں' : 'Search'}</span>
        </button>
      </div>
    </form>
  );

  return (
    <div className="space-y-8 sm:space-y-10">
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
          DO YOU MEAN — AUTO-CORRECT BANNER (1-2 Character Typo Recovery)
         ===================================================================== */}
      {!hasError && didYouMeanList.length > 0 && (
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
                onClick={() => {
                  setSelectedStop(null);
                  setQuickQuery(suggestion);
                  setDropdownOpen(false);
                }}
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

      {/* =====================================================================
          RESULTS META & DISMISSIBLE ACTIVE FILTER CHIPS BAR
         ===================================================================== */}
      {!hasError && (
        <div
          ref={resultsRef}
          className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e6ebf1] px-1 pt-6 sm:pt-7"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#5a6272] sm:text-sm">
              {t('showingCount', {
                shown: filteredRoutes.length,
                total: isSearching ? filteredRoutes.length : totalRoutes
              })}
            </span>

            {(hasServerFilters || isSearching) && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-[#94a3b8]">{t('activeFiltersLabel')}</span>

                {selectedStop && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    className="inline-flex items-center gap-1 rounded-full border border-[#e0e5eb] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#0f131a] hover:border-[#0476af] hover:text-[#0476af]"
                  >
                    <MapPin className="h-3 w-3 text-[#0476af]" aria-hidden="true" />
                    <span>
                      {t('passingThroughBadge', {
                        stop: selectedStop.displayName || selectedStop.name
                      })}
                    </span>
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}

                {currentCategory && (
                  <button
                    type="button"
                    onClick={() => updateParams({ category: '' })}
                    className="inline-flex items-center gap-1 rounded-full border border-[#0476af]/30 bg-[#e8f5fd] px-2.5 py-0.5 text-xs font-semibold text-[#0369a1] hover:bg-[#dbeafe]"
                  >
                    <span>{activeCategoryLabel}</span>
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}

                {currentSort !== 'code' && (
                  <button
                    type="button"
                    onClick={() => updateParams({ sort: 'code' })}
                    className="inline-flex items-center gap-1 rounded-full border border-[#e0e5eb] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#334155] hover:border-[#0476af]"
                  >
                    <span>{currentSort === 'fare' ? t('sortFare') : t('sortStops')}</span>
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}

                {currentMaxFare !== undefined && currentMaxFare < maxFareBound && (
                  <button
                    type="button"
                    onClick={() => updateParams({ maxFare: String(maxFareBound) })}
                    className="inline-flex items-center gap-1 rounded-full border border-[#e0e5eb] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#0f131a] hover:border-[#0476af]"
                  >
                    <span>{t('fareUpTo', { fare: currentMaxFare })}</span>
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}

                {currentWomenOnly && (
                  <button
                    type="button"
                    onClick={() => updateParams({ womenOnly: '' })}
                    className="inline-flex items-center gap-1 rounded-full border border-[#e0e5eb] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#0f131a] hover:border-[#0476af]"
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
            onClick={clearSearch}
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
          NUMBERED PILL PAGINATION (Hidden while searching across all 77 routes)
         ===================================================================== */}
      {!hasError && !isSearching && routes.length > 0 && totalPages > 1 && pageHrefs.length > 0 && (
        <div className="flex flex-col items-center justify-between gap-4 border-t border-[#e0e5eb] pt-6 sm:flex-row">
          <span className="font-mono-eyebrow text-[11px] text-[#5a6272]">
            {t('pageOf', { page: currentPage, total: totalPages })}
          </span>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {currentPage > 1 && pageHrefs[currentPage - 2] && (
              <Link
                href={pageHrefs[currentPage - 2].href}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#e0e5eb] bg-white px-4 py-1.5 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af] hover:text-[#0476af] sm:text-sm"
              >
                <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                <span>{t('prevPage')}</span>
              </Link>
            )}

            <div className="flex items-center gap-1.5">
              {pageHrefs.map((item) => (
                <Link
                  key={item.page}
                  href={item.href}
                  aria-current={item.page === currentPage ? 'page' : undefined}
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold transition-all sm:text-sm ${
                    item.page === currentPage
                      ? 'bg-[#0476af] text-white shadow-sm shadow-[#0476af]/30'
                      : 'border border-[#e0e5eb] bg-white text-[#5a6272] hover:border-[#0476af]/50 hover:text-[#0476af]'
                  }`}
                >
                  {item.page}
                </Link>
              ))}
            </div>

            {currentPage < totalPages && pageHrefs[currentPage] && (
              <Link
                href={pageHrefs[currentPage].href}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#0476af] px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#03608f] sm:text-sm"
              >
                <span>{t('nextPage')}</span>
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          MOBILE FILTER BOTTOM SHEET
         ===================================================================== */}
      {filtersOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-xs md:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFiltersOpen(false);
          }}
        >
          <div
            ref={mobileSheetRef}
            className="max-h-[86vh] w-full space-y-5 overflow-y-auto rounded-t-[28px] bg-white p-5 pb-7 shadow-2xl"
          >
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
