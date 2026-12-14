import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowLeft, ArrowRight, Bus, Compass } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { getCategories, getRoutes } from '@/lib/api';
import { networkStatsFallback } from '@/lib/site';
import { RouteCard } from '@/components/routes/RouteCard';
import { RouteFilters } from '@/components/routes/RouteFilters';
import { GlobalSearch } from '@/components/search/GlobalSearch';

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

  const [catRes, routesRes] = await Promise.all([
    getCategories(lang),
    getRoutes({ category, maxFare, womenOnly: womenOnly || undefined, sort, page, limit: 24 })
  ]);

  const categories = (catRes?.categories ?? []).filter((c) => (c.routeCount || 0) > 0);
  const catMap = new Map(categories.map((c) => [c.key, c.displayName || c.name]));

  const minFareBound = categories.length
    ? Math.min(...categories.map((c) => c.fareRange?.min ?? 30))
    : 30;
  const maxFareBound = categories.length
    ? Math.max(...categories.map((c) => c.fareRange?.max ?? 150))
    : 150;

  const rawRoutes = routesRes?.routes ?? [];
  const routes =
    sort === 'code'
      ? [...rawRoutes].sort((a, b) =>
          a.code.localeCompare(b.code, 'en', { numeric: true, sensitivity: 'base' })
        )
      : rawRoutes;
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

  return (
    <div className="mx-auto max-w-[1280px] space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* =====================================================================
          DARK GLOWING DIRECTORY HERO BANNER (Home / CloudLabWeb Style)
         ===================================================================== */}
      <section
        className="relative overflow-hidden rounded-[32px] border border-white/10 px-6 py-10 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.45)] sm:px-10 sm:py-12 lg:px-14"
        style={{
          background:
            'radial-gradient(620px 440px at 94% 12%, rgba(4, 118, 175, 0.5), rgba(4, 118, 175, 0.14) 48%, transparent 74%), radial-gradient(460px 320px at 100% 100%, rgba(14, 165, 233, 0.16), transparent 65%), #0a0d12'
        }}
      >
        <div className="relative z-10 flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-4">
            <p className="font-mono-eyebrow inline-flex items-center gap-2 text-[#38bdf8]">
              <Bus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('eyebrow')}</span>
            </p>

            <h1 className="font-heading text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl lg:text-4xl">
              {t('title')}
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
              {t('subtitle')}
            </p>

            {/* Quick Search Bar + Plan CTA */}
            <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center">
              <div className="flex-1 rounded-2xl border border-white/15 bg-white/10 p-1 backdrop-blur-md">
                <GlobalSearch placeholder={tHome('searchPlaceholder')} />
              </div>

              <Link
                href="/plan"
                className="inline-flex min-h-[52px] shrink-0 items-center justify-center gap-2.5 rounded-full bg-[#0476af] py-2 pe-2.5 ps-5 text-sm font-semibold text-white shadow-lg shadow-[#0476af]/30 transition-all hover:bg-[#0588c9]"
              >
                <span>{tHome('heroCtaPrimary')}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#0476af]">
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                </span>
              </Link>
            </div>
          </div>

          {/* Right Live Stats Dark Glass Pills */}
          <div className="grid shrink-0 grid-cols-2 gap-3 sm:gap-4 lg:w-[270px]">
            <div className="rounded-2xl border border-white/15 bg-white/10 px-5 py-4 text-center backdrop-blur-md">
              <div className="font-heading text-3xl font-bold text-[#7dd3fc]">{totalRoutes}</div>
              <div className="mt-1 text-xs font-medium text-white/70">{t('routesFound')}</div>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 px-5 py-4 text-center backdrop-blur-md">
              <div className="font-heading text-3xl font-bold text-[#7dd3fc]">
                {totalFleets}
              </div>
              <div className="mt-1 text-xs font-medium text-white/70">{t('fleetsCount')}</div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          MODERN FLEET PILLS & HORIZONTAL FILTER TOOLBAR
         ===================================================================== */}
      <RouteFilters
        categories={categories}
        minFareBound={minFareBound}
        maxFareBound={maxFareBound}
        currentCategory={category}
        currentMaxFare={maxFare}
        currentWomenOnly={womenOnly}
        currentSort={sort}
      />

      {/* =====================================================================
          FULL-WIDTH 3-COLUMN ROUTE CARDS GRID
         ===================================================================== */}
      {!routesRes ? (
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
            <Link
              href="/routes"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#e0e5eb] bg-white px-6 text-sm font-semibold text-[#0f131a] transition-colors hover:border-[#0476af] hover:text-[#0476af]"
            >
              {t('clearFilters')}
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {routes.map((r) => {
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

          {/* Clean Pill Pagination Bar */}
          {totalPages > 1 && (
            <div className="flex flex-col items-center justify-between gap-4 border-t border-[#e0e5eb] pt-6 sm:flex-row">
              <span className="font-mono-eyebrow text-[11px] text-[#5a6272]">
                {t('pageOf', { page, total: totalPages })}
              </span>
              <div className="flex items-center gap-2.5">
                {page > 1 && (
                  <Link
                    href={buildPageHref(page - 1)}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-[#e0e5eb] bg-white px-5 py-2 text-sm font-semibold text-[#0f131a] transition-colors hover:border-[#0476af] hover:text-[#0476af]"
                  >
                    <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                    <span>{t('prevPage')}</span>
                  </Link>
                )}
                {page < totalPages && (
                  <Link
                    href={buildPageHref(page + 1)}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#0476af] px-5 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#03608f]"
                  >
                    <span>{t('nextPage')}</span>
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
