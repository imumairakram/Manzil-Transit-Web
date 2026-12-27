import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowRight, Bus, Layers, MapPin, ShieldCheck } from 'lucide-react';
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

  const PAGE_SIZE = 24;

  const [catRes, routesRes, stopRes] = await Promise.all([
    getCategories(lang),
    getRoutes({ category, maxFare, womenOnly: womenOnly || undefined, sort, page, limit: PAGE_SIZE }),
    getStopsSummary(lang)
  ]);

  // Fetch all pages using the same safe PAGE_SIZE (24) so all 77 routes are always loaded for cross-page search & sorting
  let combinedAllRoutes = routesRes?.routes ?? [];
  const apiTotalPages = routesRes?.totalPages ?? 1;
  if (routesRes && apiTotalPages > 1) {
    const otherPages = Array.from({ length: apiTotalPages }, (_, i) => i + 1).filter(
      (p) => p !== page
    );
    const otherResults = await Promise.all(
      otherPages.map((p) =>
        getRoutes({
          category,
          maxFare,
          womenOnly: womenOnly || undefined,
          sort,
          page: p,
          limit: PAGE_SIZE
        })
      )
    );
    const seenIds = new Set(combinedAllRoutes.map((r) => r._id));
    for (const res of otherResults) {
      for (const r of res?.routes ?? []) {
        if (!seenIds.has(r._id)) {
          seenIds.add(r._id);
          combinedAllRoutes = [...combinedAllRoutes, r];
        }
      }
    }
  }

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

  const allMatchingRoutes = sortRoutes(
    combinedAllRoutes.length > 0 ? combinedAllRoutes : rawRoutes
  );
  const routes =
    sort === 'code' && allMatchingRoutes.length >= (routesRes?.total ?? 0)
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
  const totalPages = routesRes?.totalPages ?? Math.max(1, Math.ceil(totalRoutes / PAGE_SIZE));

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

  const FLEET_DOT: Record<string, string> = {
    red_bus: '#dc2626',
    ev_bus: '#059669',
    pink_bus: '#db2777',
    brt: '#0284c7',
    double_decker: '#7c3aed',
    mini_bus: '#d97706',
    coach: '#4f46e5',
    other: '#475569'
  };

  return (
    <div style={{ backgroundColor: '#f7f9fc' }}>
      {/* =====================================================================
          SECTION 1: LIGHT SPLIT HERO BAND (Matches Home & Plan Trip)
         ===================================================================== */}
      <section
        className="overflow-x-clip py-6 sm:py-8 lg:py-10"
        style={{
          backgroundColor: '#f7f9fc',
          borderBottom: '1px solid #e6ebf1'
        }}
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-10">
            {/* Left Bold Headline, Subtitle & 4 Uniform White Pills */}
            <div className="min-w-0 space-y-4 text-start sm:space-y-5">
              <span
                className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em]"
                style={{
                  backgroundColor: '#e8f5fd',
                  border: '1px solid #bae6fd',
                  color: '#0369a1'
                }}
              >
                <Bus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t('eyebrow')}</span>
              </span>

              <h1
                className="font-jakarta max-w-xl font-extrabold text-[#0f131a]"
                style={{
                  fontSize: 'clamp(2rem, 3.8vw, 3.2rem)',
                  lineHeight: 1.07,
                  letterSpacing: '-0.032em'
                }}
              >
                <span className="block">{t('heroLine1')}</span>
                <span className="relative inline-block pb-1.5 text-[#0476af]">
                  <span>{t('heroLine2')}</span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 280 18"
                    fill="none"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute -bottom-0.5 start-0 h-2.5 w-[74%] sm:h-3"
                  >
                    <path
                      d="M3 10C75 3.5 180 2 277 7.5"
                      stroke="#0476af"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M28 15C95 10.5 170 9.5 235 12"
                      stroke="#38bdf8"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>

              <p
                className="hidden max-w-xl text-[#5a6272] sm:block"
                style={{ fontSize: 'clamp(0.95rem, 1.45vw, 1.1rem)', lineHeight: 1.6 }}
              >
                {t('subtitle')}
              </p>

              {/* 4 Uniform Plain White Metric Pills (Tablet & Desktop) */}
              <div className="hidden flex-wrap items-center gap-2 pt-0.5 sm:flex sm:gap-2.5">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#0f131a] sm:text-[13px]"
                  style={{ minHeight: '36px', border: '1px solid #e0e5eb' }}
                >
                  <Bus className="h-3.5 w-3.5 shrink-0 text-[#0f131a]" aria-hidden="true" />
                  <span>
                    {totalRoutes} {tHome('statsRoutes')}
                  </span>
                </span>
                <span
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#0f131a] sm:text-[13px]"
                  style={{ minHeight: '36px', border: '1px solid #e0e5eb' }}
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0f131a]" aria-hidden="true" />
                  <span>
                    {totalStops} {tHome('statsStops')}
                  </span>
                </span>
                <span
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#0f131a] sm:text-[13px]"
                  style={{ minHeight: '36px', border: '1px solid #e0e5eb' }}
                >
                  <Layers className="h-3.5 w-3.5 shrink-0 text-[#0f131a]" aria-hidden="true" />
                  <span>
                    {totalFleets} {t('fleetsCount')}
                  </span>
                </span>
                <span
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#0f131a] sm:text-[13px]"
                  style={{ minHeight: '36px', border: '1px solid #e0e5eb' }}
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#0f131a]" aria-hidden="true" />
                  <span>{t('womenOnly')}</span>
                </span>
              </div>
            </div>

            {/* Right Clean Fleet Directory Summary Card */}
            <div
              className="hidden rounded-[28px] bg-white p-6 lg:block"
              style={{
                border: '1px solid #e6ebf1',
                boxShadow: '0 24px 64px -22px rgba(15, 19, 26, 0.1)'
              }}
            >
              <div className="mb-4 flex items-center justify-between border-b border-[#e8edf3] pb-3">
                <span className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[#5a6272]">
                  {t('allCategories')}
                </span>
                <span className="font-mono text-[11px] font-extrabold text-[#0476af]">
                  {totalRoutes} {tHome('statsRoutes')}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {categories.map((cat) => {
                  const isActive = category === cat.key;
                  return (
                    <Link
                      key={cat.key}
                      href={`/routes?category=${encodeURIComponent(cat.key)}`}
                      className={`flex min-h-[44px] items-center justify-between gap-2 rounded-2xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                        isActive
                          ? 'border-[#0476af] bg-[#0476af] text-white'
                          : 'border-[#e6ebf1] bg-[#f8fafc] text-[#0f131a] hover:border-[#0476af]/45 hover:bg-white'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{
                            backgroundColor: isActive
                              ? '#ffffff'
                              : FLEET_DOT[cat.key] || FLEET_DOT.other
                          }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{cat.displayName || cat.name}</span>
                      </span>
                      <span
                        className={`shrink-0 font-mono text-[11px] font-bold ${
                          isActive ? 'text-white/85' : 'text-[#5a6272]'
                        }`}
                      >
                        {cat.routeCount}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: SEARCH COMMAND DOCK & ROUTE CARDS GRID
         ===================================================================== */}
      <div className="mx-auto max-w-[1280px] space-y-8 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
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
          currentPage={page}
          totalPages={totalPages}
          pageHrefs={pageNumbers.map((num) => ({ page: num, href: buildPageHref(num) }))}
        />

        {/* Clean Cross-Navigation Callout to Areas & Stops */}
        <div
          className="flex flex-col items-start justify-between gap-4 rounded-[24px] bg-white px-6 py-5 sm:flex-row sm:items-center"
          style={{
            border: '1px solid #e6ebf1',
            boxShadow: '0 14px 36px -24px rgba(15, 19, 26, 0.12)'
          }}
        >
          <div className="flex items-center gap-3.5">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#e8f5fd] text-[#0476af]">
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
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full bg-[#0476af] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#03608f] sm:text-sm"
          >
            <span>{tHome('intentAreasAction')}</span>
            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
