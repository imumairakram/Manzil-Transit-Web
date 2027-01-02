import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  MapPin,
  Navigation,
  ShieldCheck,
  Ticket
} from 'lucide-react';
import { Link } from '@/i18n/routing';
import {
  getAllRouteSlugs,
  getCategories,
  getRouteBySlug,
  getRouteCommunitySummary
} from '@/lib/api';
import { getCommunityDisplayModel } from '@/utils/communityReportDisplay';
import { SaveButton } from '@/components/saved/SaveButton';
import { RouteCommunityReports } from '@/components/routes/RouteCommunityReports';
import { RouteDetailMap } from '@/components/routes/RouteDetailMap';
import mapDataset from '@/data/karachi-bus-map.json';
import nearestStopsDataset from '@/data/nearest-stops.json';
import {
  buildSlicedRouteMap,
  findMapRouteForDetail,
  type MapDatasetRoute,
  type VerifiedStopCoordLike
} from '@/lib/routeMapSlice';
import { siteConfig } from '@/lib/site';
import { sliceJourneySegment, toStopSlug } from '@/utils/routeSlice';

export const revalidate = 300;
export const dynamicParams = true;
const AREA_PAGES_ENABLED = true;

const FLEET_ACCENT: Record<string, { color: string; badgeBg: string; glowRgba: string }> = {
  red_bus: { color: '#dc2626', badgeBg: 'bg-red-600 text-white', glowRgba: 'rgba(220, 38, 38, 0.42)' },
  ev_bus: { color: '#059669', badgeBg: 'bg-emerald-600 text-white', glowRgba: 'rgba(5, 150, 105, 0.42)' },
  pink_bus: { color: '#db2777', badgeBg: 'bg-pink-600 text-white', glowRgba: 'rgba(219, 39, 119, 0.42)' },
  brt: { color: '#0284c7', badgeBg: 'bg-sky-600 text-white', glowRgba: 'rgba(2, 132, 199, 0.45)' },
  double_decker: { color: '#7c3aed', badgeBg: 'bg-violet-600 text-white', glowRgba: 'rgba(124, 58, 237, 0.42)' },
  mini_bus: { color: '#d97706', badgeBg: 'bg-amber-600 text-white', glowRgba: 'rgba(217, 119, 6, 0.42)' },
  coach: { color: '#4f46e5', badgeBg: 'bg-indigo-600 text-white', glowRgba: 'rgba(79, 70, 229, 0.42)' },
  other: { color: '#0476af', badgeBg: 'bg-[#0476af] text-white', glowRgba: 'rgba(4, 118, 175, 0.48)' }
};

export async function generateStaticParams() {
  const slugs = await getAllRouteSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const route = await getRouteBySlug(slug);

  if (!route) {
    return { title: 'Route Not Found — Manzil' };
  }

  const title = `${route.code} (${route.origin.name} → ${route.destination.name}) — Manzil`;
  const description = `${route.categoryName} route ${route.code} from ${route.origin.name} to ${route.destination.name} with ${route.stopCount} stops.`;

  return {
    title,
    description,
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/routes/${slug}` : `${siteUrl}/routes/${slug}`,
      languages: {
        en: `${siteUrl}/routes/${slug}`,
        ur: `${siteUrl}/ur/routes/${slug}`
      }
    },
    openGraph: { title, description }
  };
}

export default async function RouteDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const [{ locale, slug }, { from, to }] = await Promise.all([params, searchParams]);
  setRequestLocale(locale);
  const lang = locale === 'ur' ? 'ur' : 'en';

  const [route, communitySummary, catRes, t, tFooter, tReports] = await Promise.all([
    getRouteBySlug(slug),
    getRouteCommunitySummary(slug),
    getCategories(lang),
    getTranslations('routes'),
    getTranslations('footer'),
    getTranslations('routeReports')
  ]);

  if (!route) {
    notFound();
  }

  const communityDisplay = getCommunityDisplayModel(communitySummary);

  const catMap = new Map((catRes?.categories ?? []).map((c) => [c.key, c.displayName || c.name]));
  const categoryLabel = catMap.get(route.category) || route.categoryName;
  const accent = FLEET_ACCENT[route.category] || FLEET_ACCENT.other;
  const fareText =
    route.fare.min === route.fare.max ? `${route.fare.min}` : `${route.fare.min}–${route.fare.max}`;

  const hasSliceParams = Boolean(from && to);
  const slicedStops = hasSliceParams
    ? sliceJourneySegment(route.stops, from, to, route.isBidirectional)
    : route.stops;
  const isSliced =
    hasSliceParams && slicedStops.length > 0 && slicedStops.length <= route.stops.length;
  const displayedOrigin = isSliced ? slicedStops[0].name : route.origin.name;
  const displayedDestination = isSliced
    ? slicedStops[slicedStops.length - 1].name
    : route.destination.name;
  const displayedStopCount = isSliced ? Math.max(0, slicedStops.length - 1) : route.stopCount;

  let matchedMapRoute = findMapRouteForDetail(
    route,
    (mapDataset.routes || []) as unknown as MapDatasetRoute[]
  );
  if (!matchedMapRoute) {
    try {
      const extMod = await import('@/data/karachi-bus-map-extended.json');
      const extRoutes = (extMod.default?.routes || extMod.routes || []) as unknown as MapDatasetRoute[];
      matchedMapRoute = findMapRouteForDetail(route, extRoutes);
    } catch {
      // Extended map dataset optional
    }
  }
  const routeMapData = matchedMapRoute
    ? buildSlicedRouteMap({
        mapRoute: matchedMapRoute,
        fullStops: route.stops,
        slicedStops,
        isSliced,
        verifiedStops: (nearestStopsDataset.stops || []) as unknown as VerifiedStopCoordLike[]
      })
    : null;

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: siteUrl },
      { '@type': 'ListItem', position: 2, name: 'Routes', item: `${siteUrl}/routes` },
      { '@type': 'ListItem', position: 3, name: route.code, item: `${siteUrl}/routes/${route.slug}` }
    ]
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-5 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-8 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Back Pill + Mobile Save Action Row */}
      <div className="flex items-center justify-between gap-3">
        {isSliced && from && to ? (
          <Link
            href={`/plan?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#e0e5eb] bg-white px-4 py-2 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af]/40 hover:text-[#0476af]"
          >
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
            <span>{t('backToSearchResults')}</span>
          </Link>
        ) : (
          <Link
            href="/routes"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#e0e5eb] bg-white px-4 py-2 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af]/40 hover:text-[#0476af]"
          >
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
            <span>{t('backToRoutes')}</span>
          </Link>
        )}

        <div className="sm:hidden">
          <SaveButton
            item={{
              id: `route:${route.slug}`,
              type: 'route',
              slug: route.slug,
              label: `${route.code} (${route.origin.name} → ${route.destination.name})`
            }}
          />
        </div>
      </div>

      {/* =====================================================================
          MOBILE-ONLY COMPACT ROUTE TITLE HEADER (Replaces dark banner on mobile)
         ===================================================================== */}
      <div className="space-y-2.5 sm:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex min-h-[28px] items-center rounded-full px-3 py-0.5 font-heading text-xs font-extrabold tracking-wide shadow-2xs ${accent.badgeBg}`}
          >
            <bdi dir="ltr">{route.code}</bdi>
          </span>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-2.5 py-0.5 text-[11px] font-semibold text-[#5a6272]">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: accent.color }}
              aria-hidden="true"
            />
            <span>{categoryLabel}</span>
          </span>

          {route.womenOnly && (
            <span className="inline-flex items-center gap-1 rounded-full border border-pink-200 bg-pink-50 px-2.5 py-0.5 text-[11px] font-semibold text-pink-700">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              <span>{t('womenOnlyBadge')}</span>
            </span>
          )}
        </div>

        <h1 className="font-heading flex flex-wrap items-center gap-2 text-2xl font-bold leading-snug tracking-tight text-[#0f131a]">
          <span>{displayedOrigin}</span>
          <ArrowRight
            className="h-5 w-5 shrink-0 text-[#0476af] rtl:rotate-180"
            aria-hidden="true"
          />
          <span>{displayedDestination}</span>
        </h1>

        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#5a6272]">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-3 py-1">
            <Ticket className="h-3.5 w-3.5 text-[#0476af]" aria-hidden="true" />
            <span>{t('estFare', { fare: fareText })}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-3 py-1">
            <MapPin className="h-3.5 w-3.5 text-[#0476af]" aria-hidden="true" />
            <span>
              {t.rich('stopsCountRich', {
                count: displayedStopCount,
                numTag: () => <bdi dir="ltr">{displayedStopCount}</bdi>
              })}
            </span>
          </span>
        </div>
      </div>

      {/* =====================================================================
          DARK GLOWING ROUTE HERO CARD (Tablet & Desktop)
         ===================================================================== */}
      <section
        className="relative hidden overflow-hidden rounded-[32px] border border-white/10 p-6 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.45)] sm:block sm:p-10"
        style={{
          background: `radial-gradient(620px 440px at 94% 12%, ${accent.glowRgba}, rgba(4, 118, 175, 0.16) 48%, transparent 74%), #0a0d12`
        }}
      >
        <div className="relative z-10 space-y-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex min-h-[34px] items-center rounded-full px-4 py-1 font-heading text-sm font-extrabold tracking-wide shadow-sm ${accent.badgeBg}`}
            >
              <bdi dir="ltr">{route.code}</bdi>
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold text-white/90 backdrop-blur-md">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: accent.color }}
                aria-hidden="true"
              />
              <span>{categoryLabel}</span>
            </span>

            {route.womenOnly && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-pink-400/35 bg-pink-500/20 px-3 py-1 text-xs font-semibold text-pink-200">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('womenOnlyBadge')}</span>
              </span>
            )}
          </div>

          <h1 className="font-heading flex flex-wrap items-center gap-3 text-2xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
            <span>{displayedOrigin}</span>
            <ArrowRight
              className="h-6 w-6 shrink-0 text-[#7dd3fc] rtl:rotate-180"
              aria-hidden="true"
            />
            <span>{displayedDestination}</span>
          </h1>

          {/* Metric Pills + Actions */}
          <div className="flex flex-col justify-between gap-5 border-t border-white/10 pt-5 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md">
                <Ticket className="h-4 w-4 text-[#7dd3fc]" aria-hidden="true" />
                <span>
                  {t('estFare', { fare: fareText })} ({t('estimated')})
                </span>
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md">
                <MapPin className="h-4 w-4 text-[#7dd3fc]" aria-hidden="true" />
                <span>
                  {t.rich('stopsCountRich', {
                    count: displayedStopCount,
                    numTag: () => <bdi dir="ltr">{displayedStopCount}</bdi>
                  })}
                </span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={`/plan?from=${encodeURIComponent(toStopSlug(displayedOrigin))}&to=${encodeURIComponent(toStopSlug(displayedDestination))}`}
                className="inline-flex min-h-[46px] items-center gap-2.5 rounded-full bg-[#0476af] py-2 pe-2.5 ps-5 text-sm font-semibold text-white shadow-lg shadow-[#0476af]/30 transition-all hover:bg-[#0588c9]"
              >
                <Navigation className="h-4 w-4" aria-hidden="true" />
                <span>{t('planWithRoute')}</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#0476af]">
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                </span>
              </Link>

              <SaveButton
                item={{
                  id: `route:${route.slug}`,
                  type: 'route',
                  slug: route.slug,
                  label: `${route.code} (${route.origin.name} → ${route.destination.name})`
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          2-COLUMN DETAIL LAYOUT: STOP TIMELINE + STICKY SUMMARY SIDEBAR
         ===================================================================== */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Ordered Stop Timeline */}
        <section className="card-clean space-y-6 p-6 sm:p-8 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e0e5eb] pb-4">
            <div className="space-y-1">
              <p className="font-mono-eyebrow text-[#0476af]">{categoryLabel}</p>
              <h2 className="font-heading text-2xl font-bold text-[#0f131a]">
                {t('stopsTimeline')}
              </h2>
            </div>
            <span className="rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-3.5 py-1 text-xs font-semibold text-[#5a6272]">
              {t('stopsCount', { count: slicedStops.length })}
            </span>
          </div>

          <ol className="relative space-y-1.5 ps-8">
            {/* Continuous fleet-colored vertical track */}
            <span
              aria-hidden="true"
              className="absolute bottom-5 start-[11px] top-5 w-[3px] rounded-full opacity-35"
              style={{ backgroundColor: accent.color }}
            />

            {slicedStops.map((stop, idx) => {
              const isStart = idx === 0;
              const isEnd = idx === slicedStops.length - 1;
              const isEdge = isStart || isEnd;
              const numStr = String(idx + 1).padStart(2, '0');

              return (
                <li
                  key={`${stop.stopId}-${stop.order}-${idx}`}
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
                      backgroundColor: isEdge ? accent.color : '#ffffff',
                      borderColor: isEdge ? '#ffffff' : accent.color,
                      boxShadow: isEdge ? `0 0 0 3px ${accent.color}28` : undefined
                    }}
                  />

                  <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                    <span className="font-mono text-[11px] font-semibold text-[#94a3b8]">
                      {numStr}
                    </span>

                    {AREA_PAGES_ENABLED ? (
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
                    ) : (
                      <span
                        className={`text-sm ${
                          isEdge
                            ? 'font-heading text-base font-bold text-[#0f131a]'
                            : 'font-medium text-[#0f131a]'
                        }`}
                      >
                        {stop.name}
                      </span>
                    )}

                    {isSliced && isStart && (
                      <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#0476af]">
                        {t('boardHereBadge')}
                      </span>
                    )}
                    {isSliced && isEnd && !isStart && (
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                        {t('getOffHereBadge')}
                      </span>
                    )}
                  </div>

                  {AREA_PAGES_ENABLED && (
                    <Link
                      href={`/areas/${toStopSlug(stop.name)}`}
                      aria-label={stop.name}
                      className="text-[#94a3b8] opacity-0 transition-all group-hover:text-[#0476af] group-hover:opacity-100"
                    >
                      <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>

          {isSliced && (
            <details className="border-t border-[#e0e5eb] pt-4">
              <summary className="cursor-pointer text-sm font-semibold text-[#0476af] hover:underline">
                {t.rich('showFullRoute', {
                  count: route.stopCount,
                  numTag: () => <bdi dir="ltr">{route.stopCount}</bdi>
                })}
              </summary>
              <ol className="relative mt-4 space-y-1.5 ps-8">
                <span
                  aria-hidden="true"
                  className="absolute bottom-4 start-[11px] top-4 w-[2px] bg-[#e0e5eb]"
                />
                {route.stops.map((stop, idx) => {
                  const isEdge = idx === 0 || idx === route.stops.length - 1;
                  return (
                    <li
                      key={`full-${stop.stopId}-${stop.order}`}
                      className="relative flex items-center gap-2.5 rounded-xl px-3 py-1.5 hover:bg-[#f8fafc]"
                    >
                      <span
                        aria-hidden="true"
                        className="absolute -start-[25px] h-2.5 w-2.5 rounded-full border-2 border-white"
                        style={{ backgroundColor: isEdge ? accent.color : '#94a3b8' }}
                      />
                      <span className="font-mono text-[11px] text-[#94a3b8]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <Link
                        href={`/areas/${toStopSlug(stop.name)}`}
                        className={`text-sm hover:text-[#0476af] hover:underline ${
                          isEdge ? 'font-bold text-[#0f131a]' : 'text-[#0f131a]'
                        }`}
                      >
                        {stop.name}
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </details>
          )}
        </section>

        {/* Right Sticky Summary & Quick Actions Card */}
        <aside className="space-y-5 lg:sticky lg:top-24 lg:col-span-4">
          <div
            className="card-clean space-y-5 p-6"
            style={{
              backgroundImage:
                'radial-gradient(280px 180px at 100% 0%, rgba(4, 118, 175, 0.08), transparent 70%)'
            }}
          >
            <h2 className="font-heading text-lg font-bold text-[#0f131a]">{t('quickSummary')}</h2>

            <dl className="space-y-3.5 text-sm">
              <div className="flex items-start justify-between gap-3 border-b border-[#e0e5eb]/70 pb-3">
                <dt className="text-[#5a6272]">{t('originLabel')}</dt>
                <dd className="text-end font-semibold text-[#0f131a]">{route.origin.name}</dd>
              </div>
              <div className="flex items-start justify-between gap-3 border-b border-[#e0e5eb]/70 pb-3">
                <dt className="text-[#5a6272]">{t('destinationLabel')}</dt>
                <dd className="text-end font-semibold text-[#0f131a]">{route.destination.name}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-[#e0e5eb]/70 pb-3">
                <dt className="text-[#5a6272]">{t('estimated')}</dt>
                <dd className="rounded-full bg-sky-50 px-3 py-0.5 font-bold text-[#0476af]">
                  {t('estFare', { fare: fareText })}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-[#e0e5eb]/70 pb-3">
                <dt className="text-[#5a6272]">{t('stopsTimeline')}</dt>
                <dd className="font-semibold text-[#0f131a]">
                  {t('stopsCount', { count: route.stopCount })}
                </dd>
              </div>
              <div
                className={`flex items-start justify-between gap-3 ${
                  communityDisplay.fare ? 'border-b border-[#e0e5eb]/70 pb-3' : ''
                }`}
              >
                <dt className="text-[#5a6272]">{tReports('statusLabel')}</dt>
                <dd
                  className={`text-end text-xs font-semibold ${
                    communityDisplay.status.state === 'confirmed'
                      ? 'text-emerald-700'
                      : communityDisplay.status.state === 'changed'
                        ? 'text-amber-800'
                        : 'text-[#5a6272]'
                  }`}
                >
                  {communityDisplay.status.state === 'confirmed'
                    ? communityDisplay.status.daysAgo === 0
                      ? tReports('statusConfirmedToday')
                      : communityDisplay.status.daysAgo === 1
                        ? tReports('statusConfirmedOneDay')
                        : tReports('statusConfirmedDays', {
                            days: communityDisplay.status.daysAgo
                          })
                    : communityDisplay.status.state === 'changed'
                      ? tReports('statusChanged')
                      : tReports('statusUnconfirmed')}
                </dd>
              </div>
              {communityDisplay.fare && (
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-[#5a6272]">{tReports('reportedFareLabel')}</dt>
                  <dd className="text-end text-xs font-semibold text-[#0476af]">
                    {communityDisplay.fare.mode === 'single'
                      ? tReports('reportedFareSingle', {
                          amount: communityDisplay.fare.amount
                        })
                      : tReports('reportedFareRange', {
                          min: communityDisplay.fare.min,
                          max: communityDisplay.fare.max
                        })}
                  </dd>
                </div>
              )}
            </dl>

            <div className="space-y-2.5 pt-1">
              <Link
                href={`/plan?from=${encodeURIComponent(toStopSlug(route.origin.name))}`}
                className="flex min-h-[42px] w-full items-center justify-between rounded-full border border-[#e0e5eb] bg-white px-4 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af]/40 hover:text-[#0476af]"
              >
                <span>{t('planFromOrigin')}</span>
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              </Link>
              <Link
                href={`/plan?from=${encodeURIComponent(toStopSlug(route.destination.name))}`}
                className="flex min-h-[42px] w-full items-center justify-between rounded-full border border-[#e0e5eb] bg-white px-4 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af]/40 hover:text-[#0476af]"
              >
                <span>{t('planFromDestination')}</span>
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Disclaimer & Report Box */}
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

      {/* Community Route Status & Fare Reports */}
      <RouteCommunityReports routeSlug={route.slug} summary={communitySummary} />

      {/* Interactive Map Section (only for Red Bus, Pink Bus, EV, Double Decker & BRT) */}
      {routeMapData && (
        <RouteDetailMap
          data={routeMapData}
          categoryLabel={categoryLabel}
          stopsLabel={t('stopsCount', { count: slicedStops.length })}
        />
      )}
    </div>
  );
}
