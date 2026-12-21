import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowLeft, ArrowRight, Bus, MapPin, Navigation } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { getCategories, getStopBySlug, getTopStopSlugs } from '@/lib/api';
import { RouteCard } from '@/components/routes/RouteCard';
import type { RouteItem } from '@/types/transit';

export const revalidate = 60;
export const dynamicParams = true;

export async function generateStaticParams() {
  const slugs = await getTopStopSlugs(100);
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const lang = locale === 'ur' ? 'ur' : 'en';
  const stop = await getStopBySlug(slug, lang);

  if (!stop) {
    return { title: 'Area Not Found — Manzil منزل' };
  }

  const name = stop.displayName || stop.name;
  const title = `${name} Bus Routes — Manzil منزل`;
  const description = `${stop.routeCount} bus routes pass through ${name} in Karachi.`;

  return {
    title,
    description,
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/areas/${slug}` : `${siteUrl}/areas/${slug}`,
      languages: {
        en: `${siteUrl}/areas/${slug}`,
        ur: `${siteUrl}/ur/areas/${slug}`
      }
    },
    openGraph: { title, description }
  };
}

export default async function AreaDetailPage({
  params
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const lang = locale === 'ur' ? 'ur' : 'en';

  const [stop, catRes, tAreas, tRoutes] = await Promise.all([
    getStopBySlug(slug, lang),
    getCategories(lang),
    getTranslations('areas'),
    getTranslations('routes')
  ]);

  if (!stop) {
    notFound();
  }

  const catMap = new Map((catRes?.categories ?? []).map((c) => [c.key, c.displayName || c.name]));
  const displayName = stop.displayName || stop.name;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: siteUrl },
      { '@type': 'ListItem', position: 2, name: 'Areas', item: `${siteUrl}/areas` },
      { '@type': 'ListItem', position: 3, name: displayName, item: `${siteUrl}/areas/${stop.slug}` }
    ]
  };

  return (
    <div className="mx-auto max-w-[1280px] space-y-5 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-8 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Back Pill (+ Mobile route count pill on opposite edge) */}
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/areas"
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#e0e5eb] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af]/40 hover:text-[#0476af] sm:min-h-[40px] sm:gap-2 sm:px-4 sm:py-2"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
          <span>{tAreas('backToAreas')}</span>
        </Link>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#dbe3ec] bg-sky-50/70 px-3 py-1.5 text-xs font-bold text-[#0476af] sm:hidden">
          <Bus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{tRoutes('routesCount', { count: (stop.routes || []).length })}</span>
        </span>
      </div>

      {/* =====================================================================
          MOBILE-ONLY COMPACT AREA TITLE CARD (Clean, zero duplicate headings)
         ===================================================================== */}
      <div
        className="rounded-2xl border border-[#e0e5eb] bg-[#f8fafc] px-4 py-3.5 sm:hidden"
        style={{
          backgroundImage:
            'radial-gradient(240px 120px at 100% 0%, rgba(4, 118, 175, 0.1), transparent 72%)'
        }}
      >
        <p className="font-mono-eyebrow inline-flex items-center gap-1.5 text-[10px] text-[#0476af]">
          <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{tAreas('stopHubEyebrow')}</span>
        </p>

        <h1 className="mt-1 font-heading text-2xl font-bold leading-tight tracking-tight text-[#0f131a]">
          {displayName}
        </h1>

        <p className="mt-1 text-xs font-medium text-[#5a6272]">
          {tAreas('routesPassThrough', { count: stop.routeCount })}
        </p>

        {stop.aliases && stop.aliases.length > 0 && (
          <p className="mt-1.5 text-[11px] text-[#5a6272]">
            <span className="font-semibold text-[#0f131a]">{tAreas('aliases')}:</span>{' '}
            {stop.aliases.join(', ')}
          </p>
        )}
      </div>

      {/* =====================================================================
          DARK GLOWING STOP HUB HERO CARD (Tablet & Desktop)
         ===================================================================== */}
      <section
        className="relative hidden overflow-hidden rounded-[32px] border border-white/10 p-6 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.45)] sm:block sm:p-10"
        style={{
          background:
            'radial-gradient(620px 440px at 94% 12%, rgba(4, 118, 175, 0.5), rgba(4, 118, 175, 0.14) 48%, transparent 74%), radial-gradient(460px 320px at 100% 100%, rgba(14, 165, 233, 0.16), transparent 65%), #0a0d12'
        }}
      >
        <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="space-y-4">
            <p className="font-mono-eyebrow inline-flex items-center gap-2 text-[#38bdf8]">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tAreas('stopHubEyebrow')}</span>
            </p>

            <h1 className="font-heading text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl lg:text-4xl">
              {displayName}
            </h1>

            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
                <Bus className="h-3.5 w-3.5 text-[#7dd3fc]" aria-hidden="true" />
                <span>{tAreas('routesPassThrough', { count: stop.routeCount })}</span>
              </span>

              {stop.aliases && stop.aliases.length > 0 && (
                <span className="rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs text-white/75">
                  {tAreas('aliases')}: {stop.aliases.join(', ')}
                </span>
              )}
            </div>
          </div>

          {/* Dual Pill CTAs */}
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={`/plan?from=${encodeURIComponent(stop.slug)}`}
              className="inline-flex min-h-[48px] items-center gap-2.5 rounded-full bg-[#0476af] py-2 pe-2.5 ps-5 text-sm font-semibold text-white shadow-lg shadow-[#0476af]/30 transition-all hover:bg-[#0588c9]"
            >
              <Navigation className="h-4 w-4" aria-hidden="true" />
              <span>{tAreas('planFrom')}</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#0476af]">
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              </span>
            </Link>

            <Link
              href={`/plan?to=${encodeURIComponent(stop.slug)}`}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/20"
            >
              <span>{tAreas('planTo')}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* =====================================================================
          CONNECTING ROUTES GRID (Upgraded RouteCards)
         ===================================================================== */}
      <section className="space-y-4 sm:space-y-5">
        <div className="hidden flex-wrap items-end justify-between gap-3 sm:flex">
          <div className="space-y-1">
            <p className="font-mono-eyebrow text-[#0476af]">
              {tAreas('connectingRoutesEyebrow')}
            </p>
            <h2 className="font-heading text-2xl font-bold tracking-tight text-[#0f131a]">
              {tAreas('connectingRoutesTitle')}
            </h2>
          </div>

          <span className="rounded-full border border-[#e0e5eb] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#5a6272]">
            {tRoutes('routesCount', { count: (stop.routes || []).length })}
          </span>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[...(stop.routes || [])]
            .sort((a, b) =>
              a.code.localeCompare(b.code, 'en', { numeric: true, sensitivity: 'base' })
            )
            .map((r) => {
            const fareText =
              r.fare.min === r.fare.max ? `${r.fare.min}` : `${r.fare.min}–${r.fare.max}`;
            const routeObj: RouteItem = {
              ...r,
              routeId: 0,
              stops: [],
              isBidirectional: true,
              isActive: true
            };
            return (
              <RouteCard
                key={r._id}
                route={routeObj}
                categoryLabel={catMap.get(r.category) || r.categoryName}
                estFareLabel={tRoutes('estFare', { fare: fareText })}
                stopsLabel={tRoutes('stopsCount', { count: r.stopCount })}
                womenOnlyLabel={tRoutes('womenOnlyBadge')}
              />
            );
          })}
        </div>
      </section>
    </div>
  );
}
