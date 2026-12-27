import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Bus, Compass, MapPin } from 'lucide-react';
import { getRoutesSummary, getStopsSummary } from '@/lib/api';
import { networkStatsFallback } from '@/lib/site';
import { AreasClient } from '@/components/areas/AreasClient';

export const revalidate = 60;

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const t = await getTranslations({ locale, namespace: 'areas' });

  return {
    title: `${t('title')} — Manzil منزل`,
    description: t('subtitle'),
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/areas` : `${siteUrl}/areas`,
      languages: {
        en: `${siteUrl}/areas`,
        ur: `${siteUrl}/ur/areas`
      }
    }
  };
}

export default async function AreasPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const lang = locale === 'ur' ? 'ur' : 'en';
  const [t, tHome, stopRes, routeRes] = await Promise.all([
    getTranslations('areas'),
    getTranslations('home'),
    getStopsSummary(lang),
    getRoutesSummary()
  ]);

  const stops = stopRes?.stops ?? [];
  const totalStops = stopRes?.count ?? (stops.length || networkStatsFallback.mappedStops);
  const majorHubsCount =
    stops.length > 0
      ? stops.filter((s) => s.routeCount >= 5).length
      : networkStatsFallback.majorHubs;
  const totalRoutes = routeRes?.total ?? networkStatsFallback.activeRoutes;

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
        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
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

      {/* 3 Matching Pill Badges (Desktop & Tablet) */}
      <div className="hidden flex-wrap items-center gap-2 pt-0.5 sm:flex sm:gap-2.5">
        <span
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#0f131a] sm:text-[13px]"
          style={{ minHeight: '36px', border: '1px solid #e0e5eb' }}
        >
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0f131a]" aria-hidden="true" />
          <span>
            {totalStops} {t('totalStopsStat')}
          </span>
        </span>
        <span
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#0f131a] sm:text-[13px]"
          style={{ minHeight: '36px', border: '1px solid #e0e5eb' }}
        >
          <Compass className="h-3.5 w-3.5 shrink-0 text-[#0f131a]" aria-hidden="true" />
          <span>
            {majorHubsCount} {t('majorHubsStat')}
          </span>
        </span>
        <span
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#0f131a] sm:text-[13px]"
          style={{ minHeight: '36px', border: '1px solid #e0e5eb' }}
        >
          <Bus className="h-3.5 w-3.5 shrink-0 text-[#0f131a]" aria-hidden="true" />
          <span>
            {totalRoutes} {tHome('statsRoutes')}
          </span>
        </span>
      </div>
    </section>
  );

  return (
    <div
      className="overflow-x-clip pb-12 pt-4 sm:pb-16 sm:pt-7 lg:pt-8"
      style={{ backgroundColor: '#f7f9fc' }}
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <AreasClient stops={stops} heroSlot={heroHeader} />
      </div>
    </div>
  );
}
