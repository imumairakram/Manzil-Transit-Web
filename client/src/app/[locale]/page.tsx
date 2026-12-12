import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  ArrowRight,
  ArrowUpRight,
  Bus,
  Compass,
  MapPin,
  Navigation,
  ShieldCheck,
  Ticket,
  Bookmark,
  Search,
  Route
} from 'lucide-react';
import { Link } from '@/i18n/routing';
import { getCategories, getRoutesSummary, getStopsSummary } from '@/lib/api';
import { HomePlannerTeaser } from '@/components/home/HomePlannerTeaser';
import { HeroRouteTicker } from '@/components/home/HeroRouteTicker';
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
    en: 'Named express routes and specialized commuter services across Karachi.',
    ur: 'کراچی بھر میں چلنے والے نامزد ایکسپریس اور دیگر مسافر روٹس۔'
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
  const totalRoutes = routeRes?.total ?? '—';
  const totalStops = stopRes?.count ?? '—';
  const categories = (catRes?.categories ?? []).filter((c) => (c.routeCount || 0) > 0);
  const totalServices = catRes ? categories.length : '—';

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

  const marqueeRow1 = liveStops.slice(0, Math.ceil(liveStops.length / 2));
  const marqueeRow2 =
    liveStops.length > 6 ? liveStops.slice(Math.ceil(liveStops.length / 2)) : liveStops;

  const intentCards = [
    {
      title: t('intentPlanTitle'),
      desc: t('intentPlanDesc'),
      action: t('intentPlanAction'),
      tag: t('intentPlanTag'),
      href: '/plan',
      Icon: Navigation,
      iconBg: 'bg-sky-50 text-[#0476af]',
      wash: 'radial-gradient(240px 180px at 100% 0%, rgba(14, 165, 233, 0.14), transparent 70%)'
    },
    {
      title: t('intentRoutesTitle'),
      desc: t('intentRoutesDesc'),
      action: t('intentRoutesAction'),
      tag: t('intentRoutesTag'),
      href: '/routes',
      Icon: Bus,
      iconBg: 'bg-indigo-50 text-indigo-600',
      wash: 'radial-gradient(240px 180px at 100% 0%, rgba(99, 102, 241, 0.14), transparent 70%)'
    },
    {
      title: t('intentPinkTitle'),
      desc: t('intentPinkDesc'),
      action: t('intentPinkAction'),
      tag: t('intentPinkTag'),
      href: '/routes?womenOnly=true',
      Icon: ShieldCheck,
      iconBg: 'bg-pink-50 text-pink-600',
      wash: 'radial-gradient(240px 180px at 100% 0%, rgba(236, 72, 153, 0.14), transparent 70%)'
    },
    {
      title: t('intentAreasTitle'),
      desc: t('intentAreasDesc'),
      action: t('intentAreasAction'),
      tag: t('intentAreasTag'),
      href: '/areas',
      Icon: MapPin,
      iconBg: 'bg-emerald-50 text-emerald-600',
      wash: 'radial-gradient(240px 180px at 100% 0%, rgba(16, 185, 129, 0.14), transparent 70%)'
    },
    {
      title: t('intentFaresTitle'),
      desc: t('intentFaresDesc'),
      action: t('intentFaresAction'),
      tag: t('intentFaresTag'),
      href: '/fares',
      Icon: Ticket,
      iconBg: 'bg-amber-50 text-amber-600',
      wash: 'radial-gradient(240px 180px at 100% 0%, rgba(245, 158, 11, 0.16), transparent 70%)'
    }
  ];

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
    <div className="bg-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* =====================================================================
          SECTION 1: FULL-BLEED ATMOSPHERIC HERO (CloudLabWeb Hero Style)
         ===================================================================== */}
      <section className="hero-atmosphere relative overflow-hidden pb-28 pt-28 text-white sm:pb-36 sm:pt-36 lg:pt-40">
        {/* Subtle decorative transit grid lines */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.22) 1px, transparent 0)',
            backgroundSize: '36px 36px'
          }}
        />

        {/* Ambient bokeh glow accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -end-24 top-20 h-[420px] w-[420px] rounded-full bg-[#0476af]/30 blur-[110px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-16 start-1/3 h-[300px] w-[300px] rounded-full bg-amber-400/20 blur-[100px]"
        />

        <div className="relative z-10 mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-6">
            {/* Hero H1 (Plus Jakarta Sans Bold, 2-tone white + sky-300) */}
            <h1
              className="font-jakarta text-4xl font-bold leading-[1.06] tracking-[-0.025em] sm:text-5xl lg:text-[56px]"
              style={{ textShadow: '0 2px 24px rgba(0,0,0,0.35)' }}
            >
              <span className="block text-white">{t('heroTitleLine1')}</span>
              <span className="block text-[#7dd3fc]">{t('heroTitleLine2')}</span>
            </h1>

            {/* Rotating Live Corridor Spotlight (CloudLabWeb Hero Ticker Style) */}
            <HeroRouteTicker label={t('heroSpotlightLabel')} />

            {/* Dual Pill CTAs */}
            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                href="/plan"
                className="inline-flex items-center gap-3 rounded-full bg-[#0476af] py-3 pe-3 ps-6 text-sm font-semibold text-white shadow-lg shadow-[#0476af]/30 transition-all hover:bg-[#03608f] hover:brightness-110"
              >
                <span>{t('heroCtaPrimary')}</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20">
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                </span>
              </Link>

              <Link
                href="/routes"
                className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 py-3.5 text-sm font-medium text-white backdrop-blur-sm transition-all hover:bg-white/20"
              >
                <Compass className="h-4 w-4 text-[#7dd3fc]" aria-hidden="true" />
                <span>{t('heroCtaSecondary')}</span>
              </Link>
            </div>

            {/* Micro-Trust Footnote */}
            <p className="text-xs text-white/60">{t('heroFootnote')}</p>
          </div>
        </div>

        {/* CloudLabWeb Signature Smooth Mist Fade to White Canvas */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-white via-white/70 to-transparent"
        />
      </section>

      {/* API Fallback Notice (if backend offline) */}
      {apiDown && (
        <div className="mx-auto max-w-[1280px] px-4 pt-4 sm:px-6 lg:px-8">
          <div
            role="status"
            className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-sm text-amber-900"
          >
            {t('apiFallback')}
          </div>
        </div>
      )}

      {/* =====================================================================
          SECTION 2: "START HERE" — TRIP PLANNER + INTENT ROUTING GRID
         ===================================================================== */}
      <section className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6 lg:px-8">
        {/* Split 2-Column Editorial Header */}
        <div className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono-eyebrow text-[#0476af]">{t('startHereEyebrow')}</p>
            <h2 className="font-heading text-3xl font-bold tracking-tight text-[#0f131a] sm:text-4xl lg:text-5xl">
              {t('startHereTitle')}
            </h2>
            <p className="text-base text-[#5a6272]">{t('startHereSubtitle')}</p>
          </div>

          <Link
            href="/plan"
            className="inline-flex w-fit items-center gap-2.5 rounded-full bg-[#0476af] py-3 pe-4 ps-6 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#03608f]"
          >
            <span>{t('startHereCta')}</span>
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          </Link>
        </div>

        {/* Interactive From/To Trip Planner Card */}
        <div
          className="card-clean mb-8 p-6 sm:p-8"
          style={{
            backgroundImage:
              'radial-gradient(480px 240px at 100% 0%, rgba(4, 118, 175, 0.08), transparent 70%)'
          }}
        >
          <HomePlannerTeaser />
        </div>

        {/* 5 Pastel-Wash Intent Cards (3 + 2 CloudLabWeb Grid) */}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {intentCards.map((card) => {
            const Icon = card.Icon;
            return (
              <Link
                key={card.title}
                href={card.href}
                style={{ backgroundImage: card.wash }}
                className="card-clean group flex flex-col justify-between p-6"
              >
                <div className="space-y-4">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${card.iconBg}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-2">
                    <h3 className="font-heading text-xl font-bold text-[#0f131a]">
                      {card.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-[#5a6272]">{card.desc}</p>
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-[#e0e5eb]/80 pt-4">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0476af] transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5">
                    <span>{card.action}</span>
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                  </span>
                  <span className="font-mono-eyebrow text-[10px] text-[#5a6272]">
                    {card.tag}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: RECOGNITION / TRANSIT NETWORK BANNER STRIP
         ===================================================================== */}
      <section className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="recognition-card overflow-hidden p-6 sm:p-8 lg:px-10">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="space-y-1.5">
              <h3 className="font-heading text-xl font-bold text-[#0f131a] sm:text-2xl">
                {t('recognitionTitle')}
              </h3>
              <p className="max-w-2xl text-sm text-[#5a6272]">{t('recognitionDesc')}</p>
            </div>

            {/* Live Transit Metrics Pills */}
            <div className="grid shrink-0 grid-cols-3 gap-3 sm:gap-4">
              <div className="rounded-2xl border border-[#e0e5eb] bg-white/90 px-4 py-3 text-center shadow-xs">
                <div className="font-heading text-2xl font-bold text-[#0476af]">
                  {totalRoutes}
                </div>
                <div className="text-[11px] font-medium text-[#5a6272]">{t('statsRoutes')}</div>
              </div>
              <div className="rounded-2xl border border-[#e0e5eb] bg-white/90 px-4 py-3 text-center shadow-xs">
                <div className="font-heading text-2xl font-bold text-[#0476af]">
                  {totalStops}
                </div>
                <div className="text-[11px] font-medium text-[#5a6272]">{t('statsStops')}</div>
              </div>
              <div className="rounded-2xl border border-[#e0e5eb] bg-white/90 px-4 py-3 text-center shadow-xs">
                <div className="font-heading text-2xl font-bold text-[#0476af]">
                  {totalServices}
                </div>
                <div className="text-[11px] font-medium text-[#5a6272]">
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
      <section className="overflow-hidden py-20">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <div className="mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-xl space-y-3">
              <p className="font-mono-eyebrow text-[#0476af]">✦ {t('coverageEyebrow')}</p>
              <h2 className="font-heading text-3xl font-bold tracking-tight text-[#0f131a] sm:text-4xl lg:text-5xl">
                {t('coverageTitle')}
              </h2>
              <p className="text-base text-[#5a6272]">{t('coverageSubtitle')}</p>
            </div>

            <div className="flex items-baseline gap-3 select-none" aria-hidden="true">
              <span className="font-heading text-stroke-light text-6xl font-black italic leading-none sm:text-7xl">
                {totalStops !== '—' ? `${totalStops}+` : '500+'}
              </span>
              <span className="font-mono-eyebrow text-[11px] text-[#5a6272]">
                {t('coverageWatermark')}
              </span>
            </div>
          </div>
        </div>

        {/* Dual-Row Infinite Marquee with White Edge Fade Masks */}
        <div className="marquee-wrapper relative space-y-4">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 start-0 z-10 w-16 bg-gradient-to-r from-white to-transparent sm:w-28 rtl:bg-gradient-to-l"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 end-0 z-10 w-16 bg-gradient-to-l from-white to-transparent sm:w-28 rtl:bg-gradient-to-r"
          />

          {/* Row 1 */}
          <div className="animate-marquee gap-4">
            {[...marqueeRow1, ...marqueeRow1].map((stop, idx) => (
              <Link
                key={`r1-${stop.slug}-${idx}`}
                href={`/plan?from=${encodeURIComponent(stop.slug)}`}
                className="mx-2 inline-flex items-center gap-2.5 rounded-2xl border border-[#e0e5eb] bg-white px-5 py-3.5 text-sm font-semibold text-[#0f131a] shadow-xs transition-all hover:border-[#0476af]/50 hover:text-[#0476af] hover:shadow-md"
              >
                <MapPin className="h-4 w-4 text-[#0476af]" aria-hidden="true" />
                <span>{stop.name}</span>
              </Link>
            ))}
          </div>

          {/* Row 2 (Reverse direction) */}
          <div className="animate-marquee-reverse gap-4">
            {[...marqueeRow2, ...marqueeRow2].map((stop, idx) => (
              <Link
                key={`r2-${stop.slug}-${idx}`}
                href={`/plan?from=${encodeURIComponent(stop.slug)}`}
                className="mx-2 inline-flex items-center gap-2.5 rounded-2xl border border-[#e0e5eb] bg-white px-5 py-3.5 text-sm font-semibold text-[#0f131a] shadow-xs transition-all hover:border-[#0476af]/50 hover:text-[#0476af] hover:shadow-md"
              >
                <Bus className="h-4 w-4 text-[#5a6272]" aria-hidden="true" />
                <span>{stop.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 7: HOW IT WORKS / COMMUTER GUIDE ("Articles." 3-Col Style)
         ===================================================================== */}
      <section className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-2">
            <p className="font-mono-eyebrow text-[#5a6272]">{t('guideEyebrow')}</p>
            <h2 className="font-heading text-4xl font-bold tracking-tight text-[#0476af] sm:text-5xl">
              {t('guideTitle')}
            </h2>
          </div>

          <Link
            href="/plan"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0476af] hover:underline"
          >
            <span>{t('guideCta')}</span>
            <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {[
            {
              tag: t('guideStep1Tag'),
              title: t('guideStep1Title'),
              desc: t('guideStep1Desc'),
              Icon: Search,
              gradient: 'from-sky-50 via-cyan-50/70 to-white',
              iconColor: 'text-[#0476af]'
            },
            {
              tag: t('guideStep2Tag'),
              title: t('guideStep2Title'),
              desc: t('guideStep2Desc'),
              Icon: Route,
              gradient: 'from-indigo-50 via-sky-50/60 to-white',
              iconColor: 'text-indigo-600'
            },
            {
              tag: t('guideStep3Tag'),
              title: t('guideStep3Title'),
              desc: t('guideStep3Desc'),
              Icon: Bookmark,
              gradient: 'from-emerald-50 via-teal-50/60 to-white',
              iconColor: 'text-emerald-600'
            }
          ].map((step) => {
            const Icon = step.Icon;
            return (
              <div key={step.tag} className="card-clean overflow-hidden">
                <div
                  className={`flex h-40 items-center justify-center bg-gradient-to-br ${step.gradient} p-6`}
                >
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
                    <Icon className={`h-7 w-7 ${step.iconColor}`} aria-hidden="true" />
                  </div>
                </div>
                <div className="space-y-3 p-6">
                  <p className="font-mono-eyebrow text-[11px] text-[#0476af]">{step.tag}</p>
                  <h3 className="font-heading text-xl font-bold leading-snug text-[#0f131a]">
                    {step.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#5a6272]">{step.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
