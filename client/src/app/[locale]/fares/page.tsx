import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  ArrowDownRight,
  Bus,
  Calculator,
  CreditCard,
  Layers,
  Navigation,
  ShieldCheck,
  Sparkles,
  Ticket,
  Wifi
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
    routeCount: 17,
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
    sortOrder: 8,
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
  const totalFleets = categories.length || networkStatsFallback.busServices;

  const lowestFare = Math.min(...categories.map((c) => c.fareRange?.min ?? 30));

  const acCategories = categories.filter((c) =>
    ['red', 'ev', 'pink', 'brt'].includes(c.group)
  );
  const acMin = acCategories.length
    ? Math.min(...acCategories.map((c) => c.fareRange?.min ?? 50))
    : 50;
  const acMax = acCategories.length
    ? Math.max(...acCategories.map((c) => c.fareRange?.max ?? 100))
    : 100;

  const pinkCat = categories.find((c) => c.womenOnly || c.group === 'pink');
  const pinkFareLabel = pinkCat
    ? pinkCat.fareRange.min === pinkCat.fareRange.max
      ? `PKR ${pinkCat.fareRange.min}`
      : `PKR ${pinkCat.fareRange.min}–${pinkCat.fareRange.max}`
    : 'PKR 50';

  return (
    <div className="mx-auto max-w-[1280px] space-y-14 px-4 py-8 sm:px-6 lg:px-8">
      {/* =====================================================================
          SECTION 1: DARK ATMOSPHERIC HERO + DIGITAL TRANSIT PASS + METRIC DOCK
         ===================================================================== */}
      <div className="relative">
        <section
          className="relative overflow-hidden rounded-[32px] border border-white/10 px-6 pb-20 pt-10 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.48)] sm:px-10 sm:pb-24 sm:pt-14 lg:px-14"
          style={{
            background:
              'radial-gradient(660px 460px at 88% 16%, rgba(4, 118, 175, 0.54), rgba(4, 118, 175, 0.14) 52%, transparent 74%), radial-gradient(480px 340px at 10% 92%, rgba(217, 119, 6, 0.22), transparent 66%), radial-gradient(420px 300px at 54% 10%, rgba(16, 185, 129, 0.14), transparent 64%), #0a0d12'
          }}
        >
          {/* Subtle Architectural Grid Texture */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.07]"
            style={{
              backgroundImage:
                'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
              backgroundSize: '40px 40px'
            }}
          />

          <div className="relative grid gap-10 lg:grid-cols-12 lg:items-center">
            {/* Left Copy & Anchor CTAs */}
            <div className="space-y-6 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 backdrop-blur-md">
                <Ticket className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                <span className="font-mono-eyebrow text-sky-200">{t('eyebrow')}</span>
              </div>

              <h1 className="font-heading text-3xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-[54px]">
                <span className="block text-white">{t('heroLine1')}</span>
                <span className="hero-gradient-text mt-1 block">{t('heroLine2')}</span>
              </h1>

              <p className="max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
                {t('heroSubtitle')}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#commute-calculator"
                  className="inline-flex min-h-[48px] items-center gap-2.5 rounded-full bg-[#0476af] py-2 pe-2.5 ps-5 text-sm font-bold text-white shadow-lg shadow-[#0476af]/30 transition-all hover:bg-[#03608f]"
                >
                  <Calculator className="h-4 w-4" aria-hidden="true" />
                  <span>{t('heroCtaCalc')}</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#0476af]">
                    <ArrowDownRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
                  </span>
                </a>

                <a
                  href="#route-fare-lookup"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 text-sm font-semibold text-white backdrop-blur-md transition-all hover:border-white/40 hover:bg-white/10"
                >
                  <Navigation className="h-4 w-4 text-sky-300" aria-hidden="true" />
                  <span>{t('heroCtaEstimator')}</span>
                </a>
              </div>
            </div>

            {/* Right: Apple Wallet / Oyster-Style Digital Karachi Fare Pass */}
            <div className="lg:col-span-5">
              <div
                className="relative mx-auto max-w-md overflow-hidden rounded-[26px] border border-white/15 p-6 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.6)] backdrop-blur-xl transition-transform duration-500 hover:-translate-y-1"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(255,255,255,0.12) 0%, rgba(4,118,175,0.22) 48%, rgba(15,23,42,0.85) 100%)'
                }}
              >
                {/* Decorative Top Glow */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-sky-400/25 blur-2xl"
                />

                {/* Pass Header */}
                <div className="relative flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-sky-200 ring-1 ring-white/20">
                      <Bus className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="font-mono-eyebrow text-[10px] text-sky-200">
                        {t('passEyebrow')}
                      </p>
                      <p className="text-xs font-bold text-white">{t('passTitle')}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                      {t('passLive')}
                    </span>
                    <Wifi className="h-4 w-4 rotate-90 text-white/60" aria-hidden="true" />
                  </div>
                </div>

                {/* Center Fare Highlight */}
                <div className="relative my-6 border-y border-dashed border-white/15 py-5">
                  <p className="text-xs font-medium text-slate-300">{t('passStartingFrom')}</p>
                  <div className="mt-1 flex items-baseline gap-2" dir="ltr">
                    <span className="font-mono text-base font-bold text-sky-300">PKR</span>
                    <span className="font-heading text-5xl font-extrabold tracking-tight text-white">
                      {lowestFare}
                    </span>
                    <span className="text-xs font-medium text-slate-300">
                      {t('passPerRide')}
                    </span>
                  </div>
                </div>

                {/* Pass Footer Metadata */}
                <div className="relative flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-4">
                    <div>
                      <p className="text-[10px] text-slate-400 uppercase">
                        {t('passFleetsCovered')}
                      </p>
                      <p className="font-mono text-sm font-bold text-white">{totalFleets}</p>
                    </div>
                    <div className="h-6 w-px bg-white/15" aria-hidden="true" />
                    <div>
                      <p className="text-[10px] text-slate-400 uppercase">
                        {t('passActiveRoutes')}
                      </p>
                      <p className="font-mono text-sm font-bold text-white">{totalRoutes}+</p>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-sky-100 ring-1 ring-white/15">
                    <CreditCard className="h-3 w-3" aria-hidden="true" />
                    <span>{t('passPaymentNote')}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Overlapping Floating 4-Metric Snapshot Dock */}
        <div className="relative z-10 mx-auto -mt-12 max-w-[1160px] px-3 sm:px-6">
          <div className="grid grid-cols-2 gap-3 rounded-[26px] border border-[#e0e5eb] bg-white/95 p-3 shadow-[0_22px_55px_-18px_rgba(15,19,26,0.18)] backdrop-blur-md lg:grid-cols-4 lg:gap-4 lg:p-4">
            <div className="rounded-2xl bg-[#f8fafc] p-4">
              <div className="flex items-center justify-between text-[#0476af]">
                <span className="text-[11px] font-bold tracking-wide text-[#5a6272] uppercase">
                  {t('metricLowestLabel')}
                </span>
                <Ticket className="h-4 w-4 shrink-0" aria-hidden="true" />
              </div>
              <p className="font-heading mt-1.5 text-2xl font-extrabold text-[#0f131a]" dir="ltr">
                PKR {lowestFare}
              </p>
              <p className="mt-0.5 text-xs text-[#5a6272]">{t('metricLowestSub')}</p>
            </div>

            <div className="rounded-2xl bg-[#f8fafc] p-4">
              <div className="flex items-center justify-between text-emerald-600">
                <span className="text-[11px] font-bold tracking-wide text-[#5a6272] uppercase">
                  {t('metricAcLabel')}
                </span>
                <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
              </div>
              <p className="font-heading mt-1.5 text-2xl font-extrabold text-[#0f131a]" dir="ltr">
                PKR {acMin}–{acMax}
              </p>
              <p className="mt-0.5 text-xs text-[#5a6272]">{t('metricAcSub')}</p>
            </div>

            <div className="rounded-2xl bg-[#f8fafc] p-4">
              <div className="flex items-center justify-between text-indigo-600">
                <span className="text-[11px] font-bold tracking-wide text-[#5a6272] uppercase">
                  {t('metricFleetsLabel')}
                </span>
                <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
              </div>
              <p className="font-heading mt-1.5 text-2xl font-extrabold text-[#0f131a]">
                {totalFleets}
              </p>
              <p className="mt-0.5 text-xs text-[#5a6272]">
                {t('metricFleetsSub', { routes: totalRoutes })}
              </p>
            </div>

            <div className="rounded-2xl bg-pink-50/70 p-4">
              <div className="flex items-center justify-between text-pink-600">
                <span className="text-[11px] font-bold tracking-wide text-pink-700 uppercase">
                  {t('metricPinkLabel')}
                </span>
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              </div>
              <p className="font-heading mt-1.5 text-2xl font-extrabold text-[#0f131a]" dir="ltr">
                {pinkFareLabel}
              </p>
              <p className="mt-0.5 text-xs text-pink-700/80">{t('metricPinkSub')}</p>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          INTERACTIVE CLIENT EXPERIENCE
          (Commute Calculator + Route Fare Lookup + Fleet Explorer + Bento + FAQ)
         ===================================================================== */}
      <FaresExperience categories={categories} />
    </div>
  );
}
