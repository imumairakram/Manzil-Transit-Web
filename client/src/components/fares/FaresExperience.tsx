'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import {
  ArrowRight,
  ArrowUpDown,
  Bus,
  Calculator,
  ChevronDown,
  ChevronRight,
  CreditCard,
  LayoutGrid,
  Loader2,
  Navigation,
  Route,
  ShieldCheck,
  Sparkles,
  Table2,
  Ticket,
  TrendingDown,
  Wallet,
  Wind,
  Zap
} from 'lucide-react';
import { Link } from '@/i18n/routing';
import { Badge } from '@/components/ui/Badge';
import { StopCombobox } from '@/components/search/StopCombobox';
import { applyPinkFilterWithReplacements } from '@/lib/planFilter';
import type {
  AutocompleteStop,
  Category,
  CategoryGroup,
  PlanResponse
} from '@/types/transit';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5000/api/v1';

interface FleetVisualMeta {
  imageSrc: string;
  glowRgb: string;
  accentHex: string;
  barClass: string;
  isAc: boolean;
  isBudget: boolean;
  traits: ('ac' | 'electric' | 'women' | 'brt' | 'scenic' | 'budget' | 'cardCash' | 'cash')[];
}

const GROUP_VISUAL: Record<CategoryGroup, FleetVisualMeta> = {
  red: {
    imageSrc: '/assets/buses/pbs.jpg',
    glowRgb: '220, 38, 38',
    accentHex: '#dc2626',
    barClass: 'from-red-500 to-rose-600',
    isAc: true,
    isBudget: false,
    traits: ['ac', 'cardCash']
  },
  ev: {
    imageSrc: '/assets/buses/ev.jpg',
    glowRgb: '5, 150, 105',
    accentHex: '#059669',
    barClass: 'from-emerald-500 to-teal-600',
    isAc: true,
    isBudget: false,
    traits: ['ac', 'electric', 'cardCash']
  },
  pink: {
    imageSrc: '/assets/buses/pink-bus.jpeg',
    glowRgb: '219, 39, 119',
    accentHex: '#db2777',
    barClass: 'from-pink-500 to-rose-500',
    isAc: true,
    isBudget: false,
    traits: ['women', 'ac', 'cardCash']
  },
  brt: {
    imageSrc: '/assets/buses/brt.jpg',
    glowRgb: '2, 132, 199',
    accentHex: '#0284c7',
    barClass: 'from-sky-500 to-blue-600',
    isAc: true,
    isBudget: false,
    traits: ['brt', 'ac', 'cardCash']
  },
  double_decker: {
    imageSrc: '/assets/buses/double-decker.jpg',
    glowRgb: '124, 58, 237',
    accentHex: '#7c3aed',
    barClass: 'from-violet-500 to-purple-600',
    isAc: true,
    isBudget: false,
    traits: ['scenic', 'ac', 'cash']
  },
  local: {
    imageSrc: '/assets/buses/mini.jpg',
    glowRgb: '217, 119, 6',
    accentHex: '#d97706',
    barClass: 'from-amber-500 to-orange-500',
    isAc: false,
    isBudget: true,
    traits: ['budget', 'cash']
  },
  other: {
    imageSrc: '/assets/buses/bedford.jpg',
    glowRgb: '71, 85, 105',
    accentHex: '#475569',
    barClass: 'from-slate-500 to-slate-700',
    isAc: false,
    isBudget: true,
    traits: ['budget', 'cash']
  }
};

const POPULAR_CORRIDORS = [
  { from: 'NIPA Chorangi', fromSlug: 'nipa-chorangi', to: 'Tower', toSlug: 'tower' },
  { from: 'Airport', fromSlug: 'airport', to: 'Nursery', toSlug: 'nursery' },
  { from: 'Veta Chorangi', fromSlug: 'veta-chorangi', to: 'Quaidabad', toSlug: 'quaidabad' },
  { from: 'Sohrab Goth', fromSlug: 'sohrab-goth', to: 'Saddar', toSlug: 'saddar' }
];

function formatNumber(n: number): string {
  return Math.round(n).toLocaleString('en-PK');
}

function formatFareRange(min: number, max: number): string {
  return min === max ? `PKR ${min}` : `PKR ${min}–${max}`;
}

function AnimatedNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    if (startVal === endVal) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const duration = prefersReduced ? 0 : 360;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = duration === 0 ? 1 : Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(startVal + (endVal - startVal) * eased);
      setDisplay(next);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = endVal;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return <span className="tabular-nums">{formatNumber(display)}</span>;
}

type DistanceTier = 'short' | 'mid' | 'full';
type FleetFilter = 'all' | 'ac' | 'women' | 'budget';
type FleetSort = 'order' | 'lowest' | 'routes';
type ExplorerView = 'cards' | 'table';

interface FaresExperienceProps {
  categories: Category[];
}

export function FaresExperience({ categories }: FaresExperienceProps) {
  const t = useTranslations('fares');
  const tPlanner = useTranslations('planner');
  const locale = useLocale();

  const calcSectionRef = useRef<HTMLElement>(null);
  const calcFleetScrollRef = useRef<HTMLDivElement>(null);
  const [calcFleetsAtEnd, setCalcFleetsAtEnd] = useState(false);

  const isUrdu = locale === 'ur';

  function handleCalcFleetScroll() {
    const el = calcFleetScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 4) {
      setCalcFleetsAtEnd(false);
      return;
    }
    setCalcFleetsAtEnd(Math.abs(el.scrollLeft) >= maxScroll - 8);
  }

  function handleAdvanceCalcFleets() {
    const el = calcFleetScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 4) return;
    if (Math.abs(el.scrollLeft) >= maxScroll - 8) {
      el.scrollTo({ left: 0, behavior: 'smooth' });
      return;
    }
    const step = Math.max(160, Math.round(el.clientWidth * 0.65));
    el.scrollBy({ left: (isUrdu ? -1 : 1) * step, behavior: 'smooth' });
  }

  // =========================================================================
  // 1. COMMUTE BUDGET & SAVINGS CALCULATOR STATE
  // =========================================================================
  const [selectedFleetKey, setSelectedFleetKey] = useState<string>(
    categories[0]?.key || 'red_bus'
  );
  const [distanceTier, setDistanceTier] = useState<DistanceTier>('mid');
  const [daysPerWeek, setDaysPerWeek] = useState<number>(5);
  const [tripsPerDay, setTripsPerDay] = useState<number>(2);
  const [hasTransfer, setHasTransfer] = useState<boolean>(false);

  const selectedFleet = useMemo(
    () => categories.find((c) => c.key === selectedFleetKey) || categories[0],
    [categories, selectedFleetKey]
  );

  const singleLegFare = useMemo(() => {
    if (!selectedFleet) return 50;
    const min = selectedFleet.fareRange?.min ?? 50;
    const max = selectedFleet.fareRange?.max ?? min;
    if (distanceTier === 'short') return min;
    if (distanceTier === 'full') return max;
    return Math.round((min + max) / 2);
  }, [selectedFleet, distanceTier]);

  const transferExtra = hasTransfer
    ? Math.max(50, selectedFleet?.fareRange?.min ?? 50)
    : 0;
  const farePerJourney = singleLegFare + transferExtra;
  const dailyCost = farePerJourney * tripsPerDay;
  const weeklyCost = dailyCost * daysPerWeek;
  const monthlyJourneys = Math.round(daysPerWeek * 4.33 * tripsPerDay);
  const monthlyCost = Math.round(dailyCost * daysPerWeek * 4.33);
  const yearlyCost = monthlyCost * 12;

  // Karachi comparative monthly estimates (per journey: bike ~135, rickshaw ~260, ride-hail car ~480)
  const distanceMultiplier =
    distanceTier === 'short' ? 0.72 : distanceTier === 'full' ? 1.25 : 1;
  const bikeMonthly = Math.round(monthlyJourneys * 135 * distanceMultiplier);
  const rickshawMonthly = Math.round(monthlyJourneys * 260 * distanceMultiplier);
  const rideHailMonthly = Math.round(monthlyJourneys * 480 * distanceMultiplier);
  const monthlySavings = Math.max(0, rideHailMonthly - monthlyCost);
  const savingsPercent =
    rideHailMonthly > 0 ? Math.round((monthlySavings / rideHailMonthly) * 100) : 0;

  const sliderProgress = ((daysPerWeek - 1) / 6) * 100;

  const jumpToCalculatorWithFleet = useCallback((fleetKey: string) => {
    setSelectedFleetKey(fleetKey);
    calcSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  // =========================================================================
  // 2. LIVE POINT-TO-POINT ROUTE FARE ESTIMATOR STATE
  // =========================================================================
  const [fromQuery, setFromQuery] = useState('');
  const [fromSlug, setFromSlug] = useState('');
  const [toQuery, setToQuery] = useState('');
  const [toSlug, setToSlug] = useState('');
  const [estimatorPinkOnly, setEstimatorPinkOnly] = useState(false);
  const [estimatorLoading, setEstimatorLoading] = useState(false);
  const [estimatorError, setEstimatorError] = useState<string | null>(null);
  const [planResult, setPlanResult] = useState<PlanResponse | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const runFareLookup = useCallback(
    async (origin: string, dest: string, womenOnly: boolean) => {
      if (!origin.trim() || !dest.trim()) return;
      if (origin.trim().toLowerCase() === dest.trim().toLowerCase()) {
        setEstimatorError(tPlanner('sameStopError'));
        return;
      }

      setEstimatorLoading(true);
      setEstimatorError(null);
      setHasSearched(true);

      try {
        const qs = new URLSearchParams({
          from: origin.trim(),
          to: dest.trim(),
          sort: 'fare',
          includeTransfers: '1'
        });
        if (womenOnly) qs.set('womenOnly', 'true');

        const res = await fetch(`${API_BASE}/plan?${qs.toString()}`);
        if (!res.ok) throw new Error('Lookup failed');
        const rawData = (await res.json()) as PlanResponse;
        const data = await applyPinkFilterWithReplacements(rawData, {
          apiBase: API_BASE,
          womenOnly,
          sort: 'fare'
        });
        setPlanResult(data);
      } catch {
        setPlanResult(null);
        setEstimatorError(t('estimatorError'));
      } finally {
        setEstimatorLoading(false);
      }
    },
    [t, tPlanner]
  );

  function handleEstimatorSubmit(e: React.FormEvent) {
    e.preventDefault();
    runFareLookup(fromSlug || fromQuery, toSlug || toQuery, estimatorPinkOnly);
  }

  function handleSwapStops() {
    const nextFromQ = toQuery;
    const nextFromS = toSlug;
    const nextToQ = fromQuery;
    const nextToS = fromSlug;
    setFromQuery(nextFromQ);
    setFromSlug(nextFromS);
    setToQuery(nextToQ);
    setToSlug(nextToS);
    if (hasSearched && (nextFromS || nextFromQ) && (nextToS || nextToQ)) {
      runFareLookup(nextFromS || nextFromQ, nextToS || nextToQ, estimatorPinkOnly);
    }
  }

  function handlePresetCorridor(corridor: (typeof POPULAR_CORRIDORS)[number]) {
    setFromQuery(corridor.from);
    setFromSlug(corridor.fromSlug);
    setToQuery(corridor.to);
    setToSlug(corridor.toSlug);
    runFareLookup(corridor.fromSlug, corridor.toSlug, estimatorPinkOnly);
  }

  // =========================================================================
  // 3. FLEET FARE MATRIX EXPLORER STATE
  // =========================================================================
  const [fleetFilter, setFleetFilter] = useState<FleetFilter>('all');
  const [fleetSort, setFleetSort] = useState<FleetSort>('order');
  const [explorerView, setExplorerView] = useState<ExplorerView>('cards');

  const globalMinFare = useMemo(() => {
    if (!categories.length) return 30;
    return Math.min(...categories.map((c) => c.fareRange?.min ?? 30));
  }, [categories]);

  const globalMaxFare = useMemo(() => {
    if (!categories.length) return 150;
    return Math.max(...categories.map((c) => c.fareRange?.max ?? 150));
  }, [categories]);

  const filteredCategories = useMemo(() => {
    const list = categories.filter((c) => {
      const meta = GROUP_VISUAL[c.group] || GROUP_VISUAL.other;
      if (fleetFilter === 'ac') return meta.isAc;
      if (fleetFilter === 'women') return c.womenOnly || c.group === 'pink';
      if (fleetFilter === 'budget') return meta.isBudget || (c.fareRange?.min ?? 50) <= 40;
      return true;
    });

    return [...list].sort((a, b) => {
      if (fleetSort === 'lowest') {
        return (a.fareRange?.min ?? 999) - (b.fareRange?.min ?? 999);
      }
      if (fleetSort === 'routes') {
        return (b.routeCount ?? 0) - (a.routeCount ?? 0);
      }
      return (a.sortOrder ?? 99) - (b.sortOrder ?? 99);
    });
  }, [categories, fleetFilter, fleetSort]);

  function getTraitLabel(trait: FleetVisualMeta['traits'][number]) {
    switch (trait) {
      case 'ac':
        return { label: t('traitAc'), Icon: Wind };
      case 'electric':
        return { label: t('traitElectric'), Icon: Zap };
      case 'women':
        return { label: t('traitWomen'), Icon: ShieldCheck };
      case 'brt':
        return { label: t('traitBrt'), Icon: Sparkles };
      case 'scenic':
        return { label: t('traitScenic'), Icon: Bus };
      case 'budget':
        return { label: t('traitBudget'), Icon: Wallet };
      case 'cardCash':
        return { label: t('traitCardCash'), Icon: CreditCard };
      case 'cash':
        return { label: t('traitCash'), Icon: Ticket };
    }
  }

  function getSpectrumPosition(min: number, max: number) {
    const span = Math.max(globalMaxFare - globalMinFare, 1);
    const leftPct = Math.max(0, Math.min(92, ((min - globalMinFare) / span) * 100));
    const rawWidth = ((max - min) / span) * 100;
    const widthPct = Math.max(10, Math.min(100 - leftPct, rawWidth));
    return { leftPct, widthPct };
  }

  // =========================================================================
  // 4. FAQ STATE
  // =========================================================================
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(null);
  const faqItems = [
    { q: t('faq1Q'), a: t('faq1A') },
    { q: t('faq2Q'), a: t('faq2A') },
    { q: t('faq3Q'), a: t('faq3A') },
    { q: t('faq4Q'), a: t('faq4A') }
  ];

  const directTickets = planResult?.results?.slice(0, 4) ?? [];
  const transferTickets =
    directTickets.length === 0 ? (planResult?.journeys?.slice(0, 3) ?? []) : [];

  return (
    <div className="min-w-0 space-y-8 sm:space-y-16">
      {/* =====================================================================
          SECTION 2: INTERACTIVE COMMUTE BUDGET & SAVINGS CALCULATOR
          (Stripe + Wise + Linear Inspired Split Layout)
         ===================================================================== */}
      <section
        id="commute-calculator"
        ref={calcSectionRef}
        className="scroll-mt-24 space-y-4 sm:space-y-8"
      >
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl space-y-1 sm:space-y-2.5">
            <p className="font-mono-eyebrow inline-flex items-center gap-2 text-[#0476af]">
              <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('calcEyebrow')}</span>
            </p>
            <h2 className="font-heading text-xl font-bold tracking-tight text-[#0f131a] sm:text-4xl">
              {t('calcTitle')}
            </h2>
            <p className="hidden text-sm leading-relaxed text-[#5a6272] sm:block sm:text-base">
              {t('calcSubtitle')}
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:gap-6 lg:grid-cols-12 lg:items-start">
          {/* LEFT: Tactile Calculator Controls (min-w-0 prevents flex-nowrap children from expanding grid track) */}
          <div
            className="card-clean min-w-0 space-y-5 overflow-hidden p-4 sm:space-y-7 sm:p-8 lg:col-span-7"
            style={{
              backgroundImage:
                'radial-gradient(420px 240px at 100% 0%, rgba(4, 118, 175, 0.07), transparent 72%)'
            }}
          >
            {/* 1. Fleet Selector Pills */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold tracking-wide text-[#0f131a] uppercase">
                  {t('calcFleetLabel')}
                </span>
                <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-[#0476af]">
                  <bdi dir="ltr">
                    {t('calcPerTripNote', { fare: formatNumber(farePerJourney) })}
                  </bdi>
                </span>
              </div>

              <div className="relative -mx-4 sm:mx-0">
                <div
                  ref={calcFleetScrollRef}
                  onScroll={handleCalcFleetScroll}
                  className="no-scrollbar flex flex-nowrap gap-2.5 overflow-x-auto pb-1 pe-12 ps-4 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 sm:pb-0"
                >
                  {categories.map((cat) => {
                    const active = cat.key === selectedFleet?.key;
                    const meta = GROUP_VISUAL[cat.group] || GROUP_VISUAL.other;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setSelectedFleetKey(cat.key)}
                        className={`group flex w-[144px] shrink-0 cursor-pointer flex-col items-start justify-between rounded-2xl border p-3 text-start transition-all sm:w-auto sm:p-3.5 ${
                          active
                            ? 'border-[#0476af] bg-sky-50/70 shadow-sm ring-1 ring-[#0476af]/25'
                            : 'border-[#e0e5eb] bg-[#f8fafc] hover:border-[#0476af]/40 hover:bg-white'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: meta.accentHex }}
                            aria-hidden="true"
                          />
                          <span className="text-[11px] font-bold text-[#5a6272]">
                            <bdi dir="ltr">
                              {formatFareRange(cat.fareRange.min, cat.fareRange.max)}
                            </bdi>
                          </span>
                        </div>
                        <span
                          className={`mt-2 line-clamp-1 text-xs font-bold sm:text-sm ${
                            active ? 'text-[#0476af]' : 'text-[#0f131a]'
                          }`}
                        >
                          {cat.displayName || cat.name}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Mobile-only right-side scroll arrow button */}
                <div className="pointer-events-none absolute inset-y-0 end-0 flex items-center bg-gradient-to-l from-white via-white/95 to-transparent pb-1 pe-2 ps-5 rtl:bg-gradient-to-r sm:hidden">
                  <button
                    type="button"
                    onClick={handleAdvanceCalcFleets}
                    aria-label={calcFleetsAtEnd ? 'Scroll fleets back to start' : 'Show more fleets'}
                    className="pointer-events-auto inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#dbe3ec] bg-white text-[#0476af] shadow-sm transition-colors hover:border-[#0476af] hover:bg-sky-50 active:scale-95"
                  >
                    <ChevronRight
                      className={`h-4 w-4 transition-transform duration-200 rtl:rotate-180 ${
                        calcFleetsAtEnd ? 'rotate-180 rtl:rotate-0' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* 2. Distance Tier Segmented Control */}
            <div className="space-y-2.5">
              <span className="block text-xs font-bold tracking-wide text-[#0f131a] uppercase">
                {t('calcDistanceLabel')}
              </span>
              <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[#e0e5eb] bg-[#f8fafc] p-1.5">
                {(
                  [
                    { key: 'short', label: t('calcDistShort'), price: selectedFleet?.fareRange.min ?? 30 },
                    {
                      key: 'mid',
                      label: t('calcDistMid'),
                      price: Math.round(
                        ((selectedFleet?.fareRange.min ?? 30) +
                          (selectedFleet?.fareRange.max ?? 50)) /
                          2
                      )
                    },
                    { key: 'full', label: t('calcDistFull'), price: selectedFleet?.fareRange.max ?? 100 }
                  ] as const
                ).map((tier) => {
                  const active = distanceTier === tier.key;
                  return (
                    <button
                      key={tier.key}
                      type="button"
                      onClick={() => setDistanceTier(tier.key)}
                      className={`cursor-pointer rounded-xl px-2 py-2 text-center transition-all sm:px-3 sm:py-2.5 ${
                        active
                          ? 'bg-white text-[#0f131a] shadow-xs ring-1 ring-[#e0e5eb]'
                          : 'text-[#5a6272] hover:text-[#0f131a]'
                      }`}
                    >
                      <span className="block text-xs font-bold sm:text-sm">{tier.label}</span>
                      <span className="mt-0.5 block text-[11px] font-semibold text-[#0476af]">
                        <bdi dir="ltr">Rs {tier.price}</bdi>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Tactile Commute Days Slider */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="commute-days-slider"
                  className="text-xs font-bold tracking-wide text-[#0f131a] uppercase"
                >
                  {t('calcDaysLabel')}
                </label>
                <span className="rounded-full bg-[#0f131a] px-3 py-1 text-xs font-bold text-white tabular-nums">
                  {t('calcDaysValue', { days: daysPerWeek })}
                </span>
              </div>

              <input
                id="commute-days-slider"
                type="range"
                min={1}
                max={7}
                step={1}
                value={daysPerWeek}
                onChange={(e) => setDaysPerWeek(Number(e.target.value))}
                className="fare-slider w-full cursor-pointer"
                style={{
                  background: `linear-gradient(to right, #0476af 0%, #0476af ${sliderProgress}%, #e0e5eb ${sliderProgress}%, #e0e5eb 100%)`
                }}
              />

              <div className="flex justify-between text-[11px] font-semibold text-[#5a6272]" dir="ltr">
                {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDaysPerWeek(d)}
                    className={`h-8 w-8 cursor-pointer rounded-full transition-colors sm:h-6 sm:w-6 ${
                      daysPerWeek === d
                        ? 'bg-sky-100 text-[#0476af]'
                        : 'hover:bg-slate-100'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            {/* 4. Trips per Day + Transfer Toggle */}
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2.5">
                <span className="block text-xs font-bold tracking-wide text-[#0f131a] uppercase">
                  {t('calcTripsLabel')}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { val: 1, label: t('calcTripsOneWay') },
                    { val: 2, label: t('calcTripsRound') },
                    { val: 3, label: t('calcTripsThree') },
                    { val: 4, label: t('calcTripsFour') }
                  ].map((opt) => {
                    const active = tripsPerDay === opt.val;
                    return (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => setTripsPerDay(opt.val)}
                        className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                          active
                            ? 'border-[#0476af] bg-[#0476af] text-white shadow-xs'
                            : 'border-[#e0e5eb] bg-[#f8fafc] text-[#0f131a] hover:border-[#0476af]/40 hover:bg-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <span className="block text-xs font-bold tracking-wide text-[#0f131a] uppercase">
                  {t('calcTransferLabel')}
                </span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-1">
                  <button
                    type="button"
                    onClick={() => setHasTransfer(false)}
                    className={`flex min-h-[40px] cursor-pointer items-center justify-between gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition-all sm:min-h-0 sm:px-3.5 ${
                      !hasTransfer
                        ? 'border-[#0476af] bg-sky-50 text-[#0476af]'
                        : 'border-[#e0e5eb] bg-[#f8fafc] text-[#5a6272] hover:bg-white'
                    }`}
                  >
                    <span className="truncate">{t('calcDirectBus')}</span>
                    <span className="shrink-0 font-mono text-[11px]">
                      <bdi dir="ltr">+Rs 0</bdi>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHasTransfer(true)}
                    className={`flex min-h-[40px] cursor-pointer items-center justify-between gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition-all sm:min-h-0 sm:px-3.5 ${
                      hasTransfer
                        ? 'border-[#0476af] bg-sky-50 text-[#0476af]'
                        : 'border-[#e0e5eb] bg-[#f8fafc] text-[#5a6272] hover:bg-white'
                    }`}
                  >
                    <span className="truncate">{t('calcOneTransfer')}</span>
                    <span className="shrink-0 font-mono text-[11px]">
                      <bdi dir="ltr">+Rs 50</bdi>
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: Sticky Dark Precision Output Receipt Card (Linear + Wise Style) */}
          <div className="min-w-0 lg:sticky lg:top-28 lg:col-span-5">
            <div
              className="relative overflow-hidden rounded-[22px] border border-white/10 p-4 text-white shadow-[0_28px_70px_-20px_rgba(11,14,20,0.55)] sm:rounded-[28px] sm:p-8"
              style={{
                background:
                  'radial-gradient(460px 320px at 95% 10%, rgba(4, 118, 175, 0.45), transparent 68%), radial-gradient(360px 260px at 5% 95%, rgba(16, 185, 129, 0.22), transparent 68%), #0b111c'
              }}
            >
              <div className="relative space-y-4 sm:space-y-6">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-eyebrow text-sky-300">{t('receiptEyebrow')}</span>
                  <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-slate-300 sm:px-3 sm:py-1">
                    {t('receiptTripsMonth', { count: monthlyJourneys })}
                  </span>
                </div>

                {/* Giant Rolling Monthly Hero Metric */}
                <div className="space-y-1.5 border-b border-white/10 pb-4 sm:pb-6">
                  <p className="text-xs font-medium text-slate-400">{t('receiptMonthlyLabel')}</p>
                  <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2" dir="ltr">
                    <span className="font-mono text-base font-bold text-sky-300 sm:text-lg">PKR</span>
                    <span className="font-heading text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
                      <AnimatedNumber value={monthlyCost} />
                    </span>
                    <span className="text-xs font-medium text-slate-400 sm:text-sm">
                      {t('receiptPerMonth')}
                    </span>
                  </div>

                  {/* Savings Pill Badge */}
                  {monthlySavings > 0 && (
                    <div className="pt-1.5 sm:pt-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold leading-snug text-emerald-300 sm:text-xs">
                        <TrendingDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {t('receiptSavingsBadge', {
                            amount: formatNumber(monthlySavings),
                            percent: savingsPercent
                          })}
                        </span>
                      </span>
                    </div>
                  )}
                </div>

                {/* Daily / Weekly / Yearly Tri-Metric Row */}
                <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                  <div className="rounded-xl border border-white/10 bg-white/5 p-2.5 text-center sm:rounded-2xl sm:p-3 sm:text-start">
                    <p className="text-[10px] text-slate-400 sm:text-[11px]">{t('receiptDaily')}</p>
                    <p className="mt-0.5 font-mono text-xs font-bold text-white sm:mt-1 sm:text-sm" dir="ltr">
                      Rs <AnimatedNumber value={dailyCost} />
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 p-2.5 text-center sm:rounded-2xl sm:p-3 sm:text-start">
                    <p className="text-[10px] text-slate-400 sm:text-[11px]">{t('receiptWeekly')}</p>
                    <p className="mt-0.5 font-mono text-xs font-bold text-white sm:mt-1 sm:text-sm" dir="ltr">
                      Rs <AnimatedNumber value={weeklyCost} />
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 p-2.5 text-center sm:rounded-2xl sm:p-3 sm:text-start">
                    <p className="text-[10px] text-slate-400 sm:text-[11px]">{t('receiptYearly')}</p>
                    <p className="mt-0.5 font-mono text-xs font-bold text-white sm:mt-1 sm:text-sm" dir="ltr">
                      Rs <AnimatedNumber value={yearlyCost} />
                    </p>
                  </div>
                </div>

                {/* Wise-Style Comparative Cost Bars (Hidden on mobile to keep receipt concise) */}
                <div className="hidden space-y-3 border-t border-white/10 pt-5 sm:block">
                  <p className="text-xs font-semibold text-slate-300">
                    {t('receiptCompareTitle')}
                  </p>

                  {[
                    {
                      label: `${t('receiptYourBus')} (${selectedFleet?.shortName || 'Bus'})`,
                      amount: monthlyCost,
                      barColor: 'bg-gradient-to-r from-emerald-400 to-sky-400',
                      highlight: true
                    },
                    {
                      label: t('receiptBike'),
                      amount: bikeMonthly,
                      barColor: 'bg-sky-400/50',
                      highlight: false
                    },
                    {
                      label: t('receiptRickshaw'),
                      amount: rickshawMonthly,
                      barColor: 'bg-amber-400/60',
                      highlight: false
                    },
                    {
                      label: t('receiptRideHail'),
                      amount: rideHailMonthly,
                      barColor: 'bg-rose-400/70',
                      highlight: false
                    }
                  ].map((row) => {
                    const maxVal = Math.max(rideHailMonthly, monthlyCost, 1);
                    const pct = Math.max(8, Math.round((row.amount / maxVal) * 100));
                    return (
                      <div key={row.label} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span
                            className={
                              row.highlight ? 'font-bold text-emerald-300' : 'text-slate-300'
                            }
                          >
                            {row.label}
                          </span>
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              row.highlight ? 'text-white' : 'text-slate-400'
                            }`}
                            dir="ltr"
                          >
                            PKR {formatNumber(row.amount)}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${row.barColor}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* CTA to Selected Fleet Routes */}
                {selectedFleet && (
                  <Link
                    href={`/routes?category=${encodeURIComponent(selectedFleet.key)}`}
                    className="inline-flex min-h-[48px] w-full items-center justify-between rounded-full bg-white px-5 py-2.5 text-sm font-bold text-[#0f131a] transition-all hover:bg-sky-50"
                  >
                    <span className="truncate">
                      {t('receiptExploreFleet', {
                        fleet: selectedFleet.displayName || selectedFleet.name
                      })}
                    </span>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0476af] text-white">
                      <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                    </span>
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: LIVE POINT-TO-POINT ROUTE FARE LOOKUP
          (Citymapper / Omio Boarding-Pass Ticket Metaphor)
         ===================================================================== */}
      <section
        id="route-fare-lookup"
        className="scroll-mt-24 overflow-hidden rounded-[22px] border border-[#e0e5eb] bg-[#f8fafc] p-3.5 sm:rounded-[32px] sm:p-10"
        style={{
          backgroundImage:
            'radial-gradient(520px 280px at 100% 0%, rgba(4, 118, 175, 0.08), transparent 70%), radial-gradient(420px 260px at 0% 100%, rgba(217, 119, 6, 0.06), transparent 70%)'
        }}
      >
        <div className="grid gap-5 sm:gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left: Origin/Destination Timeline Form (min-w-0 prevents corridor chips from expanding grid) */}
          <div className="min-w-0 space-y-4 sm:space-y-6 lg:col-span-5">
            <div className="space-y-1 sm:space-y-2.5">
              <p className="font-mono-eyebrow inline-flex items-center gap-2 text-[#0476af]">
                <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('estimatorEyebrow')}</span>
              </p>
              <h2 className="font-heading text-xl font-bold tracking-tight text-[#0f131a] sm:text-3xl">
                {t('estimatorTitle')}
              </h2>
              <p className="hidden text-sm leading-relaxed text-[#5a6272] sm:block">
                {t('estimatorSubtitle')}
              </p>
            </div>

            <form
              onSubmit={handleEstimatorSubmit}
              className="rounded-[20px] border border-[#e0e5eb] bg-white p-4 shadow-xs sm:rounded-[24px] sm:p-5"
            >
              {/* Dual Input with Visual Timeline Nodes + Swap */}
              <div className="relative flex gap-2.5 sm:gap-3">
                {/* Vertical Route Node Indicator */}
                <div className="flex flex-col items-center pt-9" aria-hidden="true">
                  <span className="h-3 w-3 rounded-full border-2 border-[#0476af] bg-sky-100" />
                  <span className="my-1.5 w-0.5 flex-1 border-s-2 border-dashed border-slate-300" />
                  <span className="h-3 w-3 rounded-sm bg-[#0f131a]" />
                </div>

                <div className="min-w-0 flex-1 space-y-3.5">
                  <StopCombobox
                    id="fare-from-stop"
                    label={tPlanner('fromLabel')}
                    placeholder={tPlanner('fromPlaceholder')}
                    value={fromQuery}
                    onChange={(val) => {
                      setFromQuery(val);
                      setFromSlug('');
                    }}
                    onSelect={(stop: AutocompleteStop) => {
                      setFromQuery(stop.displayName || stop.name);
                      setFromSlug(stop.slug);
                    }}
                  />

                  <StopCombobox
                    id="fare-to-stop"
                    label={tPlanner('toLabel')}
                    placeholder={tPlanner('toPlaceholder')}
                    value={toQuery}
                    onChange={(val) => {
                      setToQuery(val);
                      setToSlug('');
                    }}
                    onSelect={(stop: AutocompleteStop) => {
                      setToQuery(stop.displayName || stop.name);
                      setToSlug(stop.slug);
                    }}
                  />
                </div>

                {/* Swap Button */}
                <div className="flex items-center pt-5">
                  <button
                    type="button"
                    onClick={handleSwapStops}
                    aria-label={tPlanner('swapLabel')}
                    className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#e0e5eb] bg-[#f8fafc] text-[#0f131a] transition-all hover:border-[#0476af] hover:bg-sky-50 hover:text-[#0476af]"
                  >
                    <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Pink Bus Toggle + Submit Row */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#e0e5eb]/80 pt-4">
                <button
                  type="button"
                  role="switch"
                  aria-checked={estimatorPinkOnly}
                  onClick={() => setEstimatorPinkOnly((prev) => !prev)}
                  className={`inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-full border px-3.5 text-xs font-semibold transition-all ${
                    estimatorPinkOnly
                      ? 'border-pink-400 bg-pink-50 text-pink-700'
                      : 'border-[#e0e5eb] bg-[#f8fafc] text-[#5a6272] hover:border-pink-300'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tPlanner('womenOnly')}</span>
                </button>

                <button
                  type="submit"
                  disabled={estimatorLoading || !fromQuery.trim() || !toQuery.trim()}
                  className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#0476af] px-5 text-sm font-semibold text-white shadow-md shadow-[#0476af]/20 transition-all hover:bg-[#03608f] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                >
                  {estimatorLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>{t('estimatorLoading')}</span>
                    </>
                  ) : (
                    <>
                      <span>{t('estimatorSubmit')}</span>
                      <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Quick Corridor Chips */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[#5a6272]">
                {t('estimatorPopularLabel')}
              </span>
              <div className="-mx-1 flex flex-nowrap gap-2 overflow-x-auto px-1 pb-0.5 no-scrollbar sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
                {POPULAR_CORRIDORS.map((corridor) => (
                  <button
                    key={`${corridor.fromSlug}-${corridor.toSlug}`}
                    type="button"
                    onClick={() => handlePresetCorridor(corridor)}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#e0e5eb] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0f131a] transition-all hover:border-[#0476af] hover:bg-sky-50 hover:text-[#0476af]"
                  >
                    <span>{corridor.from}</span>
                    <ArrowRight className="h-3 w-3 text-[#0476af] rtl:rotate-180" aria-hidden="true" />
                    <span>{corridor.to}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Live Digital Boarding-Pass Fare Tickets */}
          <div className="min-w-0 space-y-4 lg:col-span-7">
            {estimatorError && (
              <div
                role="alert"
                className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
              >
                {estimatorError}
              </div>
            )}

            {estimatorLoading && (
              <div className="grid gap-4 sm:grid-cols-2">
                {[0, 1].map((i) => (
                  <div
                    key={i}
                    className="h-48 animate-pulse rounded-[24px] border border-[#e0e5eb] bg-white p-5"
                  >
                    <div className="h-5 w-24 rounded-full bg-slate-200" />
                    <div className="mt-4 h-6 w-3/4 rounded-lg bg-slate-100" />
                    <div className="mt-8 h-10 w-32 rounded-xl bg-slate-200" />
                  </div>
                ))}
              </div>
            )}

            {!estimatorLoading && !hasSearched && (
              <div className="hidden min-h-[300px] flex-col items-center justify-center rounded-[26px] border border-dashed border-[#cbd5e1] bg-white/75 p-8 text-center sm:flex">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-[#0476af]">
                  <Ticket className="h-7 w-7" aria-hidden="true" />
                </div>
                <p className="mt-4 max-w-md text-sm leading-relaxed text-[#5a6272]">
                  {t('estimatorEmptyPrompt')}
                </p>
              </div>
            )}

            {!estimatorLoading &&
              hasSearched &&
              !estimatorError &&
              directTickets.length === 0 &&
              transferTickets.length === 0 && (
                <div className="flex min-h-[260px] flex-col items-center justify-center space-y-4 rounded-[26px] border border-[#e0e5eb] bg-white p-8 text-center">
                  <p className="max-w-md text-sm text-[#5a6272]">{t('estimatorNoRoutes')}</p>
                  <Link
                    href={`/plan?from=${encodeURIComponent(fromSlug || fromQuery)}&to=${encodeURIComponent(toSlug || toQuery)}`}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#0f131a] px-5 text-xs font-semibold text-white hover:bg-[#0476af]"
                  >
                    <span>{t('estimatorOpenPlanner')}</span>
                    <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                  </Link>
                </div>
              )}

            {/* Direct Boarding-Pass Tickets */}
            {!estimatorLoading && directTickets.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-2">
                {directTickets.map((item) => (
                  <div
                    key={`${item.route._id}-${item.direction}`}
                    className="group relative flex flex-col justify-between overflow-hidden rounded-[24px] border border-[#e0e5eb] bg-white shadow-xs transition-all hover:-translate-y-1 hover:border-[#0476af]/45 hover:shadow-lg"
                  >
                    {/* Top Ticket Header */}
                    <div className="space-y-3 p-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          {t('estimatorDirectTag')}
                        </span>
                        <span className="font-mono text-xs font-bold text-[#0f131a]">
                          {item.route.code}
                        </span>
                      </div>

                      <Badge
                        categoryKey={item.route.category}
                        label={item.route.categoryName}
                      />

                      <div className="space-y-1 text-xs text-[#5a6272]">
                        <p className="truncate font-semibold text-[#0f131a]">
                          {item.boardAt} → {item.alightAt}
                        </p>
                        <p>{t('estimatorStops', { count: item.stopsBetween })}</p>
                      </div>
                    </div>

                    {/* Dashed Boarding-Pass Tear Line */}
                    <div className="ticket-tear-line border-t border-dashed border-[#cbd5e1]" />

                    {/* Bottom Stub with Fare + Action */}
                    <div className="flex items-end justify-between gap-3 bg-slate-50/70 p-5">
                      <div>
                        <span className="font-mono-eyebrow block text-[10px] text-[#5a6272]">
                          {t('estimatorTicketLabel')}
                        </span>
                        <span className="font-heading text-2xl font-extrabold text-[#0f131a]">
                          <bdi dir="ltr">
                            {formatFareRange(item.fare.min, item.fare.max)}
                          </bdi>
                        </span>
                      </div>
                      <Link
                        href={`/routes/${encodeURIComponent(item.route.slug)}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#e0e5eb] bg-white px-3.5 text-xs font-bold text-[#0f131a] transition-colors group-hover:border-[#0476af] group-hover:bg-[#0476af] group-hover:text-white"
                      >
                        <span>{t('estimatorViewRoute')}</span>
                        <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Multi-Bus Transfer Boarding-Pass Tickets */}
            {!estimatorLoading && transferTickets.length > 0 && (
              <div className="space-y-4">
                {transferTickets.map((journey, idx) => {
                  const busLegs = journey.legs.filter((l) => l.type === 'bus');
                  return (
                    <div
                      key={idx}
                      className="overflow-hidden rounded-[24px] border border-[#e0e5eb] bg-white shadow-xs transition-all hover:border-[#0476af]/45 hover:shadow-md"
                    >
                      <div className="space-y-3 p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                            <Route className="h-3 w-3" aria-hidden="true" />
                            {t('estimatorTransferTag')}
                          </span>
                          <div className="flex items-center gap-2 text-xs font-semibold text-[#5a6272]">
                            <span>{t('estimatorBuses', { count: journey.buses })}</span>
                            <span>·</span>
                            <span>{t('estimatorStops', { count: journey.totalStops })}</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {busLegs.map((leg, legIdx) =>
                            leg.type === 'bus' ? (
                              <React.Fragment key={`${leg.route.slug}-${legIdx}`}>
                                <span className="rounded-lg border border-[#e0e5eb] bg-[#f8fafc] px-2.5 py-1 font-mono text-xs font-bold text-[#0f131a]">
                                  {leg.route.code}
                                </span>
                                {legIdx < busLegs.length - 1 && (
                                  <ArrowRight
                                    className="h-3.5 w-3.5 text-[#5a6272] rtl:rotate-180"
                                    aria-hidden="true"
                                  />
                                )}
                              </React.Fragment>
                            ) : null
                          )}
                        </div>
                      </div>

                      <div className="ticket-tear-line border-t border-dashed border-[#cbd5e1]" />

                      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 p-5">
                        <div>
                          <span className="font-mono-eyebrow block text-[10px] text-[#5a6272]">
                            {t('estimatorTicketLabel')}
                          </span>
                          <span className="font-heading text-2xl font-extrabold text-[#0f131a]">
                            <bdi dir="ltr">
                              {formatFareRange(journey.fare.min, journey.fare.max)}
                            </bdi>
                          </span>
                        </div>
                        <Link
                          href={`/plan?from=${encodeURIComponent(fromSlug || fromQuery)}&to=${encodeURIComponent(toSlug || toQuery)}`}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#0f131a] px-4 text-xs font-bold text-white transition-colors hover:bg-[#0476af]"
                        >
                          <span>{t('estimatorOpenPlanner')}</span>
                          <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: INTERACTIVE FLEET FARE MATRIX EXPLORER
          (Boarding-Pass Cards View + Visual Spectrum Table View)
         ===================================================================== */}
      <section id="fleet-fare-matrix" className="scroll-mt-24 space-y-4 sm:space-y-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl space-y-1.5 sm:space-y-2">
            <p className="font-mono-eyebrow text-[#0476af]">{t('explorerEyebrow')}</p>
            <h2 className="font-heading text-xl font-bold tracking-tight text-[#0f131a] sm:text-4xl">
              {t('explorerTitle')}
            </h2>
            <p className="hidden text-sm leading-relaxed text-[#5a6272] sm:block sm:text-base">
              {t('explorerSubtitle')}
            </p>
          </div>
        </div>

        {/* Filter, Sort & View Switcher Toolbar */}
        <div className="flex flex-col justify-between gap-2.5 rounded-[20px] border border-[#e0e5eb] bg-[#f8fafc] p-2.5 sm:gap-4 sm:rounded-[24px] sm:p-3.5 lg:flex-row lg:items-center">
          {/* Category Tier Filter Pills (Single-row scroll on mobile) */}
          <div className="flex flex-nowrap items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar sm:flex-wrap sm:overflow-visible sm:pb-0">
            {(
              [
                { key: 'all', label: t('filterAll') },
                { key: 'ac', label: t('filterAc') },
                { key: 'women', label: t('filterWomen') },
                { key: 'budget', label: t('filterBudget') }
              ] as const
            ).map((f) => {
              const active = fleetFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFleetFilter(f.key)}
                  className={`inline-flex min-h-[38px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-3.5 text-xs font-bold transition-all sm:px-4 ${
                    active
                      ? 'bg-[#0f131a] text-white shadow-xs'
                      : 'border border-[#e0e5eb] bg-white text-[#5a6272] hover:border-[#0476af]/40 hover:text-[#0f131a]'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          {/* Sort + View Toggle (Table switcher hidden on mobile where Cards view fits cleanly) */}
          <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-start sm:gap-2.5">
            <div className="grid w-full grid-cols-3 items-center rounded-full border border-[#e0e5eb] bg-white p-1 sm:inline-flex sm:w-auto">
              {(
                [
                  { key: 'order', label: t('sortOrder') },
                  { key: 'lowest', label: t('sortLowest') },
                  { key: 'routes', label: t('sortRoutes') }
                ] as const
              ).map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setFleetSort(s.key)}
                  className={`cursor-pointer truncate rounded-full px-2.5 py-1.5 text-center text-xs font-semibold transition-all sm:px-3 ${
                    fleetSort === s.key
                      ? 'bg-sky-50 text-[#0476af]'
                      : 'text-[#5a6272] hover:text-[#0f131a]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="hidden items-center rounded-full border border-[#e0e5eb] bg-white p-1 sm:inline-flex">
              <button
                type="button"
                onClick={() => setExplorerView('cards')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                  explorerView === 'cards'
                    ? 'bg-[#0476af] text-white'
                    : 'text-[#5a6272] hover:text-[#0f131a]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('viewCards')}</span>
              </button>
              <button
                type="button"
                onClick={() => setExplorerView('table')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                  explorerView === 'table'
                    ? 'bg-[#0476af] text-white'
                    : 'text-[#5a6272] hover:text-[#0f131a]'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('viewTable')}</span>
              </button>
            </div>
          </div>
        </div>

        {/* CARDS VIEW: Compact Mobile Rows + Boarding-Pass Fleet Bento Grid on Desktop */}
        {explorerView === 'cards' ? (
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            {filteredCategories.map((cat) => {
              const meta = GROUP_VISUAL[cat.group] || GROUP_VISUAL.other;
              const { leftPct, widthPct } = getSpectrumPosition(
                cat.fareRange.min,
                cat.fareRange.max
              );
              const isSelectedInCalc = selectedFleet?.key === cat.key;

              return (
                <article
                  key={cat._id}
                  style={{ '--card-glow': meta.glowRgb } as React.CSSProperties}
                  className="card-clean card-glow group flex min-w-0 flex-col justify-between overflow-hidden"
                >
                  {/* Visual Bus Photo Header (Desktop & Tablet only to keep mobile list compact) */}
                  <div className="relative hidden h-40 w-full overflow-hidden bg-slate-100 sm:block">
                    <Image
                      src={meta.imageSrc}
                      alt={cat.displayName || cat.name}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      className="object-cover object-center transition-transform duration-500 group-hover:scale-105"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b111c]/85 via-[#0b111c]/20 to-transparent"
                    />
                    <div className="absolute inset-x-4 top-3.5 flex items-center justify-between gap-2">
                      <Badge
                        categoryKey={cat.key}
                        label={cat.shortName || cat.name}
                        className="shadow-sm backdrop-blur-md"
                      />
                      <span className="rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-md">
                        {t('routesBadge', { count: cat.routeCount })}
                      </span>
                    </div>

                    <div className="absolute inset-x-4 bottom-3.5 flex items-end justify-between gap-2 text-white">
                      <h3 className="font-heading text-lg font-bold leading-snug">
                        {cat.displayName || cat.name}
                      </h3>
                    </div>
                  </div>

                  {/* Card Body: Price + Visual Fare Range Bar + Trait Chips */}
                  <div className="flex flex-1 flex-col justify-between space-y-3.5 p-4 sm:space-y-5 sm:p-5">
                    <div className="space-y-3 sm:space-y-4">
                      {/* Mobile-only Compact Fleet Header */}
                      <div className="flex items-center justify-between gap-2 sm:hidden">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: meta.accentHex }}
                            aria-hidden="true"
                          />
                          <h3 className="truncate font-heading text-base font-bold text-[#0f131a]">
                            {cat.displayName || cat.name}
                          </h3>
                        </div>
                        <span className="shrink-0 rounded-full bg-[#f1f5f9] px-2.5 py-0.5 text-[11px] font-bold text-[#5a6272]">
                          {t('routesBadge', { count: cat.routeCount })}
                        </span>
                      </div>

                      {/* Bold PKR Display */}
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-heading text-2xl font-extrabold tracking-tight text-[#0f131a] sm:text-3xl">
                          <bdi dir="ltr">
                            {formatFareRange(cat.fareRange.min, cat.fareRange.max)}
                          </bdi>
                        </span>
                        <span className="text-xs font-medium text-[#5a6272]">
                          {t('passPerRide')}
                        </span>
                      </div>

                      {/* Citywide Visual Spectrum Bar */}
                      <div className="space-y-1.5">
                        <div className="hidden items-center justify-between text-[11px] font-medium text-[#5a6272] sm:flex">
                          <span>{t('spectrumLabel')}</span>
                          <span className="font-mono" dir="ltr">
                            Rs {globalMinFare} – {globalMaxFare}
                          </span>
                        </div>
                        <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-100 sm:h-2.5">
                          <div
                            className={`absolute top-0 bottom-0 rounded-full bg-gradient-to-r ${meta.barClass}`}
                            style={{
                              left: `${leftPct}%`,
                              width: `${widthPct}%`
                            }}
                          />
                        </div>
                      </div>

                      {/* Service Traits (Desktop & Tablet only to keep mobile lean) */}
                      <div className="hidden flex-wrap gap-1.5 sm:flex">
                        {meta.traits.map((tr) => {
                          const { label, Icon } = getTraitLabel(tr);
                          return (
                            <span
                              key={tr}
                              className="inline-flex items-center gap-1 rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-2.5 py-1 text-[11px] font-semibold text-[#5a6272]"
                            >
                              <Icon className="h-3 w-3 text-[#0476af]" aria-hidden="true" />
                              <span>{label}</span>
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    {/* Bottom Action Row */}
                    <div className="grid grid-cols-2 gap-2 border-t border-[#e0e5eb]/80 pt-3.5 sm:flex sm:items-center sm:pt-4">
                      <button
                        type="button"
                        onClick={() => jumpToCalculatorWithFleet(cat.key)}
                        className={`inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-full border px-2.5 text-xs font-bold transition-all sm:min-h-[38px] sm:flex-1 sm:px-3 ${
                          isSelectedInCalc
                            ? 'border-[#0476af] bg-sky-50 text-[#0476af]'
                            : 'border-[#e0e5eb] bg-white text-[#0f131a] hover:border-[#0476af] hover:text-[#0476af]'
                        }`}
                      >
                        <Calculator className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{t('useInCalc')}</span>
                      </button>
                      <Link
                        href={`/routes?category=${encodeURIComponent(cat.key)}`}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-full bg-[#0f131a] px-3 text-xs font-bold text-white transition-colors hover:bg-[#0476af] sm:min-h-[38px] sm:px-4"
                      >
                        <span className="truncate">{t('browseRoutes')}</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 rtl:rotate-180" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          /* SPECTRUM TABLE VIEW: Upgraded Editorial Comparison Matrix */
          <div className="overflow-hidden rounded-[26px] border border-[#e0e5eb] bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-start text-sm">
                <thead className="border-b border-[#e0e5eb] bg-[#f8fafc] text-xs font-bold tracking-wide text-[#5a6272] uppercase">
                  <tr>
                    <th className="px-5 py-4 text-start">{t('tableColFleet')}</th>
                    <th className="px-5 py-4 text-start">{t('tableColTraits')}</th>
                    <th className="px-5 py-4 text-start">{t('tableColSpectrum')}</th>
                    <th className="px-5 py-4 text-start">{t('tableColRoutes')}</th>
                    <th className="px-5 py-4 text-end">{t('tableColAction')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e0e5eb]">
                  {filteredCategories.map((cat) => {
                    const meta = GROUP_VISUAL[cat.group] || GROUP_VISUAL.other;
                    const { leftPct, widthPct } = getSpectrumPosition(
                      cat.fareRange.min,
                      cat.fareRange.max
                    );
                    return (
                      <tr
                        key={cat._id}
                        className="transition-colors hover:bg-sky-50/35"
                      >
                        <td className="px-5 py-4">
                          <Badge
                            categoryKey={cat.key}
                            label={cat.displayName || cat.name}
                          />
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex flex-wrap gap-1.5">
                            {meta.traits.slice(0, 2).map((tr) => {
                              const { label } = getTraitLabel(tr);
                              return (
                                <span
                                  key={tr}
                                  className="rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-2.5 py-0.5 text-[11px] font-semibold text-[#5a6272]"
                                >
                                  {label}
                                </span>
                              );
                            })}
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="w-44 space-y-1.5">
                            <span className="block font-mono text-sm font-bold text-[#0f131a]">
                              <bdi dir="ltr">
                                {formatFareRange(cat.fareRange.min, cat.fareRange.max)}
                              </bdi>
                            </span>
                            <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`absolute top-0 bottom-0 rounded-full bg-gradient-to-r ${meta.barClass}`}
                                style={{
                                  left: `${leftPct}%`,
                                  width: `${widthPct}%`
                                }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 font-semibold text-[#0f131a] tabular-nums">
                          {cat.routeCount}
                        </td>
                        <td className="px-5 py-4 text-end">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => jumpToCalculatorWithFleet(cat.key)}
                              aria-label={`${t('useInCalc')} ${cat.displayName || cat.name}`}
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#e0e5eb] bg-white text-[#5a6272] transition-colors hover:border-[#0476af] hover:text-[#0476af]"
                            >
                              <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <Link
                              href={`/routes?category=${encodeURIComponent(cat.key)}`}
                              className="inline-flex h-8 items-center gap-1 rounded-full bg-[#0f131a] px-3 text-xs font-bold text-white transition-colors hover:bg-[#0476af]"
                            >
                              <span>{t('browseRoutes')}</span>
                              <ArrowRight
                                className="h-3 w-3 rtl:rotate-180"
                                aria-hidden="true"
                              />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* =====================================================================
          SECTION 5: KARACHI TICKETING & SMART COMMUTER BENTO GRID (Desktop & Tablet)
         ===================================================================== */}
      <section className="hidden space-y-6 sm:block">
        <div className="max-w-2xl space-y-1.5 sm:space-y-2">
          <p className="font-mono-eyebrow text-[#0476af]">{t('guideEyebrow')}</p>
          <h2 className="font-heading text-2xl font-bold tracking-tight text-[#0f131a] sm:text-4xl">
            {t('guideTitle')}
          </h2>
        </div>

        <div className="grid gap-3.5 sm:gap-5 md:grid-cols-12">
          {/* Card 1: Flat vs Distance-Based */}
          <div
            className="card-clean space-y-3 p-4 sm:space-y-4 sm:p-8 md:col-span-6"
            style={{
              backgroundImage:
                'radial-gradient(280px 180px at 100% 0%, rgba(4, 118, 175, 0.11), transparent 70%)'
            }}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-[#0476af] sm:h-12 sm:w-12 sm:rounded-2xl">
              <Route className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
            </div>
            <h3 className="font-heading text-lg font-bold text-[#0f131a] sm:text-xl">
              {t('guideSlabTitle')}
            </h3>
            <p className="text-sm leading-relaxed text-[#5a6272]">{t('guideSlabBody')}</p>
          </div>

          {/* Card 2: Breeze Card & Cash */}
          <div
            className="card-clean space-y-3 p-4 sm:space-y-4 sm:p-8 md:col-span-6"
            style={{
              backgroundImage:
                'radial-gradient(280px 180px at 100% 0%, rgba(16, 185, 129, 0.11), transparent 70%)'
            }}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 sm:h-12 sm:w-12 sm:rounded-2xl">
              <CreditCard className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
            </div>
            <h3 className="font-heading text-lg font-bold text-[#0f131a] sm:text-xl">
              {t('guidePayTitle')}
            </h3>
            <p className="text-sm leading-relaxed text-[#5a6272]">{t('guidePayBody')}</p>
          </div>

          {/* Card 3: Pink Bus Women-Only Spotlight */}
          <div
            className="card-clean flex flex-col justify-between space-y-4 p-4 sm:space-y-5 sm:p-8 md:col-span-7"
            style={{
              backgroundImage:
                'radial-gradient(380px 220px at 100% 0%, rgba(236, 72, 153, 0.16), transparent 72%)'
            }}
          >
            <div className="space-y-2.5 sm:space-y-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink-50 text-pink-600 sm:h-12 sm:w-12 sm:rounded-2xl">
                <ShieldCheck className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
              </div>
              <h3 className="font-heading text-lg font-bold text-[#0f131a] sm:text-xl">
                {t('guidePinkTitle')}
              </h3>
              <p className="text-sm leading-relaxed text-[#5a6272]">{t('guidePinkBody')}</p>
            </div>
            <div>
              <Link
                href="/routes?womenOnly=true"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-pink-600 px-5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-pink-700"
              >
                <span>{t('guidePinkCta')}</span>
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Card 4: Report a Fare Update CTA */}
          <div
            className="relative flex flex-col justify-between space-y-4 overflow-hidden rounded-[22px] border border-white/10 p-4 text-white sm:space-y-5 sm:rounded-[24px] sm:p-8 md:col-span-5"
            style={{
              background:
                'radial-gradient(300px 220px at 95% 10%, rgba(217, 119, 6, 0.32), transparent 68%), #0f131a'
            }}
          >
            <div className="space-y-2.5 sm:space-y-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/10 text-amber-300 sm:h-12 sm:w-12 sm:rounded-2xl">
                <Sparkles className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
              </div>
              <h3 className="font-heading text-lg font-bold text-white sm:text-xl">
                {t('guideUpdateTitle')}
              </h3>
              <p className="text-sm leading-relaxed text-slate-300">{t('guideUpdateBody')}</p>
            </div>
            <div>
              <Link
                href="/contact"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-white px-5 text-xs font-bold text-[#0f131a] transition-colors hover:bg-sky-50"
              >
                <span>{t('guideUpdateCta')}</span>
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 6: EXPANDABLE FARES FAQ ACCORDION
         ===================================================================== */}
      <section className="space-y-3.5 sm:space-y-6">
        <div className="max-w-2xl space-y-1 sm:space-y-2">
          <p className="font-mono-eyebrow text-[#0476af]">{t('faqEyebrow')}</p>
          <h2 className="font-heading text-xl font-bold tracking-tight text-[#0f131a] sm:text-4xl">
            {t('faqTitle')}
          </h2>
        </div>

        <div className="space-y-2.5 sm:space-y-3" data-locale={locale}>
          {faqItems.map((item, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div
                key={item.q}
                className={`overflow-hidden rounded-[18px] border transition-colors sm:rounded-[22px] ${
                  isOpen
                    ? 'border-[#0476af]/40 bg-sky-50/35 shadow-xs'
                    : 'border-[#e0e5eb] bg-white hover:border-[#0476af]/30'
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-4 text-start sm:gap-4 sm:px-6 sm:py-5"
                >
                  <span className="font-heading text-sm font-bold text-[#0f131a] sm:text-lg">
                    {item.q}
                  </span>
                  <span
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all ${
                      isOpen
                        ? 'rotate-180 border-[#0476af] bg-[#0476af] text-white'
                        : 'border-[#e0e5eb] bg-white text-[#5a6272]'
                    }`}
                  >
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  </span>
                </button>

                {isOpen && (
                  <div className="border-t border-[#e0e5eb]/70 px-4 pb-4 pt-3 text-sm leading-relaxed text-[#5a6272] sm:px-6 sm:pb-5 sm:pt-3.5">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
