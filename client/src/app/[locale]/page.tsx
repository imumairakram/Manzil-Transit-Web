import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  ArrowRight,
  Bus,
  Compass,
  MapPin
} from 'lucide-react';
import { Link } from '@/i18n/routing';
import { getCategories, getRoutesSummary, getStopsSummary } from '@/lib/api';
import { networkStatsFallback } from '@/lib/site';
import { HomePlannerTeaser } from '@/components/home/HomePlannerTeaser';
import { HeroRouteTicker } from '@/components/home/HeroRouteTicker';
import { HeroVideo } from '@/components/home/HeroVideo';
import { AppLaunchBanner } from '@/components/home/AppLaunchBanner';
import {
  ServicesCarousel,
  type ServiceCarouselItem
} from '@/components/home/ServicesCarousel';
import type { Category, CategoryGroup } from '@/types/transit';

export const revalidate = 60;

const GROUP_ORDER: CategoryGroup[] = [
  'red',
  'ev',
  'pink',
  'brt',
  'double_decker',
  'local',
  'other'
];

const GROUP_DESCRIPTIONS: Record<CategoryGroup, { en: string; ur: string }> = {
  red: {
    en: 'Air-conditioned Peoples Bus Service linking major residential and commercial corridors.',
    ur: 'شہر کے اہم رہائشی اور تجارتی علاقوں کو جوڑنے والی ایئر کنڈیشنڈ پیپلز بس سروس۔'
  },
  ev: {
    en: 'Eco-friendly electric buses operating across key airport, DHA, and city routes.',
    ur: 'ائیرپورٹ، ڈی ایچ اے اور شہر کے اہم روٹس پر چلنے والی ماحول دوست الیکٹرک بسیں۔'
  },
  pink: {
    en: 'Dedicated women-only bus fleet offering safe, comfortable daily commuting.',
    ur: 'خواتین کے محفوظ اور آرام دہ روزمرہ سفر کے لیے مخصوص پنک بس سروس۔'
  },
  brt: {
    en: 'Signal-free rapid transit corridors including Green Line and Orange Line BRT.',
    ur: 'گرین لائن اور اورنج لائن بی آر ٹی سمیت تیز رفتار سگنل فری ٹرانزٹ سروس۔'
  },
  double_decker: {
    en: 'High-capacity scenic double-decker buses on flagship city boulevards.',
    ur: 'شہر کی مرکزی شاہراہوں پر چلنے والی کشادہ ڈبل ڈیکر بسیں۔'
  },
  local: {
    en: 'Extensive network of mini buses and coaches reaching inner neighborhoods.',
    ur: 'کراچی کے اندرونی محلوں اور علاقوں تک رسائی دینے والا منی بس اور کوچ نیٹ ورک۔'
  },
  other: {
    en: 'Express routes and specialized commuter services across Karachi.',
    ur: 'کراچی بھر میں چلنے والے ایکسپریس اور دیگر مسافر روٹس۔'
  }
};

const FALLBACK_STOPS = [
  { name: 'NIPA Chorangi', slug: 'nipa-chorangi' },
  { name: 'Tower', slug: 'tower' },
  { name: 'Saddar', slug: 'saddar' },
  { name: 'Numaish', slug: 'numaish' },
  { name: 'Gulshan Chorangi', slug: 'gulshan-chorangi' },
  { name: 'Sohrab Goth', slug: 'sohrab-goth' },
  { name: 'Clifton', slug: 'clifton' },
  { name: 'Malir Halt', slug: 'malir-halt' },
  { name: 'Korangi Crossing', slug: 'korangi-crossing' },
  { name: 'Nazimabad No. 7', slug: 'nazimabad-no-7' },
  { name: 'Nursery', slug: 'nursery' },
  { name: 'Teen Talwar', slug: 'teen-talwar' },
  { name: 'Model Colony', slug: 'model-colony' },
  { name: 'Jauhar Mor', slug: 'jauhar-mor' }
];

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const t = await getTranslations({ locale, namespace: 'home' });

  return {
    title: `Manzil منزل — ${t('heroTitle')}`,
    description: t('heroSubtitle'),
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur` : siteUrl,
      languages: {
        en: siteUrl,
        ur: `${siteUrl}/ur`
      }
    }
  };
}

export default async function HomePage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const lang = locale === 'ur' ? 'ur' : 'en';
  const t = await getTranslations('home');
  const tGroups = await getTranslations('groups');

  const [catRes, routeRes, stopRes] = await Promise.all([
    getCategories(lang),
    getRoutesSummary(),
    getStopsSummary(lang)
  ]);

  const apiDown = !catRes && !routeRes && !stopRes;
  const categories = (catRes?.categories ?? []).filter((c) => (c.routeCount || 0) > 0);
  const totalRoutesFromCategories =
    catRes && categories.length > 0
      ? categories.reduce((sum, c) => sum + (c.routeCount || 0), 0)
      : null;
  const totalRoutes =
    routeRes?.total ?? totalRoutesFromCategories ?? networkStatsFallback.activeRoutes;
  const totalStops = stopRes?.count ?? networkStatsFallback.mappedStops;
  const totalServices =
    catRes && categories.length > 0 ? categories.length : networkStatsFallback.busServices;

  const grouped = new Map<CategoryGroup, Category[]>();
  for (const g of GROUP_ORDER) grouped.set(g, []);
  for (const c of categories) {
    const list = grouped.get(c.group) || [];
    list.push(c);
    grouped.set(c.group, list);
  }

  // Build Services Carousel Items from live categories (with graceful fallback)
  const carouselItems: ServiceCarouselItem[] = GROUP_ORDER.map((groupKey) => {
    const items = grouped.get(groupKey) || [];
    if (items.length === 0 && !apiDown) return null;
    const primary = items[0];
    const totalGroupRoutes = items.reduce((sum, c) => sum + (c.routeCount || 0), 0);
    const minFare = items.length ? Math.min(...items.map((c) => c.fareRange?.min ?? 0)) : 50;
    const maxFare = items.length ? Math.max(...items.map((c) => c.fareRange?.max ?? 0)) : 100;

    return {
      groupKey,
      primaryKey: primary?.key || groupKey,
      title: tGroups(groupKey),
      routeCountLabel:
        items.length > 0 ? t('routesCount', { count: totalGroupRoutes }) : tGroups(groupKey),
      fareLabel: `PKR ${minFare === maxFare ? minFare : `${minFare} – ${maxFare}`}`,
      description: GROUP_DESCRIPTIONS[groupKey][lang],
      href: groupKey === 'pink' ? '/routes?womenOnly=true' : '/routes'
    };
  }).filter((item): item is ServiceCarouselItem => item !== null);

  // Stops for Hero chips and Dual-Row Marquee
  const liveStops =
    stopRes?.stops && stopRes.stops.length > 0
      ? stopRes.stops.slice(0, 20).map((s) => ({
          name: s.displayName || s.name,
          slug: s.slug
        }))
      : FALLBACK_STOPS;

  const rawRow1 = liveStops.slice(0, Math.ceil(liveStops.length / 2));
  const rawRow2 =
    liveStops.length > 6 ? liveStops.slice(Math.ceil(liveStops.length / 2)) : liveStops;
  // Ensure each marquee half is wide enough for ultra-wide viewports
  const marqueeRow1 = rawRow1.length < 10 ? [...rawRow1, ...rawRow1] : rawRow1;
  const marqueeRow2 = rawRow2.length < 10 ? [...rawRow2, ...rawRow2] : rawRow2;

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Manzil منزل',
    url: siteUrl,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${siteUrl}/plan?from={search_term_string}`,
      'query-input': 'required name=search_term_string'
    }
  };

  const videosDir = path.join(process.cwd(), 'public', 'videos');
  const hasMobileVideo = fs.existsSync(path.join(videosDir, 'hero-mobile.mp4'));
  const hasDesktopVideo = fs.existsSync(path.join(videosDir, 'hero-desktop.mp4'));

  return (
    <div className="bg-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* =====================================================================
          SECTION 1: FULL-BLEED VIDEO HERO BANNER (Exact Viewport Fit)
         ===================================================================== */}
      <section className="relative flex min-h-[520px] flex-col justify-center overflow-hidden bg-[#0a0d12] pb-10 pt-[5.5rem] text-white sm:h-[100svh] sm:max-h-[820px] sm:pb-12 sm:pt-[6rem]">
        {/* LCP Poster + Deferred Responsive Looping Video */}
        <HeroVideo
          mobileSrc={
            hasMobileVideo ? '/videos/hero-mobile.mp4' : '/assets/hero-banner-video.mp4'
          }
          desktopSrc={
            hasDesktopVideo ? '/videos/hero-desktop.mp4' : '/assets/hero-banner-video.mp4'
          }
          fallbackSrc="/assets/hero-banner-video.mp4"
          posterSrc="/videos/hero-mobile-poster.jpg"
        />

        <div className="relative z-10 mx-auto w-full max-w-[80rem] px-4 text-start sm:px-6 lg:px-8">
          <div className="max-w-xl space-y-4 sm:space-y-5">
            {/* Single Primary Display Headline — cleanly contained on left side */}
            <h1
              className="font-jakarta text-[clamp(1.75rem,3.8vw,2.875rem)] font-bold leading-[1.1] tracking-[-0.02em] text-white"
              style={{ textShadow: '0 2px 20px rgba(0,0,0,0.65), 0 1px 4px rgba(0,0,0,0.55)' }}
            >
              <span className="block text-white">{t('heroTitleLine1')}</span>
              <span className="block text-[#7dd3fc]">{t('heroTitleLine2')}</span>
            </h1>

            {/* Compact Featured Corridor Card (Badge + 16px Route Line) */}
            <HeroRouteTicker label={t('heroSpotlightLabel')} />

            {/* Dual Pill CTAs — Stack full-width below 420px, min-h 48px, visually distinct */}
            <div className="flex flex-col gap-2.5 pt-1 min-[420px]:flex-row min-[420px]:flex-wrap min-[420px]:items-center min-[420px]:gap-3">
              <Link
                href="/plan"
                className="inline-flex min-h-[3rem] w-full items-center justify-center gap-3 rounded-full bg-[#0476af] py-2.5 pe-3 ps-6 text-[0.9375rem] font-semibold text-white shadow-lg shadow-black/30 transition-all hover:bg-[#03608f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white min-[420px]:w-auto"
              >
                <span>{t('heroCtaPrimary')}</span>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/20">
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                </span>
              </Link>

              <Link
                href="/routes"
                className="inline-flex min-h-[3rem] w-full items-center justify-center gap-2 rounded-full border border-white/65 bg-black/45 px-6 py-2.5 text-[0.9375rem] font-semibold text-white backdrop-blur-sm transition-all hover:border-white hover:bg-black/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white min-[420px]:w-auto"
              >
                <Compass className="h-4 w-4 shrink-0 text-white" aria-hidden="true" />
                <span>{t('heroCtaSecondary')}</span>
              </Link>
            </div>

            {/* Micro-Trust Footnote */}
            <p
              className="text-[0.8125rem] font-medium leading-snug text-white"
              style={{ textShadow: '0 1px 10px rgba(0,0,0,0.8), 0 1px 3px rgba(0,0,0,0.7)' }}
            >
              {t('heroFootnote')}
            </p>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: "START HERE" — TRIP PLANNER SECTION
         ===================================================================== */}
      <section className="relative z-20 bg-white">
        <div className="mx-auto max-w-[80rem] px-4 pb-10 pt-10 sm:px-6 sm:pb-14 sm:pt-14 lg:px-8">
          {/* API Fallback Notice (if backend offline) */}
          {apiDown && (
            <div className="mb-6">
              <div
                role="status"
                className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-sm text-amber-900"
              >
                {t('apiFallback')}
              </div>
            </div>
          )}

          {/* Split 2-Column Editorial Header */}
          <div className="mb-8 flex flex-col justify-between gap-5 sm:mb-10 sm:gap-6 md:flex-row md:items-end">
            <div className="max-w-2xl space-y-2 text-start sm:space-y-2.5">
              <p className="font-mono-eyebrow text-[#0476af]">{t('startHereEyebrow')}</p>
              <h2 className="font-heading text-2xl font-bold tracking-tight text-[#0f131a] sm:text-3xl lg:text-[34px]">
                {t('startHereTitle')}
              </h2>
              <p className="text-sm leading-relaxed text-[#5a6272] sm:text-[15px]">{t('startHereSubtitle')}</p>
            </div>

            <Link
              href="/plan"
              className="inline-flex min-h-[3rem] w-fit items-center gap-2.5 rounded-full bg-[#0476af] py-2.5 pe-4 ps-6 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#03608f]"
            >
              <span>{t('startHereCta')}</span>
              <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </Link>
          </div>

          {/* Interactive From/To Trip Planner Card */}
          <div
            className="card-clean p-4 sm:p-8"
            style={{
              backgroundImage:
                'radial-gradient(480px 240px at 100% 0%, rgba(4, 118, 175, 0.08), transparent 70%)'
            }}
          >
            <HomePlannerTeaser />
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: RECOGNITION / TRANSIT NETWORK BANNER STRIP (Dark CTA Style)
         ===================================================================== */}
      <section className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8">
        <div
          className="relative overflow-hidden rounded-[24px] border border-white/10 p-5 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.45)] sm:rounded-[32px] sm:p-8 lg:px-12 lg:py-10"
          style={{
            background:
              'radial-gradient(620px 440px at 94% 12%, rgba(4, 118, 175, 0.48), rgba(4, 118, 175, 0.14) 48%, transparent 74%), radial-gradient(460px 320px at 100% 100%, rgba(14, 165, 233, 0.16), transparent 65%), #0a0d12'
          }}
        >
          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="space-y-2">
              <h3 className="font-heading text-lg font-bold text-white sm:text-xl lg:text-[22px]">
                {t('recognitionTitle')}
              </h3>
              <p className="max-w-2xl text-sm leading-relaxed text-white/70">
                {t('recognitionDesc')}
              </p>
            </div>

            {/* Live Transit Metrics Dark Glass Pills */}
            <div className="grid shrink-0 grid-cols-3 gap-2 sm:gap-4">
              <div className="rounded-2xl border border-white/15 bg-white/10 px-2.5 py-2.5 text-center backdrop-blur-md sm:px-4 sm:py-3">
                <div className="font-heading text-xl font-bold text-[#7dd3fc] sm:text-2xl">
                  {totalRoutes}
                </div>
                <div className="text-[10px] font-medium text-white/70 sm:text-[11px]">{t('statsRoutes')}</div>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 px-2.5 py-2.5 text-center backdrop-blur-md sm:px-4 sm:py-3">
                <div className="font-heading text-xl font-bold text-[#7dd3fc] sm:text-2xl">
                  {totalStops}
                </div>
                <div className="text-[10px] font-medium text-white/70 sm:text-[11px]">{t('statsStops')}</div>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 px-2.5 py-2.5 text-center backdrop-blur-md sm:px-4 sm:py-3">
                <div className="font-heading text-xl font-bold text-[#7dd3fc] sm:text-2xl">
                  {totalServices}
                </div>
                <div className="text-[10px] font-medium text-white/70 sm:text-[11px]">
                  {t('statsCategories')}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: BUS FLEETS CAROUSEL ("Our Technology Expertise" Style)
         ===================================================================== */}
      {carouselItems.length > 0 && (
        <ServicesCarousel
          eyebrow={t('servicesEyebrow')}
          title={t('servicesTitle')}
          subtitle={t('servicesSubtitle')}
          viewAllLabel={t('viewAllServices')}
          items={carouselItems}
        />
      )}

      {/* =====================================================================
          SECTION 5: CITYWIDE STOPS DUAL-ROW MARQUEE ("Client Brands" Style)
         ===================================================================== */}
      <section className="overflow-hidden py-12 sm:py-20">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-col justify-between gap-6 sm:mb-12 md:flex-row md:items-end">
            <div className="max-w-xl space-y-2.5">
              <p className="font-mono-eyebrow text-[#0476af]">✦ {t('coverageEyebrow')}</p>
              <h2 className="font-heading text-2xl font-bold tracking-tight text-[#0f131a] sm:text-3xl lg:text-[34px]">
                {t('coverageTitle')}
              </h2>
              <p className="text-sm leading-relaxed text-[#5a6272] sm:text-[15px]">{t('coverageSubtitle')}</p>
            </div>

            <div className="flex items-baseline gap-3 select-none" aria-hidden="true">
              <span
                dir="ltr"
                className="font-heading text-stroke-light text-4xl font-black italic leading-none sm:text-6xl"
              >
                {`${totalStops}+`}
              </span>
              <span className="font-mono-eyebrow text-[11px] text-[#5a6272]">
                {t('coverageWatermark')}
              </span>
            </div>
          </div>
        </div>

        {/* Dual-Row Infinite Marquee with White Edge Fade Masks */}
        <div dir="ltr" className="marquee-wrapper relative space-y-4">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-white to-transparent sm:w-28"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-white to-transparent sm:w-28"
          />

          {/* Row 1 */}
          <div className="animate-marquee">
            {[...marqueeRow1, ...marqueeRow1].map((stop, idx) => (
              <Link
                key={`r1-${stop.slug}-${idx}`}
                href={`/plan?from=${encodeURIComponent(stop.slug)}`}
                className="mx-2 inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-2xl border border-[#e0e5eb] bg-white px-5 py-3.5 text-sm font-semibold text-[#0f131a] shadow-xs transition-all hover:border-[#0476af]/50 hover:text-[#0476af] hover:shadow-md"
              >
                <MapPin className="h-4 w-4 shrink-0 text-[#0476af]" aria-hidden="true" />
                <span>{stop.name}</span>
              </Link>
            ))}
          </div>

          {/* Row 2 (Reverse direction) */}
          <div className="animate-marquee-reverse">
            {[...marqueeRow2, ...marqueeRow2].map((stop, idx) => (
              <Link
                key={`r2-${stop.slug}-${idx}`}
                href={`/plan?from=${encodeURIComponent(stop.slug)}`}
                className="mx-2 inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-2xl border border-[#e0e5eb] bg-white px-5 py-3.5 text-sm font-semibold text-[#0f131a] shadow-xs transition-all hover:border-[#0476af]/50 hover:text-[#0476af] hover:shadow-md"
              >
                <Bus className="h-4 w-4 shrink-0 text-[#5a6272]" aria-hidden="true" />
                <span>{stop.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 6: ANDROID APP COMING SOON CTA BANNER (CloudLabWeb /about Style)
         ===================================================================== */}
      <AppLaunchBanner />
    </div>
  );
}
