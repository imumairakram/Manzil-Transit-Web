import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Bus,
  Compass,
  Footprints,
  GitBranch,
  MapPin,
  Navigation,
  ShieldCheck,
  Ticket
} from 'lucide-react';
import { Link } from '@/i18n/routing';
import { getPlanWithTransfers, getRouteBySlug } from '@/lib/api';
import { Badge } from '@/components/ui/Badge';
import { SaveButton } from '@/components/saved/SaveButton';
import { sliceJourneySegment, toStopSlug } from '@/utils/routeSlice';
import { siteConfig } from '@/lib/site';
import type { JourneyBusLeg, JourneyWalkLeg, RouteItem, RouteStop } from '@/types/transit';

export const dynamic = 'force-dynamic';

const FLEET_VISUAL: Record<
  string,
  { codeBg: string; lineHex: string; wash: string; softBg: string; softText: string }
> = {
  red_bus: {
    codeBg: 'bg-red-600 text-white',
    lineHex: '#dc2626',
    wash: 'radial-gradient(280px 180px at 100% 0%, rgba(220, 38, 38, 0.10), transparent 72%)',
    softBg: 'bg-red-50',
    softText: 'text-red-700'
  },
  ev_bus: {
    codeBg: 'bg-emerald-600 text-white',
    lineHex: '#059669',
    wash: 'radial-gradient(280px 180px at 100% 0%, rgba(5, 150, 105, 0.10), transparent 72%)',
    softBg: 'bg-emerald-50',
    softText: 'text-emerald-700'
  },
  pink_bus: {
    codeBg: 'bg-pink-600 text-white',
    lineHex: '#db2777',
    wash: 'radial-gradient(280px 180px at 100% 0%, rgba(219, 39, 119, 0.11), transparent 72%)',
    softBg: 'bg-pink-50',
    softText: 'text-pink-700'
  },
  brt: {
    codeBg: 'bg-[#0476af] text-white',
    lineHex: '#0476af',
    wash: 'radial-gradient(280px 180px at 100% 0%, rgba(4, 118, 175, 0.12), transparent 72%)',
    softBg: 'bg-sky-50',
    softText: 'text-[#0476af]'
  },
  double_decker: {
    codeBg: 'bg-violet-600 text-white',
    lineHex: '#7c3aed',
    wash: 'radial-gradient(280px 180px at 100% 0%, rgba(124, 58, 237, 0.10), transparent 72%)',
    softBg: 'bg-violet-50',
    softText: 'text-violet-700'
  },
  mini_bus: {
    codeBg: 'bg-amber-600 text-white',
    lineHex: '#d97706',
    wash: 'radial-gradient(280px 180px at 100% 0%, rgba(217, 119, 6, 0.10), transparent 72%)',
    softBg: 'bg-amber-50',
    softText: 'text-amber-800'
  },
  coach: {
    codeBg: 'bg-indigo-600 text-white',
    lineHex: '#4f46e5',
    wash: 'radial-gradient(280px 180px at 100% 0%, rgba(79, 70, 229, 0.10), transparent 72%)',
    softBg: 'bg-indigo-50',
    softText: 'text-indigo-700'
  },
  named_route: {
    codeBg: 'bg-slate-800 text-white',
    lineHex: '#334155',
    wash: 'radial-gradient(280px 180px at 100% 0%, rgba(4, 118, 175, 0.09), transparent 72%)',
    softBg: 'bg-slate-100',
    softText: 'text-slate-700'
  },
  other: {
    codeBg: 'bg-slate-700 text-white',
    lineHex: '#475569',
    wash: 'radial-gradient(280px 180px at 100% 0%, rgba(4, 118, 175, 0.09), transparent 72%)',
    softBg: 'bg-slate-100',
    softText: 'text-slate-700'
  }
};

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'planner' });
  return {
    title: `${t('journeyDetailTitle')} — Manzil منزل`
  };
}

export default async function JourneyDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    from?: string;
    to?: string;
    option?: string;
    womenOnly?: string;
    sort?: string;
  }>;
}) {
  const [{ locale }, { from = '', to = '', option = '0', womenOnly, sort }] = await Promise.all([
    params,
    searchParams
  ]);
  setRequestLocale(locale);

  const [t, tRoutes, tFooter] = await Promise.all([
    getTranslations('planner'),
    getTranslations('routes'),
    getTranslations('footer')
  ]);

  const backQs = new URLSearchParams();
  if (from) backQs.set('from', from);
  if (to) backQs.set('to', to);
  if (womenOnly === 'true') backQs.set('womenOnly', 'true');
  if (sort === 'fare') backQs.set('sort', 'fare');
  const backHref = backQs.toString() ? `/plan?${backQs.toString()}` : '/plan';

  const planData =
    from && to
      ? await getPlanWithTransfers({
          from,
          to,
          womenOnly: womenOnly === 'true',
          sort: sort === 'fare' ? 'fare' : 'stops'
        })
      : null;

  const optionIndex = Math.max(0, Number.parseInt(option, 10) || 0);
  const journeys = planData?.journeys ?? [];
  const activeIndex = journeys[optionIndex] ? optionIndex : 0;
  const journey = journeys[activeIndex] ?? null;

  if (!planData || !journey) {
    return (
      <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        <Link
          href={backHref}
          className="inline-flex items-center gap-2 rounded-full border border-[#e0e5eb] bg-white px-4 py-2 text-sm font-semibold text-[#0f131a] shadow-2xs transition-colors hover:border-[#0476af]/50 hover:text-[#0476af]"
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          <span>{t('backToSearchResults')}</span>
        </Link>

        <div className="rounded-[28px] border border-[#e0e5eb] bg-white p-8 text-center shadow-sm sm:p-12">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-[#0476af]">
            <Compass className="h-7 w-7" aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-heading text-xl font-bold text-[#0f131a] sm:text-2xl">
            {t('journeyDetailTitle')}
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#5a6272]">{t('noConnectionFound')}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href={backHref}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0476af] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#03608f]"
            >
              <span>{t('backToSearchResults')}</span>
            </Link>
            <Link
              href="/routes"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#e0e5eb] bg-white px-6 py-2.5 text-sm font-semibold text-[#0f131a] transition-colors hover:border-[#0476af]/50 hover:text-[#0476af]"
            >
              <span>{t('browseRoutes')}</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Fetch full route documents for each bus leg in parallel
  const busLegs = journey.legs.filter((l): l is JourneyBusLeg => l.type === 'bus');
  const uniqueSlugs = Array.from(new Set(busLegs.map((l) => l.route.slug)));
  const routeDetailsList = await Promise.all(uniqueSlugs.map((s) => getRouteBySlug(s)));
  const routeMap = new Map<string, RouteItem>();
  uniqueSlugs.forEach((s, idx) => {
    const doc = routeDetailsList[idx];
    if (doc) routeMap.set(s, doc);
  });

  // Slice stops for each bus leg
  const legSlices = new Map<number, RouteStop[]>();
  journey.legs.forEach((leg, legIdx) => {
    if (leg.type !== 'bus') return;
    const fullRoute = routeMap.get(leg.route.slug);
    if (fullRoute && fullRoute.stops.length > 0) {
      const sliced = sliceJourneySegment(
        fullRoute.stops,
        leg.boardAt.slug,
        leg.alightAt.slug,
        fullRoute.isBidirectional
      );
      legSlices.set(legIdx, sliced);
    } else {
      legSlices.set(legIdx, [
        { stopId: leg.boardAt.slug, name: leg.boardAt.name, order: 1 },
        { stopId: leg.alightAt.slug, name: leg.alightAt.name, order: 2 }
      ]);
    }
  });

  const fareText =
    journey.fare.min === journey.fare.max
      ? `${journey.fare.min}`
      : `${journey.fare.min}–${journey.fare.max}`;
  const routeCodes = busLegs.map((l) => l.route.code).join(' → ');
  const routeSlugsKey = busLegs.map((l) => l.route.slug).join('+');

  const reverseQs = new URLSearchParams({
    from: planData.to.slug,
    to: planData.from.slug
  });
  if (womenOnly === 'true') reverseQs.set('womenOnly', 'true');
  if (sort === 'fare') reverseQs.set('sort', 'fare');
  const reverseHref = `/plan?${reverseQs.toString()}`;

  function buildOptionHref(optIdx: number) {
    const qs = new URLSearchParams({
      from: planData!.from.slug,
      to: planData!.to.slug,
      option: String(optIdx)
    });
    if (womenOnly === 'true') qs.set('womenOnly', 'true');
    if (sort === 'fare') qs.set('sort', 'fare');
    return `/plan/journey?${qs.toString()}`;
  }

  let busCounter = 0;
  let transferIdx = 0;

  function renderWalkStep(walkLeg: JourneyWalkLeg, key: string) {
    return (
      <div
        key={key}
        className="flex items-start gap-3.5 rounded-[22px] border border-dashed border-amber-300 bg-amber-50/70 p-4 sm:p-5"
      >
        <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-amber-200 bg-amber-100 text-amber-800">
          <Footprints className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="space-y-1 text-sm">
          <p className="font-bold text-[#0f131a]">
            {walkLeg.walkDistance && walkLeg.walkMinutes
              ? t.rich('walkDetailedLeg', {
                  distance: walkLeg.walkDistance,
                  minutes: walkLeg.walkMinutes,
                  from: walkLeg.from.name,
                  to: walkLeg.to.name,
                  distTag: () => <bdi dir="ltr">{walkLeg.walkDistance}</bdi>,
                  minTag: () => <bdi dir="ltr">{walkLeg.walkMinutes}</bdi>
                })
              : t('walkLeg', { from: walkLeg.from.name, to: walkLeg.to.name })}
          </p>
          <p className="text-xs font-medium text-amber-900/75">{t('walkNearbyNote')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1280px] space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* =====================================================================
          SECTION 1: DARK ATMOSPHERIC JOURNEY HERO BANNER
         ===================================================================== */}
      <section
        className="relative overflow-hidden rounded-[32px] border border-white/10 px-6 py-8 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.45)] sm:px-10 sm:py-10 lg:px-14"
        style={{
          background:
            'radial-gradient(640px 440px at 92% 14%, rgba(4, 118, 175, 0.52), rgba(4, 118, 175, 0.14) 50%, transparent 74%), radial-gradient(460px 320px at 10% 95%, rgba(16, 185, 129, 0.15), transparent 65%), #0a0d12'
        }}
      >
        <div className="relative z-10 space-y-6">
          {/* Top Navigation Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href={backHref}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-semibold text-white/90 backdrop-blur-md transition-colors hover:bg-white/20 sm:text-sm"
            >
              <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              <span>{t('backToSearchResults')}</span>
            </Link>

            <p className="font-mono-eyebrow inline-flex items-center gap-2 text-[#38bdf8]">
              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('journeyEyebrow')}</span>
            </p>
          </div>

          {/* Bus Chain Pills + Origin -> Destination Title */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {busLegs.map((leg, bIdx) => {
                const v = FLEET_VISUAL[leg.route.category] || FLEET_VISUAL.other;
                return (
                  <React.Fragment key={`hero-leg-${leg.route.slug}-${bIdx}`}>
                    {bIdx > 0 && (
                      <ArrowRight
                        className="h-3.5 w-3.5 text-white/50 rtl:rotate-180"
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className={`inline-flex items-center rounded-xl px-3 py-1 text-xs font-extrabold shadow-xs ${v.codeBg}`}
                    >
                      <bdi dir="ltr">{leg.route.code}</bdi>
                    </span>
                  </React.Fragment>
                );
              })}
            </div>

            <h1 className="font-jakarta flex flex-wrap items-center gap-2.5 text-2xl font-bold leading-tight tracking-tight sm:text-3xl lg:text-4xl">
              <span className="text-white">{planData.from.name}</span>
              <ArrowRight
                className="h-6 w-6 shrink-0 text-[#38bdf8] rtl:rotate-180"
                aria-hidden="true"
              />
              <span className="text-[#7dd3fc]">{planData.to.name}</span>
            </h1>

            <p className="text-xs text-white/70 sm:text-sm">
              {t.rich('journeySummaryRich', {
                buses: journey.buses,
                transfers: journey.transfers,
                stops: journey.totalStops,
                fare: fareText,
                busesTag: () => <bdi dir="ltr" className="font-semibold text-white">{journey.buses}</bdi>,
                transfersTag: () => <bdi dir="ltr" className="font-semibold text-white">{journey.transfers}</bdi>,
                stopsTag: () => <bdi dir="ltr" className="font-semibold text-white">{journey.totalStops}</bdi>,
                fareTag: () => <bdi dir="ltr" className="font-semibold text-[#7dd3fc]">{fareText}</bdi>
              })}
            </p>
          </div>

          {/* Bottom 4 Live Metric Glass Tiles */}
          <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-6 sm:grid-cols-4 sm:gap-4">
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3.5 backdrop-blur-sm">
              <div className="font-heading text-2xl font-bold text-[#7dd3fc] sm:text-3xl">
                <bdi dir="ltr">{journey.buses}</bdi>
              </div>
              <div className="mt-0.5 text-xs text-white/70">{t('statBuses')}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3.5 backdrop-blur-sm">
              <div className="font-heading text-2xl font-bold text-[#7dd3fc] sm:text-3xl">
                <bdi dir="ltr">{journey.transfers}</bdi>
              </div>
              <div className="mt-0.5 text-xs text-white/70">{t('statTransfers')}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3.5 backdrop-blur-sm">
              <div className="font-heading text-2xl font-bold text-[#7dd3fc] sm:text-3xl">
                <bdi dir="ltr">{journey.totalStops}</bdi>
              </div>
              <div className="mt-0.5 text-xs text-white/70">{t('statTotalStops')}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3.5 backdrop-blur-sm">
              <div className="font-heading text-2xl font-bold text-white sm:text-3xl">
                <bdi dir="ltr">Rs {fareText}</bdi>
              </div>
              <div className="mt-0.5 text-xs text-white/70">{t('statEstFare')}</div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: MAIN 2-COLUMN TIMELINE + STICKY SIDEBAR
         ===================================================================== */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Continuous Step-by-Step Leg Timeline */}
        <div className="space-y-5 lg:col-span-8">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-heading text-xl font-bold text-[#0f131a] sm:text-2xl">
              {t('journeyDetailTitle')}
            </h2>
          </div>

          <div className="space-y-5">
            {journey.legs.map((leg, legIdx) => {
              if (leg.type === 'walk') {
                return renderWalkStep(leg, `walk-${legIdx}`);
              }

              const currentBusIdx = busCounter++;
              const isFirstBus = currentBusIdx === 0;
              const isLastBus = currentBusIdx === busLegs.length - 1;
              const slicedStops = legSlices.get(legIdx) || [];
              const visual = FLEET_VISUAL[leg.route.category] || FLEET_VISUAL.other;
              const isWomenOnly = Boolean(leg.womenOnly || leg.route.womenOnly);

              const nextBusLeg = journey.legs
                .slice(legIdx + 1)
                .find((l): l is JourneyBusLeg => l.type === 'bus');
              const tp = !isLastBus ? journey.transferPoints[transferIdx++] : undefined;

              const fullRouteHref = `/routes/${leg.route.slug}?from=${encodeURIComponent(
                leg.boardAt.slug
              )}&to=${encodeURIComponent(leg.alightAt.slug)}`;

              return (
                <React.Fragment key={`leg-${legIdx}-${leg.route.slug}`}>
                  {/* Individual Bus Leg Card */}
                  <div
                    className="overflow-hidden rounded-[24px] border border-[#e0e5eb] bg-white shadow-[0_6px_24px_-12px_rgba(15,19,26,0.12)]"
                    style={{ backgroundImage: visual.wash }}
                  >
                    {/* Leg Header Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e8edf3] px-5 py-4 sm:px-6">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
                          style={{ backgroundColor: visual.lineHex }}
                        >
                          <Bus className="h-4 w-4" aria-hidden="true" />
                        </span>

                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#5a6272]">
                            {t('journeyLegLabel', { num: currentBusIdx + 1 })}
                          </span>
                          <span
                            className={`inline-flex min-h-[28px] items-center rounded-xl px-3 py-0.5 text-xs font-extrabold ${visual.codeBg}`}
                          >
                            <bdi dir="ltr">{leg.route.code}</bdi>
                          </span>
                          <Badge
                            categoryKey={leg.route.category}
                            label={leg.route.categoryName || leg.route.category}
                          />
                          {isWomenOnly && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-pink-200 bg-pink-50 px-2.5 py-0.5 text-[11px] font-semibold text-pink-700">
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                              <span>{tRoutes('womenOnlyBadge')}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#e0e5eb] bg-white px-3 py-1 text-xs font-semibold text-[#334155]">
                          <MapPin className="h-3.5 w-3.5 text-[#0476af]" aria-hidden="true" />
                          <bdi dir="ltr">{leg.stopsBetween}</bdi>
                          <span>{t('stopsLabel')}</span>
                        </span>

                        <Link
                          href={fullRouteHref}
                          className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-[#0476af] transition-colors hover:bg-[#0476af] hover:text-white"
                        >
                          <span>{t('journeyFullRoute')}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>

                    {/* Fleet-Colored Vertical Stop Timeline */}
                    <div className="px-5 py-5 sm:px-7 sm:py-6">
                      <ol className="relative space-y-3.5 ps-7">
                        {/* Continuous Fleet-Colored Rail */}
                        <span
                          aria-hidden="true"
                          className="absolute bottom-3 start-[11px] top-3 w-[3px] rounded-full opacity-35"
                          style={{ backgroundColor: visual.lineHex }}
                        />

                        {slicedStops.map((stop, sIdx) => {
                          const isBoardStop = sIdx === 0;
                          const isAlightStop = sIdx === slicedStops.length - 1;
                          const isEdge = isBoardStop || isAlightStop;

                          return (
                            <li
                              key={`${legIdx}-${stop.stopId}-${stop.order}-${sIdx}`}
                              className="relative flex flex-wrap items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 transition-colors hover:bg-[#f8fafc]"
                            >
                              {/* Node Dot */}
                              <span
                                aria-hidden="true"
                                className={`absolute -start-[23px] top-1/2 -translate-y-1/2 rounded-full ${
                                  isBoardStop
                                    ? 'h-4 w-4 border-[3px] border-white shadow-sm'
                                    : isAlightStop
                                      ? 'h-4 w-4 border-[3px] bg-white shadow-sm'
                                      : 'h-2.5 w-2.5 border-2 border-white bg-slate-400'
                                }`}
                                style={
                                  isBoardStop
                                    ? { backgroundColor: visual.lineHex }
                                    : isAlightStop
                                      ? { borderColor: visual.lineHex }
                                      : undefined
                                }
                              />

                              <div className="flex flex-wrap items-center gap-2">
                                <Link
                                  href={`/areas/${toStopSlug(stop.name)}`}
                                  className={`text-sm transition-colors hover:text-[#0476af] hover:underline ${
                                    isEdge
                                      ? 'font-bold text-[#0f131a]'
                                      : 'font-medium text-[#334155]'
                                  }`}
                                >
                                  {stop.name}
                                </Link>

                                {isBoardStop && (
                                  <span
                                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${visual.softBg} ${visual.softText}`}
                                  >
                                    {t.rich('boardBusHere', {
                                      codeTag: () => <bdi dir="ltr">{leg.route.code}</bdi>
                                    })}
                                  </span>
                                )}

                                {isAlightStop && !isBoardStop && (
                                  <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                                    {isLastBus ? tRoutes('getOffHereBadge') : t('getOffShortBadge')}
                                  </span>
                                )}

                                {isFirstBus && isBoardStop && (
                                  <span className="sr-only">{planData.from.name}</span>
                                )}
                              </div>

                              <span className="text-[11px] font-medium text-[#94a3b8]">
                                <bdi dir="ltr">#{sIdx + 1}</bdi>
                              </span>
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                  </div>

                  {/* Interchange / Transfer Connector Card */}
                  {nextBusLeg && (
                    <div className="relative mx-2 overflow-hidden rounded-[22px] border border-sky-200/90 bg-gradient-to-r from-sky-50/90 via-white to-sky-50/60 p-4 shadow-xs sm:mx-4 sm:p-5">
                      <div className="flex items-start gap-3.5">
                        <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0476af] text-white shadow-sm shadow-[#0476af]/25">
                          <GitBranch className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <div className="space-y-1.5">
                          <p className="text-sm font-bold text-[#0f131a]">
                            {t.rich('transferToBus', {
                              stop: leg.alightAt.name,
                              codeTag: () => (
                                <bdi dir="ltr" className="font-extrabold text-[#0476af]">
                                  {nextBusLeg.route.code}
                                </bdi>
                              )
                            })}
                          </p>
                          {tp?.verifyLocation && (
                            <p className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                              <span>{t('verifyLocationNote')}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Right Sticky Sidebar: Actions, Switch Options, & Disclaimer */}
        <aside className="space-y-5 lg:sticky lg:top-24 lg:col-span-4">
          {/* Quick Actions & Save Card */}
          <div className="rounded-[24px] border border-[#e0e5eb] bg-white p-5 shadow-xs space-y-4 sm:p-6">
            <h3 className="font-heading text-base font-bold text-[#0f131a]">
              {t('journeyOverview')}
            </h3>

            <div className="space-y-2.5 rounded-2xl border border-[#e8edf3] bg-[#f8fafc] p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#5a6272]">{tRoutes('originLabel')}</span>
                <span className="font-bold text-[#0f131a]">{planData.from.name}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#5a6272]">{tRoutes('destinationLabel')}</span>
                <span className="font-bold text-[#0f131a]">{planData.to.name}</span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-[#e0e5eb] pt-2">
                <span className="inline-flex items-center gap-1 text-[#5a6272]">
                  <Ticket className="h-3.5 w-3.5 text-[#0476af]" aria-hidden="true" />
                  <span>{t('statEstFare')}</span>
                </span>
                <span className="font-bold text-[#0476af]">
                  <bdi dir="ltr">PKR {fareText}</bdi>
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <SaveButton
                  item={{
                    id: `trip:${planData.from.slug}:${planData.to.slug}:${routeSlugsKey}`,
                    type: 'trip',
                    from: planData.from.slug,
                    to: planData.to.slug,
                    label: `${planData.from.name} → ${planData.to.name} (${routeCodes})`
                  }}
                />
                <Link
                  href={reverseHref}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-full border border-[#e0e5eb] bg-white px-4 py-2 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af]/50 hover:text-[#0476af]"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5 text-[#0476af]" aria-hidden="true" />
                  <span>{t('reverseTrip')}</span>
                </Link>
              </div>
            </div>
          </div>

          {/* Switch Alternative Journey Options (when multiple exist) */}
          {journeys.length > 1 && (
            <div className="rounded-[24px] border border-[#e0e5eb] bg-white p-5 shadow-xs space-y-3 sm:p-6">
              <h3 className="font-heading text-base font-bold text-[#0f131a]">
                {t('journeyOtherOptions')}
              </h3>
              <div className="space-y-2.5">
                {journeys.map((opt, idx) => {
                  const optBuses = opt.legs
                    .filter((l): l is JourneyBusLeg => l.type === 'bus')
                    .map((l) => l.route.code)
                    .join(' → ');
                  const optFare =
                    opt.fare.min === opt.fare.max
                      ? `${opt.fare.min}`
                      : `${opt.fare.min}–${opt.fare.max}`;
                  const isCurrent = idx === activeIndex;

                  return (
                    <Link
                      key={`opt-switch-${idx}`}
                      href={buildOptionHref(idx)}
                      className={`block rounded-2xl border p-3.5 transition-all ${
                        isCurrent
                          ? 'border-[#0476af] bg-sky-50/70 ring-2 ring-[#0476af]/15'
                          : 'border-[#e0e5eb] bg-[#f8fafc] hover:border-[#0476af]/40 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0476af]">
                          {t('journeyOptionLabel', { num: idx + 1 })}
                        </span>
                        <span className="text-xs font-semibold text-[#5a6272]">
                          {t('stopsShort', { count: opt.totalStops })} · Rs {optFare}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-bold text-[#0f131a]">
                        <bdi dir="ltr">{optBuses}</bdi>
                      </p>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {/* Public Info Disclaimer & Report Card */}
          <div className="rounded-[24px] border border-[#e0e5eb] bg-[#f8fafc] p-5 text-xs leading-relaxed text-[#5a6272] space-y-2.5">
            <p>{tFooter('disclaimer')}</p>
            <a
              href={siteConfig.reportIssueUrl}
              className="inline-flex items-center gap-1 font-semibold text-[#0476af] hover:underline"
            >
              <span>{tFooter('reportIssue')}</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </aside>
      </div>
    </div>
  );
}
