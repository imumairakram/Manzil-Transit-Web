import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Bus, GitBranch, MapPin, Navigation, ShieldCheck } from 'lucide-react';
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

  const heroHeader = (
    <section className="space-y-4 text-start sm:space-y-5">
      <span
        className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em]"
        style={{
          backgroundColor: '#e8f5fd',
          border: '1px solid #bae6fd',
          color: '#0369a1'
        }}
      >
        <Navigation className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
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

      {/* 4 Matching Pill Badges (Desktop & Tablet) */}
      <div className="hidden flex-wrap items-center gap-2 pt-0.5 sm:flex sm:gap-2.5">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold sm:text-[13px]"
          style={{
            minHeight: '36px',
            backgroundColor: '#e8fbf3',
            border: '1px solid #b7ebd4',
            color: '#0c7a52'
          }}
        >
          <GitBranch className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t('heroStatDirect')}</span>
        </span>
        <span
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#0f131a] sm:text-[13px]"
          style={{ minHeight: '36px', border: '1px solid #e0e5eb' }}
        >
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0476af]" aria-hidden="true" />
          <span>
            {totalStops} {tHome('statsStops')}
          </span>
        </span>
        <span
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#0f131a] sm:text-[13px]"
          style={{ minHeight: '36px', border: '1px solid #e0e5eb' }}
        >
          <Bus className="h-3.5 w-3.5 shrink-0 text-[#0476af]" aria-hidden="true" />
          <span>
            {totalRoutes} {tHome('statsRoutes')}
          </span>
        </span>
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold sm:text-[13px]"
          style={{
            minHeight: '36px',
            backgroundColor: '#fdf2f6',
            border: '1px solid #fbcfe8',
            color: '#9d174d'
          }}
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-pink-600" aria-hidden="true" />
          <span>{t('heroStatPink')}</span>
        </span>
      </div>
    </section>
  );

  return (
    <div
      className="overflow-x-clip pb-10 pt-2 sm:pb-14 sm:pt-4 lg:pt-5"
      style={{ backgroundColor: '#f7f9fc' }}
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <Suspense
          fallback={
            <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-10">
              <div>{heroHeader}</div>
              <div
                className="rounded-[28px] bg-white p-6"
                style={{
                  border: '1px solid #e6ebf1',
                  boxShadow: '0 24px 64px -22px rgba(15, 19, 26, 0.12)'
                }}
              >
                <Skeleton className="h-72 w-full rounded-2xl" />
              </div>
            </div>
          }
        >
          <PlannerClient heroSlot={heroHeader} />
        </Suspense>
      </div>
    </div>
  );
}
