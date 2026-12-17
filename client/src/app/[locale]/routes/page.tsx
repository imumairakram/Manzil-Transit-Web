import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowLeft, ArrowRight, Bus, Layers, MapPin, ShieldCheck } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { getCategories, getRoutes, getStopsSummary } from '@/lib/api';
import { networkStatsFallback } from '@/lib/site';
import { RoutesExplorer } from '@/components/routes/RoutesExplorer';

export const revalidate = 60;

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const t = await getTranslations({ locale, namespace: 'routes' });

  return {
    title: `${t('title')} — Manzil منزل`,
    description: t('subtitle'),
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/routes` : `${siteUrl}/routes`,
      languages: {
        en: `${siteUrl}/routes`,
        ur: `${siteUrl}/ur/routes`
      }
    },
    openGraph: {
      title: `${t('title')} — Manzil منزل`,
      description: t('subtitle')
    }
  };
}

export default async function RoutesPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);

  const lang = locale === 'ur' ? 'ur' : 'en';
  const t = await getTranslations('routes');
  const tHome = await getTranslations('home');

  const category = typeof sp.category === 'string' ? sp.category : undefined;
  const maxFare =
    typeof sp.maxFare === 'string' && !Number.isNaN(Number(sp.maxFare))
      ? Number(sp.maxFare)
      : undefined;
  const womenOnly = sp.womenOnly === 'true';
  const sort = sp.sort === 'fare' || sp.sort === 'stops' ? sp.sort : 'code';
  const page = typeof sp.page === 'string' && Number(sp.page) > 0 ? Number(sp.page) : 1;

  const [catRes, routesRes, allRoutesRes, stopRes] = await Promise.all([
    getCategories(lang),
    getRoutes({ category, maxFare, womenOnly: womenOnly || undefined, sort, page, limit: 24 }),
    getRoutes({ category, maxFare, womenOnly: womenOnly || undefined, sort, page: 1, limit: 100 }),
    getStopsSummary(lang)
  ]);

  const categories = (catRes?.categories ?? []).filter((c) => (c.routeCount || 0) > 0);

  const minFareBound = categories.length
    ? Math.min(...categories.map((c) => c.fareRange?.min ?? 30))
    : 30;
  const maxFareBound = categories.length
    ? Math.max(...categories.map((c) => c.fareRange?.max ?? 150))
    : 150;

  const rawRoutes = routesRes?.routes ?? [];

  const compareRouteCodes = (a: (typeof rawRoutes)[number], b: (typeof rawRoutes)[number]) => {
    const codeA = a.code.trim();
    const codeB = b.code.trim();
    const numA = codeA.match(/^(\d+)/);
    const numB = codeB.match(/^(\d+)/);

    if (numA && !numB) return -1;
    if (!numA && numB) return 1;
    if (numA && numB) {
      const diff = Number(numA[1]) - Number(numB[1]);
      if (diff !== 0) return diff;
    }

    return codeA.localeCompare(codeB, 'en', { numeric: true, sensitivity: 'base' });
  };

  const sortRoutes = (list: typeof rawRoutes) =>
    sort === 'code' ? [...list].sort(compareRouteCodes) : list;

  const allMatchingRoutes = sortRoutes(allRoutesRes?.routes ?? rawRoutes);
  const PAGE_SIZE = 24;
  const routes =
    sort === 'code' && allRoutesRes?.routes && allRoutesRes.routes.length > 0
      ? allMatchingRoutes.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
      : sortRoutes(rawRoutes);

  const isUnfiltered = !category && maxFare === undefined && !womenOnly;
  const routesFromCategories = categories.reduce((sum, c) => sum + (c.routeCount || 0), 0);
  const totalRoutes =
    routesRes?.total ??
    (routesFromCategories > 0
      ? routesFromCategories
      : isUnfiltered
        ? networkStatsFallback.activeRoutes
        : 0);
  const totalFleets = categories.length || networkStatsFallback.busServices;
  const totalStops = stopRes?.count ?? networkStatsFallback.mappedStops;
  const totalPages = routesRes?.totalPages ?? 1;

  function buildPageHref(targetPage: number) {
    const qs = new URLSearchParams({
      ...(category ? { category } : {}),
      ...(maxFare ? { maxFare: String(maxFare) } : {}),
      ...(womenOnly ? { womenOnly: 'true' } : {}),
      ...(sort !== 'code' ? { sort } : {}),
      page: String(targetPage)
    }).toString();
    return `/routes?${qs}`;
  }

  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);

  return (
    <div className="mx-auto max-w-[1280px] space-y-8 px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
      {/* =====================================================================
          SECTION 1: MOBILE-ONLY COMPACT TITLE + DESKTOP DARK HERO BANNER
         ===================================================================== */}
      <div className="relative">
        {/* Clean Mobile-Only Header Above Search Dock */}
        <div className="mb-4 space-y-1 px-1 md:hidden">
          <p className="font-mono-eyebrow inline-flex items-center gap-1.5 text-[11px] text-[#0476af]">
            <Bus className="h-3 w-3" aria-hidden="true" />
            <span>{t('eyebrow')}</span>
          </p>
          <h2 className="font-jakarta text-2xl font-bold tracking-tight text-[#0f131a]">
            {t('title')}
          </h2>
        </div>

        {/* Desktop & Tablet Dark Atmospheric Hero Banner */}
        <section
          className="relative hidden overflow-hidden rounded-[32px] border border-white/10 px-10 pb-24 pt-12 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.45)] md:block lg:px-14"
          style={{
            background:
              'radial-gradient(640px 440px at 92% 14%, rgba(4, 118, 175, 0.52), rgba(4, 118, 175, 0.14) 50%, transparent 74%), radial-gradient(460px 320px at 12% 95%, rgba(14, 165, 233, 0.16), transparent 65%), #0a0d12'
          }}
        >
          {/* Subtle Giant Outlined Watermark */}
          <div
            aria-hidden="true"
            dir="ltr"
            className="font-heading text-stroke-dark pointer-events-none absolute end-10 top-8 hidden select-none pe-4 text-[88px] font-black italic leading-none opacity-40 lg:block xl:text-[108px]"
          >
            Routes
          </div>

          <div className="relative z-10 flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <div className="max-w-2xl space-y-4">
              <p className="font-mono-eyebrow inline-flex items-center gap-2 text-[#38bdf8]">
                <Bus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('eyebrow')}</span>
              </p>

              <h1 className="font-jakarta text-3xl font-bold leading-[1.1] tracking-tight sm:text-4xl lg:text-5xl">
                <span className="block text-white">{t('heroLine1')}</span>
                <span className="block text-[#7dd3fc]">{t('heroLine2')}</span>
              </h1>

              <p className="max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
                {t('subtitle')}
              </p>

              {/* Feature & Live Metric Pills (Hidden on small phones to keep hero crisp) */}
              <div className="hidden flex-wrap items-center gap-2 pt-1 sm:flex">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md">
                  <Bus className="h-3.5 w-3.5 text-[#7dd3fc]" aria-hidden="true" />
                  <span>
                    {totalRoutes} {tHome('statsRoutes')}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md">
                  <MapPin className="h-3.5 w-3.5 text-[#7dd3fc]" aria-hidden="true" />
                  <span>
                    {totalStops} {tHome('statsStops')}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md">
                  <Layers className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                  <span>
                    {totalFleets} {t('fleetsCount')}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-pink-400/30 bg-pink-500/15 px-3.5 py-1.5 text-xs font-medium text-pink-200 backdrop-blur-md">
                  <ShieldCheck className="h-3.5 w-3.5 text-pink-300" aria-hidden="true" />
                  <span>{t('womenOnly')}</span>
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Floating Search & Fleet Command Dock + Grid/List Explorer (Overlaps dark hero on md+ only) */}
        <div className="relative z-20 mx-auto md:-mt-12 md:px-6 lg:px-8">
          <RoutesExplorer
            routes={routes}
            allRoutes={allMatchingRoutes}
            hasError={!routesRes}
            totalRoutes={totalRoutes}
            categories={categories}
            minFareBound={minFareBound}
            maxFareBound={maxFareBound}
            currentCategory={category}
            currentMaxFare={maxFare}
            currentWomenOnly={womenOnly}
            currentSort={sort}
          />
        </div>
      </div>

      {/* =====================================================================
          NUMBERED PILL PAGINATION + AREAS SHORTCUT BAR
         ===================================================================== */}
      {routesRes && routes.length > 0 && totalPages > 1 && (
        <div className="flex flex-col items-center justify-between gap-4 border-t border-[#e0e5eb] pt-6 sm:flex-row">
          <span className="font-mono-eyebrow text-[11px] text-[#5a6272]">
            {t('pageOf', { page, total: totalPages })}
          </span>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {page > 1 && (
              <Link
                href={buildPageHref(page - 1)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#e0e5eb] bg-white px-4 py-1.5 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af] hover:text-[#0476af] sm:text-sm"
              >
                <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                <span>{t('prevPage')}</span>
              </Link>
            )}

            <div className="flex items-center gap-1.5">
              {pageNumbers.map((num) => (
                <Link
                  key={num}
                  href={buildPageHref(num)}
                  aria-current={num === page ? 'page' : undefined}
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold transition-all sm:text-sm ${
                    num === page
                      ? 'bg-[#0476af] text-white shadow-sm shadow-[#0476af]/30'
                      : 'border border-[#e0e5eb] bg-white text-[#5a6272] hover:border-[#0476af]/50 hover:text-[#0476af]'
                  }`}
                >
                  {num}
                </Link>
              ))}
            </div>

            {page < totalPages && (
              <Link
                href={buildPageHref(page + 1)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#0476af] px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#03608f] sm:text-sm"
              >
                <span>{t('nextPage')}</span>
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Subtle Bottom Cross-Navigation Banner to Areas & Stops */}
      <div className="flex flex-col items-start justify-between gap-4 rounded-[24px] border border-[#e0e5eb] bg-[#f8fafc] px-6 py-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-[#0476af]">
            <MapPin className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="font-heading text-sm font-bold text-[#0f131a] sm:text-base">
              {tHome('intentAreasTitle')}
            </p>
            <p className="text-xs text-[#5a6272] sm:text-sm">{tHome('intentAreasDesc')}</p>
          </div>
        </div>
        <Link
          href="/areas"
          className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-full border border-[#e0e5eb] bg-white px-5 py-2 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af] hover:text-[#0476af] sm:text-sm"
        >
          <span>{tHome('intentAreasAction')}</span>
          <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
