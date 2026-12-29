import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  ArrowRight,
  Bus,
  Globe,
  MapPin
} from 'lucide-react';
import { Link } from '@/i18n/routing';
import { getCategories, getRoutesSummary, getStopsSummary } from '@/lib/api';
import { networkStatsFallback } from '@/lib/site';
import { HeroTripCard } from '@/components/home/HeroTripCard';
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

const POPULAR_ROUTE_PAIRS: {
  fromSlug: string;
  fromEn: string;
  fromUr: string;
  toSlug: string;
  toEn: string;
  toUr: string;
}[] = [
  {
    fromSlug: 'model-colony',
    fromEn: 'Model Colony',
    fromUr: 'ماڈل کالونی',
    toSlug: 'tower',
    toEn: 'Tower',
    toUr: 'ٹاور'
  },
  {
    fromSlug: 'gulshan-e-hadeed',
    fromEn: 'Gulshan-e-Hadeed',
    fromUr: 'گلشنِ حدید',
    toSlug: 'tower',
    toEn: 'Tower',
    toUr: 'ٹاور'
  },
  {
    fromSlug: 'khokhrapar',
    fromEn: 'Khokhrapar',
    fromUr: 'کھوکھراپار',
    toSlug: 'lucky-star-saddar',
    toEn: 'Lucky Star Saddar',
    toUr: 'لکی اسٹار صدر'
  },
  {
    fromSlug: 'power-house',
    fromEn: 'Power House',
    fromUr: 'پاور ہاؤس',
    toSlug: 'indus-hospital',
    toEn: 'Indus Hospital',
    toUr: 'انڈس اسپتال'
  },
  {
    fromSlug: 'cmh-malir-cantt',
    fromEn: 'CMH Malir Cantt',
    fromUr: 'سی ایم ایچ ملیر کینٹ',
    toSlug: 'clock-tower-dha',
    toEn: 'Clock Tower DHA',
    toUr: 'کلاک ٹاور ڈی ایچ اے'
  },
  {
    fromSlug: 'bahria-town',
    fromEn: 'Bahria Town',
    fromUr: 'بحریہ ٹاؤن',
    toSlug: 'malir-halt',
    toEn: 'Malir Halt',
    toUr: 'ملیر ہالٹ'
  },
  {
    fromSlug: 'numaish',
    fromEn: 'Numaish Chowrangi',
    fromUr: 'نمائش چورنگی',
    toSlug: 'abdullah-chowk-station',
    toEn: 'Abdullah Chowk',
    toUr: 'عبداللہ چوک'
  },
  {
    fromSlug: 'mobile-market',
    fromEn: 'Mobile Market',
    fromUr: 'موبائل مارکیٹ',
    toSlug: 'ibrahim-hyderi',
    toEn: 'Ibrahim Hyderi',
    toUr: 'ابراہیم حیدری'
  }
];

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

  const canonical = locale === 'ur' ? `${siteUrl}/ur` : siteUrl;
  const title = `Manzil منزل — ${t('heroTitle')}`;
  const description = t('heroSubtitle');

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: 'Manzil منزل',
      locale: locale === 'ur' ? 'ur_PK' : 'en_PK',
      type: 'website'
    },
    alternates: {
      canonical,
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

  return (
    <div style={{ backgroundColor: '#f7f9fc' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* =====================================================================
          SECTION 1: CLEAN SPLIT HERO WITH BOARDING-PASS ROUTE FINDER
         ===================================================================== */}
      <section
        className="overflow-x-clip py-6 sm:py-9 lg:flex lg:min-h-[min(calc(100svh_-_88px),780px)] lg:items-center lg:pb-11 lg:pt-8"
        style={{
          backgroundColor: '#f7f9fc',
          borderBottom: '1px solid #e6ebf1'
        }}
      >
        <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-8">
          {apiDown && (
            <div
              role="status"
              className="mb-5 rounded-2xl px-4 py-3 text-xs sm:mb-6 sm:px-5 sm:text-sm"
              style={{
                backgroundColor: '#fffbeb',
                border: '1px solid #fde68a',
                color: '#78350f'
              }}
            >
              {t('apiFallback')}
            </div>
          )}

          <div className="grid items-center gap-7 sm:gap-9 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-10">
            {/* Left Bold Display Headline, Subtitle & 4 Trust Pills */}
            <div className="min-w-0 space-y-5 text-start sm:space-y-6">
              <h1
                className="font-jakarta font-extrabold text-[#0f131a]"
                style={{
                  fontSize: 'clamp(2.2rem, 5vw, 3.85rem)',
                  lineHeight: 1.05,
                  letterSpacing: '-0.035em'
                }}
              >
                <span className="block pb-1">
                  {(() => {
                    const line1 = t('heroTicketTitle');
                    const match = line1.match(/Karachi Bus|کراچی کی ہر بس/i);
                    if (!match || match.index === undefined) return line1;
                    const before = line1.slice(0, match.index);
                    const phrase = match[0];
                    const after = line1.slice(match.index + phrase.length);
                    return (
                      <>
                        {before}
                        <span className="relative inline-block pb-1">
                          <span>{phrase}</span>
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 280 18"
                            fill="none"
                            preserveAspectRatio="none"
                            className="pointer-events-none absolute -bottom-1 start-0 h-2.5 w-full sm:h-3"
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
                        {after}
                      </>
                    );
                  })()}
                </span>
                <span className="block">{t('heroTicketHighlight')}</span>
                <span className="mt-1 block text-[#0476af]">{t('heroTicketBrand')}</span>
              </h1>

              <p
                className="max-w-[460px] text-[#5a6272]"
                style={{
                  fontSize: 'clamp(0.95rem, 1.5vw, 1.125rem)',
                  lineHeight: 1.6
                }}
              >
                {t('heroTicketSubtitle')}
              </p>

              {/* 4 Clean Pill Badges (Tablet & Desktop only) */}
              <div className="hidden flex-wrap items-center gap-2 pt-0.5 sm:flex sm:gap-2.5 sm:pt-1">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#0f131a] sm:px-4 sm:text-[13px]"
                  style={{
                    minHeight: '36px',
                    border: '1px solid #e0e5eb'
                  }}
                >
                  <Globe className="h-4 w-4 shrink-0 text-[#0f131a]" aria-hidden="true" />
                  <span>{t('heroBadgeCommunity')}</span>
                </span>
                <span
                  className="inline-flex items-center rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#0f131a] sm:px-4 sm:text-[13px]"
                  style={{
                    minHeight: '36px',
                    border: '1px solid #e0e5eb'
                  }}
                >
                  {t('heroBadgeStops', { count: totalStops })}
                </span>
                <span
                  className="inline-flex items-center rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#0f131a] sm:px-4 sm:text-[13px]"
                  style={{
                    minHeight: '36px',
                    border: '1px solid #e0e5eb'
                  }}
                >
                  {t('heroBadgeRoutes', { count: totalRoutes })}
                </span>
                <span
                  className="inline-flex items-center rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#0f131a] sm:px-4 sm:text-[13px]"
                  style={{
                    minHeight: '36px',
                    border: '1px solid #e0e5eb'
                  }}
                >
                  {t('heroBadgeFree')}
                </span>
              </div>
            </div>

            {/* Right Boarding-Pass Ticket Card */}
            <div className="mx-auto w-full max-w-[540px] lg:mx-0 lg:max-w-none">
              <HeroTripCard />
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: POPULAR ROUTES IN KARACHI (2x4 Pickup → Drop Grid)
         ===================================================================== */}
      <section className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <div className="mb-6 flex flex-col justify-between gap-3 sm:mb-8 sm:flex-row sm:items-end">
          <div className="space-y-1.5 text-start">
            <p className="font-mono-eyebrow text-[#0476af]">
              {t('popularRoutesEyebrow')}
            </p>
            <h2 className="font-heading text-2xl font-bold tracking-tight text-[#0f131a] sm:text-3xl">
              {t('popularRoutesTitle')}
            </h2>
          </div>

          <Link
            href="/routes"
            className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-[#0476af] transition-colors hover:text-[#03608f] hover:underline"
          >
            <span>{t('popularRoutesViewAll')}</span>
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
          {POPULAR_ROUTE_PAIRS.map((pair) => (
            <Link
              key={`${pair.fromSlug}-${pair.toSlug}`}
              href={`/plan?from=${encodeURIComponent(pair.fromSlug)}&to=${encodeURIComponent(pair.toSlug)}`}
              className="group flex flex-col gap-3 rounded-2xl bg-white p-5 text-start transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_34px_-16px_rgba(4,118,175,0.28)]"
              style={{
                border: '1px solid #e6ebf1',
                backgroundImage:
                  'radial-gradient(240px 160px at 100% 0%, rgba(4, 118, 175, 0.14), transparent 72%)'
              }}
            >
              {/* Pickup Stop */}
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#64748b]">
                  {t('popularRoutesPickup')}
                </p>
                <p className="font-heading mt-0.5 truncate text-[16px] font-bold leading-snug text-[#0f131a] transition-colors group-hover:text-[#0476af]">
                  {lang === 'ur' ? pair.fromUr : pair.fromEn}
                </p>
              </div>

              {/* Dotted Route Track */}
              <div aria-hidden="true" className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full bg-white"
                  style={{ border: '2px solid #0476af' }}
                />
                <span
                  className="flex-1"
                  style={{ borderTop: '2px dashed #d5dde7' }}
                />
                <MapPin className="h-4 w-4 shrink-0 text-[#0476af]" />
              </div>

              {/* Drop Stop */}
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#64748b]">
                  {t('popularRoutesDrop')}
                </p>
                <p className="font-heading mt-0.5 truncate text-[16px] font-bold leading-snug text-[#0f131a] transition-colors group-hover:text-[#0476af]">
                  {lang === 'ur' ? pair.toUr : pair.toEn}
                </p>
              </div>
            </Link>
          ))}
        </div>

        {/* Nearby Stops & Trip Planner Callout Strip */}
        <Link
          href="/plan"
          className="group relative mt-5 flex flex-col justify-between gap-4 overflow-hidden rounded-[24px] p-5 text-white transition-all duration-200 hover:-translate-y-0.5 sm:mt-6 sm:flex-row sm:items-center sm:gap-6 sm:rounded-[28px] sm:px-8 sm:py-7"
          style={{
            background:
              'radial-gradient(420px 240px at 96% 20%, rgba(125, 211, 252, 0.28), transparent 70%), linear-gradient(115deg, #0476af 0%, #035f91 58%, #073857 100%)',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            boxShadow: '0 20px 50px -22px rgba(4, 118, 175, 0.55)'
          }}
        >
          <div className="min-w-0 space-y-2 text-start">
            <h3 className="font-heading text-lg font-bold leading-snug text-white sm:text-2xl">
              {t('nearbyBannerTitle')}
            </h3>

            <p className="max-w-xl text-xs leading-relaxed text-white/80 sm:text-sm">
              {t('nearbyBannerDesc')}
            </p>
          </div>

          {/* Horizontal dashed divider on mobile */}
          <div
            aria-hidden="true"
            className="h-px w-full sm:hidden"
            style={{ borderTop: '1px dashed rgba(255, 255, 255, 0.28)' }}
          />

          {/* Vertical dashed divider on tablet/desktop */}
          <div
            aria-hidden="true"
            className="hidden self-stretch sm:block"
            style={{ borderInlineStart: '1px dashed rgba(255, 255, 255, 0.28)' }}
          />

          <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end sm:ps-2">
            <span className="text-sm font-bold text-white sm:whitespace-nowrap">
              {t('nearbyBannerCta')}
            </span>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#0476af] shadow-md transition-transform duration-200 group-hover:translate-x-1 rtl:group-hover:-translate-x-1">
              <ArrowRight className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
            </span>
          </div>
        </Link>
      </section>

      {/* =====================================================================
          SECTION 3: BUS FLEETS CAROUSEL ("Our Technology Expertise" Style)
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
              <p className="hidden text-sm leading-relaxed text-[#5a6272] sm:block sm:text-[15px]">{t('coverageSubtitle')}</p>
            </div>

            <div className="hidden items-baseline gap-3 select-none sm:flex" aria-hidden="true">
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
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 sm:w-28"
            style={{ backgroundImage: 'linear-gradient(to right, #f7f9fc, transparent)' }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 sm:w-28"
            style={{ backgroundImage: 'linear-gradient(to left, #f7f9fc, transparent)' }}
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
