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

  return (
    <div className="mx-auto max-w-[1280px] space-y-8 px-4 py-5 sm:space-y-10 sm:px-6 sm:py-8 lg:px-8">
      {/* =====================================================================
          MOBILE-ONLY COMPACT TITLE + DESKTOP DARK AREAS HERO (Matches Routes)
         ===================================================================== */}
      <div className="relative">
        {/* Clean Mobile-Only Header Above Search Dock */}
        <div className="mb-4 space-y-1 px-1 md:hidden">
          <p className="font-mono-eyebrow inline-flex items-center gap-1.5 text-[11px] text-[#0476af]">
            <MapPin className="h-3 w-3" aria-hidden="true" />
            <span>{t('eyebrow')}</span>
          </p>
          <h2 className="font-jakarta text-2xl font-bold tracking-tight text-[#0f131a]">
            {t('title')}
          </h2>
        </div>

        {/* Desktop & Tablet Dark Atmospheric Hero Banner */}
        <section
          className="relative hidden overflow-hidden rounded-[32px] border border-white/10 px-10 pb-24 pt-12 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.45)] md:block lg:px-14"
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
            Areas
          </div>

          <div className="relative z-10 max-w-2xl space-y-4">
            <p className="font-mono-eyebrow inline-flex items-center gap-2 text-[#38bdf8]">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('eyebrow')}</span>
            </p>

            <h1 className="font-jakarta text-3xl font-bold leading-[1.1] tracking-tight sm:text-4xl lg:text-5xl">
              <span className="block text-white">{t('heroLine1')}</span>
              <span className="block text-[#7dd3fc]">{t('heroLine2')}</span>
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
              {t('subtitle')}
            </p>

            {/* Live Network Metric Pills (Hidden on small phones to keep hero crisp) */}
            <div className="hidden flex-wrap items-center gap-2 pt-1 sm:flex">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md">
                <MapPin className="h-3.5 w-3.5 text-[#7dd3fc]" aria-hidden="true" />
                <span>
                  {totalStops} {t('totalStopsStat')}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md">
                <Compass className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                <span>
                  {majorHubsCount} {t('majorHubsStat')}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md">
                <Bus className="h-3.5 w-3.5 text-[#7dd3fc]" aria-hidden="true" />
                <span>
                  {totalRoutes} {tHome('statsRoutes')}
                </span>
              </span>
            </div>
          </div>
        </section>

        {/* Floating Search Dock + Hubs & Directory (Overlaps dark hero on md+ only) */}
        <div className="relative z-20 mx-auto md:-mt-12 md:px-6 lg:px-8">
          <AreasClient stops={stops} />
        </div>
      </div>
    </div>
  );
}
