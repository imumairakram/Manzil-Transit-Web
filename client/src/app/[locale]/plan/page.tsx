import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowRight, Bus, GitBranch, Map, MapPin, Navigation, Search, ShieldCheck } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { getCategories, getRoutesSummary, getStopsSummary } from '@/lib/api';
import { networkStatsFallback } from '@/lib/site';
import { PlannerClient } from '@/components/plan/PlannerClient';
import { Skeleton } from '@/components/ui/Skeleton';

export const revalidate = 60;

export async function generateMetadata({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const sp = await searchParams;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const t = await getTranslations({ locale, namespace: 'planner' });
  const hasQuery = Boolean(sp.from || sp.to);

  return {
    title: `${t('title')} — Manzil منزل`,
    description: t('subtitle'),
    ...(hasQuery ? { robots: { index: false, follow: true } } : {}),
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/plan` : `${siteUrl}/plan`,
      languages: {
        en: `${siteUrl}/plan`,
        ur: `${siteUrl}/ur/plan`
      }
    }
  };
}

export default async function PlanPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const lang = locale === 'ur' ? 'ur' : 'en';

  const [t, tHome, catRes, routeRes, stopRes] = await Promise.all([
    getTranslations('planner'),
    getTranslations('home'),
    getCategories(lang),
    getRoutesSummary(),
    getStopsSummary(lang)
  ]);

  const categories = (catRes?.categories ?? []).filter((c) => (c.routeCount || 0) > 0);
  const routesFromCats =
    catRes && categories.length > 0
      ? categories.reduce((sum, c) => sum + (c.routeCount || 0), 0)
      : null;
  const totalRoutes = routeRes?.total ?? routesFromCats ?? networkStatsFallback.activeRoutes;
  const totalStops = stopRes?.count ?? networkStatsFallback.mappedStops;

  const smartTips = [
    {
      title: t('tip1Title'),
      desc: t('tip1Desc'),
      Icon: GitBranch,
      iconBg: 'bg-sky-50 text-[#0476af]',
      wash: 'radial-gradient(240px 160px at 100% 0%, rgba(4, 118, 175, 0.12), transparent 72%)'
    },
    {
      title: t('tip2Title'),
      desc: t('tip2Desc'),
      Icon: Search,
      iconBg: 'bg-emerald-50 text-emerald-600',
      wash: 'radial-gradient(240px 160px at 100% 0%, rgba(16, 185, 129, 0.12), transparent 72%)'
    },
    {
      title: t('tip3Title'),
      desc: t('tip3Desc'),
      Icon: ShieldCheck,
      iconBg: 'bg-pink-50 text-pink-600',
      wash: 'radial-gradient(240px 160px at 100% 0%, rgba(219, 39, 119, 0.12), transparent 72%)'
    }
  ];

  return (
    <div className="mx-auto max-w-[1280px] space-y-10 px-4 py-5 sm:space-y-12 sm:px-6 sm:py-8 lg:px-8">
      {/* =====================================================================
          SECTION 1: MOBILE-ONLY COMPACT TITLE + DESKTOP DARK HERO BANNER
         ===================================================================== */}
      <div className="relative">
        {/* Clean Mobile-Only Header Above Search Dock */}
        <div className="mb-4 space-y-1 px-1 md:hidden">
          <p className="font-mono-eyebrow inline-flex items-center gap-1.5 text-[11px] text-[#0476af]">
            <Navigation className="h-3 w-3" aria-hidden="true" />
            <span>{t('eyebrow')}</span>
          </p>
          <h2 className="font-jakarta text-2xl font-bold tracking-tight text-[#0f131a]">
            {t('title')}
          </h2>
        </div>

        {/* Desktop & Tablet Dark Atmospheric Hero Banner */}
        <section
          className="relative hidden overflow-hidden rounded-[32px] border border-white/10 px-10 pb-20 pt-11 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.45)] md:block lg:px-14"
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
            Transit
          </div>

          <div className="relative z-10 flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <div className="max-w-2xl space-y-4">
              <p className="font-mono-eyebrow inline-flex items-center gap-2 text-[#38bdf8]">
                <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('eyebrow')}</span>
              </p>

              <h1 className="font-jakarta text-3xl font-bold leading-[1.1] tracking-tight sm:text-4xl lg:text-5xl">
                <span className="block text-white">{t('heroLine1')}</span>
                <span className="block text-[#7dd3fc]">{t('heroLine2')}</span>
              </h1>

              <p className="max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
                {t('subtitle')}
              </p>

              {/* Feature Capability Pills (Hidden on small phones to keep hero crisp) */}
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
                  <GitBranch className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                  <span>{t('heroStatDirect')}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-pink-400/30 bg-pink-500/15 px-3.5 py-1.5 text-xs font-medium text-pink-200 backdrop-blur-md">
                  <ShieldCheck className="h-3.5 w-3.5 text-pink-300" aria-hidden="true" />
                  <span>{t('heroStatPink')}</span>
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Floating Trip Command Dock + Dynamic Results (Overlaps dark hero on md+ only) */}
        <div className="relative z-20 mx-auto md:-mt-10 md:px-5 lg:px-6">
          <Suspense
            fallback={
              <div className="rounded-[28px] border border-[#e0e5eb] bg-white p-6 shadow-xl">
                <Skeleton className="h-44 w-full rounded-2xl" />
              </div>
            }
          >
            <PlannerClient />
          </Suspense>
        </div>
      </div>

      {/* =====================================================================
          SECTION 2: SMART TRIP FEATURES BENTO STRIP (Hidden on mobile)
         ===================================================================== */}
      <section className="hidden space-y-5 border-t border-[#e0e5eb] pt-10 md:block">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <h2 className="font-heading text-xl font-bold tracking-tight text-[#0f131a] sm:text-2xl">
            {t('quickTipsTitle')}
          </h2>

          <Link
            href="/map"
            className="inline-flex min-h-[42px] w-fit items-center gap-2 rounded-full border border-[#e0e5eb] bg-white px-4 py-2 text-xs font-semibold text-[#0476af] shadow-2xs transition-all hover:border-[#0476af] hover:bg-[#0476af] hover:text-white sm:text-sm"
          >
            <Map className="h-4 w-4" aria-hidden="true" />
            <span>{t('mapTitle')}</span>
            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {smartTips.map(({ title, desc, Icon, iconBg, wash }) => (
            <div
              key={title}
              className="card-clean flex flex-col gap-3.5 p-6"
              style={{ backgroundImage: wash }}
            >
              <span
                className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl ${iconBg}`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="font-heading text-base font-bold text-[#0f131a]">{title}</h3>
              <p className="text-sm leading-relaxed text-[#5a6272]">{desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
