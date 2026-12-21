import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  ArrowDownRight,
  Calculator,
  Navigation,
  Ticket
} from 'lucide-react';
import { getCategories, getRoutesSummary } from '@/lib/api';
import { networkStatsFallback } from '@/lib/site';
import { FaresExperience } from '@/components/fares/FaresExperience';
import type { Category } from '@/types/transit';

export const revalidate = 60;

const FALLBACK_CATEGORIES: Category[] = [
  {
    _id: 'fallback-red',
    key: 'red_bus',
    name: 'Red Bus (Peoples Bus)',
    nameUr: 'ریڈ بس (پیپلز بس)',
    shortName: 'Red Bus',
    group: 'red',
    fareRange: { min: 80, max: 120, currency: 'PKR', isEstimate: true },
    womenOnly: false,
    sortOrder: 1,
    routeCount: 11,
    isActive: true
  },
  {
    _id: 'fallback-ev',
    key: 'ev_bus',
    name: 'EV Bus',
    nameUr: 'ای وی بس',
    shortName: 'EV',
    group: 'ev',
    fareRange: { min: 80, max: 80, currency: 'PKR', isEstimate: true },
    womenOnly: false,
    sortOrder: 2,
    routeCount: 5,
    isActive: true
  },
  {
    _id: 'fallback-pink',
    key: 'pink_bus',
    name: 'Pink Bus (Women-only)',
    nameUr: 'پنک بس (خواتین)',
    shortName: 'Pink Bus',
    group: 'pink',
    fareRange: { min: 80, max: 120, currency: 'PKR', isEstimate: true },
    womenOnly: true,
    sortOrder: 3,
    routeCount: 5,
    isActive: true
  },
  {
    _id: 'fallback-brt',
    key: 'brt',
    name: 'BRT Line',
    nameUr: 'بی آر ٹی لائن',
    shortName: 'BRT',
    group: 'brt',
    fareRange: { min: 80, max: 120, currency: 'PKR', isEstimate: true },
    womenOnly: false,
    sortOrder: 4,
    routeCount: 2,
    isActive: true
  },
  {
    _id: 'fallback-dd',
    key: 'double_decker',
    name: 'Double Decker Bus',
    nameUr: 'ڈبل ڈیکر بس',
    shortName: 'Double Decker',
    group: 'double_decker',
    fareRange: { min: 80, max: 80, currency: 'PKR', isEstimate: true },
    womenOnly: false,
    sortOrder: 5,
    routeCount: 1,
    isActive: true
  },
  {
    _id: 'fallback-mini',
    key: 'mini_bus',
    name: 'Mini Bus',
    nameUr: 'منی بس',
    shortName: 'Mini',
    group: 'local',
    fareRange: { min: 30, max: 150, currency: 'PKR', isEstimate: true },
    womenOnly: false,
    sortOrder: 6,
    routeCount: 28,
    isActive: true
  },
  {
    _id: 'fallback-coach',
    key: 'coach',
    name: 'Coach Bus',
    nameUr: 'کوچ بس',
    shortName: 'Coach',
    group: 'local',
    fareRange: { min: 30, max: 150, currency: 'PKR', isEstimate: true },
    womenOnly: false,
    sortOrder: 7,
    routeCount: 7,
    isActive: true
  },
  {
    _id: 'fallback-named',
    key: 'named_route',
    name: 'Named Fleet',
    nameUr: 'نامزد بسیں',
    shortName: 'Named',
    group: 'other',
    fareRange: { min: 30, max: 150, currency: 'PKR', isEstimate: true },
    womenOnly: false,
    sortOrder: 8,
    routeCount: 10,
    isActive: true
  },
  {
    _id: 'fallback-other',
    key: 'other',
    name: 'Other Bus',
    nameUr: 'دیگر بس',
    shortName: 'Other',
    group: 'other',
    fareRange: { min: 30, max: 150, currency: 'PKR', isEstimate: true },
    womenOnly: false,
    sortOrder: 9,
    routeCount: 8,
    isActive: true
  }
];

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const t = await getTranslations({ locale, namespace: 'static' });
  const tFares = await getTranslations({ locale, namespace: 'fares' });
  return {
    title: `${t('faresTitle')} — Manzil منزل`,
    description: tFares('heroSubtitle'),
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/fares` : `${siteUrl}/fares`,
      languages: { en: `${siteUrl}/fares`, ur: `${siteUrl}/ur/fares` }
    },
    openGraph: {
      title: `${t('faresTitle')} — Manzil منزل`,
      description: tFares('heroSubtitle')
    }
  };
}

export default async function FaresPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const lang = locale === 'ur' ? 'ur' : 'en';

  const [t, catRes, routeRes] = await Promise.all([
    getTranslations('fares'),
    getCategories(lang),
    getRoutesSummary()
  ]);

  const liveCategories = (catRes?.categories ?? []).filter((c) => (c.routeCount || 0) > 0);
  const categories: Category[] =
    liveCategories.length > 0
      ? liveCategories
      : FALLBACK_CATEGORIES.map((c) => ({
          ...c,
          displayName: lang === 'ur' ? c.nameUr || c.name : c.name
        }));

  const routesFromCats = categories.reduce((sum, c) => sum + (c.routeCount || 0), 0);
  const totalRoutes = routeRes?.total ?? (routesFromCats || networkStatsFallback.activeRoutes);

  const lowestFare = Math.min(...categories.map((c) => c.fareRange?.min ?? 30));

  const acCategories = categories.filter((c) =>
    ['red', 'ev', 'pink', 'brt', 'double_decker'].includes(c.group)
  );
  const acMin = acCategories.length
    ? Math.min(...acCategories.map((c) => c.fareRange?.min ?? 80))
    : 80;
  const acMax = acCategories.length
    ? Math.max(...acCategories.map((c) => c.fareRange?.max ?? 120))
    : 120;

  const pinkCat = categories.find((c) => c.womenOnly || c.group === 'pink');
  const pinkFareLabel = pinkCat
    ? pinkCat.fareRange.min === pinkCat.fareRange.max
      ? `PKR ${pinkCat.fareRange.min}`
      : `PKR ${pinkCat.fareRange.min}–${pinkCat.fareRange.max}`
    : 'PKR 80–120';

  return (
    <div className="mx-auto max-w-[1280px] space-y-7 px-3 py-3 sm:space-y-14 sm:px-6 sm:py-8 lg:px-8">
      {/* =====================================================================
          MOBILE-ONLY COMPACT FARES HEADER (Keeps calculator above/near the fold)
         ===================================================================== */}
      <section className="space-y-3.5 px-1 sm:hidden">
        <div className="space-y-1.5">
          <p className="font-mono-eyebrow inline-flex items-center gap-1.5 text-[10px] text-[#0476af]">
            <Ticket className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{t('eyebrow')}</span>
          </p>
          <h1 className="font-jakarta text-2xl font-bold leading-[1.15] tracking-tight text-[#0f131a]">
            <span className="block">{t('heroLine1')}</span>
            <span className="block text-[#0476af]">{t('heroLine2')}</span>
          </h1>
        </div>

        {/* 1-row x 2-column quick jump CTAs */}
        <div className="grid grid-cols-2 gap-2">
          <a
            href="#commute-calculator"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#0476af] px-3 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#03608f]"
          >
            <Calculator className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{t('heroCtaCalc')}</span>
          </a>
          <a
            href="#route-fare-lookup"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#dbe3ec] bg-white px-3 py-2 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af] hover:text-[#0476af]"
          >
            <Navigation className="h-3.5 w-3.5 shrink-0 text-[#0476af]" aria-hidden="true" />
            <span className="truncate">{t('heroCtaEstimator')}</span>
          </a>
        </div>

        {/* Compact 2x2 Quick Fare Snapshot */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#e0e5eb] bg-[#f8fafc] p-2.5">
          <div className="rounded-xl bg-white px-3 py-2.5 shadow-2xs ring-1 ring-[#e8edf3]">
            <div className="font-heading text-base font-bold text-[#0476af]" dir="ltr">
              PKR {lowestFare}
            </div>
            <div className="text-[11px] font-medium text-[#5a6272]">{t('metricLowestLabel')}</div>
          </div>
          <div className="rounded-xl bg-white px-3 py-2.5 shadow-2xs ring-1 ring-[#e8edf3]">
            <div className="font-heading text-base font-bold text-[#0476af]" dir="ltr">
              PKR {acMin}–{acMax}
            </div>
            <div className="text-[11px] font-medium text-[#5a6272]">{t('metricAcLabel')}</div>
          </div>
          <div className="rounded-xl bg-white px-3 py-2.5 shadow-2xs ring-1 ring-[#e8edf3]">
            <div className="font-heading text-base font-bold text-[#0f131a]">
              {totalRoutes}
            </div>
            <div className="text-[11px] font-medium text-[#5a6272]">{t('passActiveRoutes')}</div>
          </div>
          <div className="rounded-xl bg-white px-3 py-2.5 shadow-2xs ring-1 ring-[#e8edf3]">
            <div className="font-heading text-base font-bold text-pink-600" dir="ltr">
              {pinkFareLabel}
            </div>
            <div className="text-[11px] font-medium text-[#5a6272]">{t('metricPinkLabel')}</div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 1: DARK ATMOSPHERIC FARES HERO (Tablet & Desktop)
         ===================================================================== */}
      <section
        className="relative hidden overflow-hidden rounded-[24px] border border-white/10 px-5 py-9 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.45)] sm:block sm:rounded-[32px] sm:px-12 sm:py-16 lg:px-16"
        style={{
          background:
            'radial-gradient(640px 440px at 92% 14%, rgba(4, 118, 175, 0.52), rgba(4, 118, 175, 0.14) 50%, transparent 74%), radial-gradient(460px 320px at 12% 95%, rgba(217, 119, 6, 0.18), transparent 65%), #0a0d12'
        }}
      >
        {/* Subtle Giant Outlined Watermark (Matches About & Contact) */}
        <div
          aria-hidden="true"
          dir="ltr"
          className="font-heading text-stroke-dark pointer-events-none absolute end-10 top-8 hidden select-none pe-4 text-[92px] font-black italic leading-none opacity-45 lg:block xl:text-[110px]"
        >
          Fares
        </div>

        <div className="relative z-10 flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          {/* Left Copy & Anchor CTAs */}
          <div className="min-w-0 flex-1 space-y-5">
            <p className="font-mono-eyebrow inline-flex items-center gap-2 text-[#38bdf8]">
              <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('eyebrow')}</span>
            </p>

            <h1 className="font-jakarta text-3xl font-bold leading-[1.12] tracking-tight sm:text-4xl lg:text-[40px] xl:text-[44px]">
              <span className="block text-white">{t('heroLine1')}</span>
              <span className="block text-[#7dd3fc]">{t('heroLine2')}</span>
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
              {t('heroSubtitle')}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#commute-calculator"
                className="inline-flex min-h-[48px] items-center gap-2.5 rounded-full bg-[#0476af] py-2 pe-2.5 ps-5 text-sm font-semibold text-white shadow-lg shadow-[#0476af]/30 transition-all hover:bg-[#0588c9]"
              >
                <Calculator className="h-4 w-4" aria-hidden="true" />
                <span>{t('heroCtaCalc')}</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#0476af]">
                  <ArrowDownRight className="h-3.5 w-3.5 rtl:-scale-x-100" aria-hidden="true" />
                </span>
              </a>

              <a
                href="#route-fare-lookup"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/20"
              >
                <Navigation className="h-4 w-4 text-[#7dd3fc]" aria-hidden="true" />
                <span>{t('heroCtaEstimator')}</span>
              </a>
            </div>
          </div>

          {/* Right 2x2 Metrics Grid (Identical to About Hero Banner) */}
          <div className="grid w-full shrink-0 grid-cols-2 gap-2.5 sm:gap-3 lg:mt-24 lg:w-[390px] xl:w-[420px]">
            <div className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-3 backdrop-blur-sm sm:px-4 sm:py-4">
              <div
                className="font-heading whitespace-nowrap text-lg font-bold text-[#7dd3fc] sm:text-2xl"
                dir="ltr"
              >
                PKR {lowestFare}
              </div>
              <div className="mt-0.5 text-[11px] text-white/70 sm:text-xs">{t('metricLowestLabel')}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-3 backdrop-blur-sm sm:px-4 sm:py-4">
              <div
                className="font-heading whitespace-nowrap text-lg font-bold text-[#7dd3fc] sm:text-2xl"
                dir="ltr"
              >
                PKR {acMin}–{acMax}
              </div>
              <div className="mt-0.5 text-[11px] text-white/70 sm:text-xs">{t('metricAcLabel')}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-3 backdrop-blur-sm sm:px-4 sm:py-4">
              <div className="font-heading whitespace-nowrap text-lg font-bold text-[#7dd3fc] sm:text-2xl">
                {totalRoutes}
              </div>
              <div className="mt-0.5 text-[11px] text-white/70 sm:text-xs">{t('passActiveRoutes')}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-3 backdrop-blur-sm sm:px-4 sm:py-4">
              <div
                className="font-heading whitespace-nowrap text-lg font-bold text-white sm:text-2xl"
                dir="ltr"
              >
                {pinkFareLabel}
              </div>
              <div className="mt-0.5 text-[11px] text-white/70 sm:text-xs">{t('metricPinkLabel')}</div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          INTERACTIVE CLIENT EXPERIENCE
          (Commute Calculator + Route Fare Lookup + Fleet Explorer + Bento + FAQ)
         ===================================================================== */}
      <FaresExperience categories={categories} />
    </div>
  );
}
