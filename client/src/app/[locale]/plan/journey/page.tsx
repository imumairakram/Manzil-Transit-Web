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
  ShieldCheck,
  Ticket
} from 'lucide-react';
import { Link } from '@/i18n/routing';
import { getPlanWithTransfers, getRouteBySlug } from '@/lib/api';
import { filterPlanDataByPinkMode } from '@/lib/planFilter';
import { SaveButton } from '@/components/saved/SaveButton';
import { ShareJourneyActions } from '@/components/plan/ShareJourneyActions';
import { GoogleMapsButton } from '@/components/plan/GoogleMapsButton';
import nearestStopsDataset from '@/data/nearest-stops.json';
import { buildGoogleMapsDirectionsUrl } from '@/utils/googleMaps';
import {
  buildPlanShareUrl,
  buildTransferJourneyShareMessage
} from '@/utils/shareJourney';
import { sliceJourneySegment, toStopSlug } from '@/utils/routeSlice';
import { siteConfig } from '@/lib/site';
import type { JourneyBusLeg, JourneyWalkLeg, RouteItem, RouteStop } from '@/types/transit';

export const dynamic = 'force-dynamic';

const FLEET_ACCENT: Record<string, { color: string; badgeBg: string; glowRgba: string }> = {
  red_bus: { color: '#dc2626', badgeBg: 'bg-red-600 text-white', glowRgba: 'rgba(220, 38, 38, 0.42)' },
  ev_bus: { color: '#059669', badgeBg: 'bg-emerald-600 text-white', glowRgba: 'rgba(5, 150, 105, 0.42)' },
  pink_bus: { color: '#db2777', badgeBg: 'bg-pink-600 text-white', glowRgba: 'rgba(219, 39, 119, 0.42)' },
  brt: { color: '#0284c7', badgeBg: 'bg-sky-600 text-white', glowRgba: 'rgba(2, 132, 199, 0.45)' },
  double_decker: { color: '#7c3aed', badgeBg: 'bg-violet-600 text-white', glowRgba: 'rgba(124, 58, 237, 0.42)' },
  mini_bus: { color: '#d97706', badgeBg: 'bg-amber-600 text-white', glowRgba: 'rgba(217, 119, 6, 0.42)' },
  coach: { color: '#4f46e5', badgeBg: 'bg-indigo-600 text-white', glowRgba: 'rgba(79, 70, 229, 0.42)' },
  named_route: { color: '#0476af', badgeBg: 'bg-slate-800 text-white', glowRgba: 'rgba(4, 118, 175, 0.45)' },
  other: { color: '#0476af', badgeBg: 'bg-[#0476af] text-white', glowRgba: 'rgba(4, 118, 175, 0.48)' }
};

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'planner' });
  return {
    title: `${t('journeyDetailTitle')} — Manzil`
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

  const isWomenOnlyFilter = womenOnly === 'true';
  const sortMode = sort === 'fare' ? 'fare' : 'stops';
  const rawPlanData =
    from && to
      ? await getPlanWithTransfers({
          from,
          to,
          womenOnly: isWomenOnlyFilter,
          sort: sortMode
        })
      : null;

  const planData = rawPlanData
    ? filterPlanDataByPinkMode(rawPlanData, isWomenOnlyFilter, sortMode).filtered
    : null;

  const optionIndex = Math.max(0, Number.parseInt(option, 10) || 0);
  const journeys = planData?.journeys ?? [];
  const journey = journeys[optionIndex] ?? journeys[0] ?? null;

  if (!planData || !journey) {
    return (
      <div className="mx-auto max-w-[1200px] space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <div>
          <Link
            href={backHref}
            className="inline-flex items-center gap-2 rounded-full border border-[#e0e5eb] bg-white px-4 py-2 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af]/40 hover:text-[#0476af]"
          >
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
            <span>{t('backToSearchResults')}</span>
          </Link>
        </div>

        <div className="card-clean flex flex-col items-start gap-4 p-8 sm:p-10">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-[#0476af]">
            <Compass className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="font-heading text-lg font-bold text-[#0f131a]">{t('noConnectionFound')}</p>
          <Link
            href={backHref}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0476af] px-5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#03608f]"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            <span>{t('backToSearchResults')}</span>
          </Link>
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

  const primaryAccent =
    (busLegs[0] && FLEET_ACCENT[busLegs[0].route.category]) || FLEET_ACCENT.other;
  const anyWomenOnly = busLegs.some((l) => Boolean(l.womenOnly || l.route.womenOnly));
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
  const shareBaseUrl =
    process.env.NEXT_PUBLIC_SITE_URL || 'https://manzil-transit-web.vercel.app';
  const shareLocale = locale === 'ur' ? 'ur' : 'en';
  const shareUrl = buildPlanShareUrl({
    fromSlug: planData.from.slug,
    toSlug: planData.to.slug,
    womenOnly: isWomenOnlyFilter,
    sort: sortMode,
    locale: shareLocale,
    baseUrl: shareBaseUrl
  });
  const verifiedCoordBySlug = new Map<string, [number, number]>(
    (nearestStopsDataset.stops || []).map((s) => [s.slug, s.coord as [number, number]])
  );
  const lookupCoord = (slug: string, name: string): [number, number] | null =>
    verifiedCoordBySlug.get(slug) ?? verifiedCoordBySlug.get(toStopSlug(name)) ?? null;
  const googleMapsUrl = buildGoogleMapsDirectionsUrl({
    origin: {
      name: planData.from.name,
      coord: lookupCoord(planData.from.slug, planData.from.name)
    },
    destination: {
      name: planData.to.name,
      coord: lookupCoord(planData.to.slug, planData.to.name)
    },
    waypoints: busLegs.slice(0, -1).map((leg) => ({
      name: leg.alightAt.name,
      coord: lookupCoord(leg.alightAt.slug, leg.alightAt.name)
    }))
  });

  const shareMessage = buildTransferJourneyShareMessage({
    journey,
    fromName: planData.from.name,
    toName: planData.to.name,
    shareUrl,
    locale: shareLocale
  });

  let busCounter = 0;
  let transferIdx = 0;

  function renderWalkStep(walkLeg: JourneyWalkLeg, key: string) {
    return (
      <div
        key={key}
        className="flex items-start gap-3.5 rounded-2xl border border-dashed border-amber-300 bg-amber-50/70 p-4"
      >
        <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800">
          <Footprints className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="space-y-1 text-sm">
          <p className="font-semibold text-[#0f131a]">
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
          <p className="text-xs text-amber-900/75">{t('walkNearbyNote')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1200px] space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* Back Pill */}
      <div>
        <Link
          href={backHref}
          className="inline-flex items-center gap-2 rounded-full border border-[#e0e5eb] bg-white px-4 py-2 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af]/40 hover:text-[#0476af]"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
          <span>{t('backToSearchResults')}</span>
        </Link>
      </div>

      {/* =====================================================================
          DARK GLOWING JOURNEY HERO CARD (Matches View Route Page)
         ===================================================================== */}
      <section
        className="relative overflow-hidden rounded-[32px] border border-white/10 p-6 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.45)] sm:p-10"
        style={{
          background: `radial-gradient(620px 440px at 94% 12%, ${primaryAccent.glowRgba}, rgba(4, 118, 175, 0.16) 48%, transparent 74%), #0a0d12`
        }}
      >
        <div className="relative z-10 space-y-6">
          {/* Route Chain Pills + Transfer Badge */}
          <div className="flex flex-wrap items-center gap-2.5">
            {busLegs.map((leg, bIdx) => {
              const legAccent = FLEET_ACCENT[leg.route.category] || FLEET_ACCENT.other;
              return (
                <React.Fragment key={`${leg.route.slug}-${bIdx}`}>
                  {bIdx > 0 && (
                    <ArrowRight
                      className="h-4 w-4 text-white/50 rtl:rotate-180"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={`inline-flex min-h-[34px] items-center rounded-full px-4 py-1 font-heading text-sm font-extrabold tracking-wide shadow-sm ${legAccent.badgeBg}`}
                  >
                    <bdi dir="ltr">{leg.route.code}</bdi>
                  </span>
                </React.Fragment>
              );
            })}

            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold text-white/90 backdrop-blur-md">
              <GitBranch className="h-3.5 w-3.5 text-[#7dd3fc]" aria-hidden="true" />
              <span>
                {journey.transfers === 1
                  ? t('transfersShort', { count: journey.transfers })
                  : t('transfersShortPlural', { count: journey.transfers })}
              </span>
            </span>

            {anyWomenOnly && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-pink-400/35 bg-pink-500/20 px-3 py-1 text-xs font-semibold text-pink-200">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tRoutes('womenOnlyBadge')}</span>
              </span>
            )}
          </div>

          <h1 className="font-heading flex flex-wrap items-center gap-3 text-2xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
            <span>{planData.from.name}</span>
            <ArrowRight
              className="h-6 w-6 shrink-0 text-[#7dd3fc] rtl:rotate-180"
              aria-hidden="true"
            />
            <span>{planData.to.name}</span>
          </h1>

          {/* Metric Pills + Actions */}
          <div className="flex flex-col justify-between gap-5 border-t border-white/10 pt-5 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md">
                <Ticket className="h-4 w-4 text-[#7dd3fc]" aria-hidden="true" />
                <span>
                  {tRoutes('estFare', { fare: fareText })} ({tRoutes('estimated')})
                </span>
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md">
                <MapPin className="h-4 w-4 text-[#7dd3fc]" aria-hidden="true" />
                <span>
                  {tRoutes.rich('stopsCountRich', {
                    count: journey.totalStops,
                    numTag: () => <bdi dir="ltr">{journey.totalStops}</bdi>
                  })}
                </span>
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md">
                <Bus className="h-4 w-4 text-[#7dd3fc]" aria-hidden="true" />
                <span>{t('busesShort', { count: journey.buses })}</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={reverseHref}
                className="inline-flex min-h-[46px] items-center gap-2.5 rounded-full bg-[#0476af] py-2 pe-2.5 ps-5 text-sm font-semibold text-white shadow-lg shadow-[#0476af]/30 transition-all hover:bg-[#0588c9]"
              >
                <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                <span>{t('reverseTrip')}</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#0476af]">
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                </span>
              </Link>

              <SaveButton
                item={{
                  id: `trip:${planData.from.slug}:${planData.to.slug}:${routeSlugsKey}`,
                  type: 'trip',
                  from: planData.from.slug,
                  to: planData.to.slug,
                  label: `${planData.from.name} → ${planData.to.name} (${routeCodes})`
                }}
              />

              <ShareJourneyActions message={shareMessage} tone="dark" />

              <GoogleMapsButton href={googleMapsUrl} tone="dark" />
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          2-COLUMN DETAIL LAYOUT: STEP-BY-STEP TIMELINE + STICKY SUMMARY SIDEBAR
         ===================================================================== */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Continuous Stitched Step-by-Step Timeline */}
        <section className="card-clean space-y-6 p-6 sm:p-8 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e0e5eb] pb-4">
            <div className="space-y-1">
              <p className="font-mono-eyebrow text-[#0476af]">{t('transferBadge')}</p>
              <h2 className="font-heading text-2xl font-bold text-[#0f131a]">
                {t('journeyDetailTitle')}
              </h2>
            </div>
            <span className="rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-3.5 py-1 text-xs font-semibold text-[#5a6272]">
              {t('stopsShort', { count: journey.totalStops })}
            </span>
          </div>

          <div className="space-y-6">
            {journey.legs.map((leg, legIdx) => {
              if (leg.type === 'walk') {
                return renderWalkStep(leg, `walk-${legIdx}`);
              }

              const currentBusIdx = busCounter++;
              const isFirstBus = currentBusIdx === 0;
              const isLastBus = currentBusIdx === busLegs.length - 1;
              const slicedStops = legSlices.get(legIdx) || [];
              const legAccent = FLEET_ACCENT[leg.route.category] || FLEET_ACCENT.other;
              const isWomenOnly = Boolean(leg.womenOnly || leg.route.womenOnly);

              const nextBusLeg = journey.legs
                .slice(legIdx + 1)
                .find((l): l is JourneyBusLeg => l.type === 'bus');
              const tp = !isLastBus ? journey.transferPoints[transferIdx++] : undefined;

              return (
                <React.Fragment key={`leg-${legIdx}-${leg.route.slug}`}>
                  <div className="space-y-4">
                    {/* Leg Header Pill Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e8edf3] bg-[#f8fafc] px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white shadow-xs"
                          style={{ backgroundColor: legAccent.color }}
                        >
                          <Bus className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <Link
                          href={`/routes/${leg.route.slug}?from=${encodeURIComponent(leg.boardAt.slug)}&to=${encodeURIComponent(leg.alightAt.slug)}`}
                          className={`inline-flex min-h-[28px] items-center rounded-full px-3.5 py-0.5 font-heading text-xs font-extrabold tracking-wide shadow-2xs transition-opacity hover:opacity-90 ${legAccent.badgeBg}`}
                        >
                          <bdi dir="ltr">{leg.route.code}</bdi>
                        </Link>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e0e5eb] bg-white px-3 py-0.5 text-xs font-semibold text-[#334155]">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: legAccent.color }}
                            aria-hidden="true"
                          />
                          <span>{leg.route.categoryName || leg.route.category}</span>
                        </span>
                        {isWomenOnly && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-pink-200 bg-pink-50 px-2.5 py-0.5 text-[11px] font-semibold text-pink-800">
                            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                            <span>{tRoutes('womenOnlyBadge')}</span>
                          </span>
                        )}
                      </div>

                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#5a6272] ring-1 ring-[#e0e5eb]">
                        <MapPin className="h-3.5 w-3.5 text-[#0476af]" aria-hidden="true" />
                        <bdi dir="ltr">{leg.stopsBetween}</bdi>
                        <span>{t('stopsLabel')}</span>
                      </span>
                    </div>

                    {/* Sliced Stops Timeline (Identical to View Route Page) */}
                    <ol className="relative space-y-1.5 ps-8">
                      <span
                        aria-hidden="true"
                        className="absolute bottom-5 start-[11px] top-5 w-[3px] rounded-full opacity-35"
                        style={{ backgroundColor: legAccent.color }}
                      />

                      {slicedStops.map((stop, sIdx) => {
                        const isBoardStop = sIdx === 0;
                        const isAlightStop = sIdx === slicedStops.length - 1;
                        const isEdge = isBoardStop || isAlightStop;
                        const numStr = String(sIdx + 1).padStart(2, '0');

                        return (
                          <li
                            key={`${legIdx}-${stop.stopId}-${stop.order}-${sIdx}`}
                            className="group relative flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 transition-colors hover:bg-[#f8fafc]"
                          >
                            {/* Station Node */}
                            <span
                              aria-hidden="true"
                              className="absolute -start-[27px] top-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-xs"
                              style={{
                                width: isEdge ? 16 : 11,
                                height: isEdge ? 16 : 11,
                                marginInlineStart: isEdge ? -2 : 0.5,
                                backgroundColor: isEdge ? legAccent.color : '#ffffff',
                                borderColor: isEdge ? '#ffffff' : legAccent.color,
                                boxShadow: isEdge ? `0 0 0 3px ${legAccent.color}28` : undefined
                              }}
                            />

                            <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                              <span className="font-mono text-[11px] font-semibold text-[#94a3b8]">
                                {numStr}
                              </span>

                              <Link
                                href={`/areas/${toStopSlug(stop.name)}`}
                                className={`text-sm transition-colors group-hover:text-[#0476af] ${
                                  isEdge
                                    ? 'font-heading text-base font-bold text-[#0f131a]'
                                    : 'font-medium text-[#0f131a]'
                                }`}
                              >
                                {stop.name}
                              </Link>

                              {isBoardStop && (
                                <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#0476af]">
                                  {t.rich('boardBusHere', {
                                    codeTag: () => <bdi dir="ltr">{leg.route.code}</bdi>
                                  })}
                                </span>
                              )}

                              {isAlightStop && !isBoardStop && (
                                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                                  {isLastBus ? tRoutes('getOffHereBadge') : t('getOffShortBadge')}
                                </span>
                              )}

                              {isFirstBus && isBoardStop && (
                                <span className="sr-only">{planData.from.name}</span>
                              )}
                            </div>

                            <Link
                              href={`/areas/${toStopSlug(stop.name)}`}
                              aria-label={stop.name}
                              className="text-[#94a3b8] opacity-0 transition-all group-hover:text-[#0476af] group-hover:opacity-100"
                            >
                              <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
                            </Link>
                          </li>
                        );
                      })}
                    </ol>
                  </div>

                  {/* Dynamic Transfer Divider Card */}
                  {nextBusLeg && (
                    <div className="flex items-start gap-3.5 rounded-2xl border border-sky-200/80 bg-sky-50/70 p-4">
                      <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0476af] text-white shadow-xs">
                        <GitBranch className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="space-y-1.5">
                        <p className="text-sm font-semibold text-[#0f131a]">
                          {t.rich('transferToBus', {
                            stop: leg.alightAt.name,
                            codeTag: () => (
                              <bdi dir="ltr" className="font-bold text-[#0476af]">
                                {nextBusLeg.route.code}
                              </bdi>
                            )
                          })}
                        </p>
                        {tp?.locationUnverified && (
                          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{t('locationUnverifiedNote')}</span>
                          </p>
                        )}
                        {tp?.verifyLocation && (
                          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{t('verifyLocationNote')}</span>
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </section>

        {/* Right Sticky Summary & Quick Actions Card (Matches View Route Page) */}
        <aside className="space-y-5 lg:sticky lg:top-24 lg:col-span-4">
          <div
            className="card-clean space-y-5 p-6"
            style={{
              backgroundImage:
                'radial-gradient(280px 180px at 100% 0%, rgba(4, 118, 175, 0.08), transparent 70%)'
            }}
          >
            <h2 className="font-heading text-lg font-bold text-[#0f131a]">
              {tRoutes('quickSummary')}
            </h2>

            <dl className="space-y-3.5 text-sm">
              <div className="flex items-start justify-between gap-3 border-b border-[#e0e5eb]/70 pb-3">
                <dt className="text-[#5a6272]">{tRoutes('originLabel')}</dt>
                <dd className="text-end font-semibold text-[#0f131a]">{planData.from.name}</dd>
              </div>
              <div className="flex items-start justify-between gap-3 border-b border-[#e0e5eb]/70 pb-3">
                <dt className="text-[#5a6272]">{tRoutes('destinationLabel')}</dt>
                <dd className="text-end font-semibold text-[#0f131a]">{planData.to.name}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-[#e0e5eb]/70 pb-3">
                <dt className="text-[#5a6272]">{t('busesShort', { count: journey.buses })}</dt>
                <dd className="text-end font-bold text-[#0476af]">
                  <bdi dir="ltr">{routeCodes}</bdi>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-[#e0e5eb]/70 pb-3">
                <dt className="text-[#5a6272]">{tRoutes('estimated')}</dt>
                <dd className="rounded-full bg-sky-50 px-3 py-0.5 font-bold text-[#0476af]">
                  {tRoutes('estFare', { fare: fareText })}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[#5a6272]">{tRoutes('stopsTimeline')}</dt>
                <dd className="font-semibold text-[#0f131a]">
                  {t('stopsShort', { count: journey.totalStops })}
                </dd>
              </div>
            </dl>

            {/* Quick Links to Each Bus Leg's Full Route */}
            <div className="space-y-2.5 pt-1">
              {busLegs.map((leg, idx) => (
                <Link
                  key={`sidebar-leg-${leg.route.slug}-${idx}`}
                  href={`/routes/${leg.route.slug}?from=${encodeURIComponent(leg.boardAt.slug)}&to=${encodeURIComponent(leg.alightAt.slug)}`}
                  className="flex min-h-[42px] w-full items-center justify-between rounded-full border border-[#e0e5eb] bg-white px-4 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af]/40 hover:text-[#0476af]"
                >
                  <span>
                    {t('viewRoute')}: <bdi dir="ltr">{leg.route.code}</bdi>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                </Link>
              ))}
              <Link
                href={backHref}
                className="flex min-h-[42px] w-full items-center justify-between rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-4 text-xs font-semibold text-[#5a6272] transition-colors hover:border-[#0476af]/40 hover:text-[#0476af]"
              >
                <span>{t('backToSearchResults')}</span>
                <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Disclaimer & Report Box (Identical to View Route Page) */}
          <div className="rounded-2xl border border-[#e0e5eb] bg-[#f8fafc] p-5 text-xs leading-relaxed text-[#5a6272]">
            <p>{tFooter('disclaimer')}</p>
            <a
              href={siteConfig.reportIssueUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 font-semibold text-[#0476af] hover:underline"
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
