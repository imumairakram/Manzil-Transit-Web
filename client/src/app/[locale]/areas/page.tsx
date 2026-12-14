import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowRight, MapPin } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { getStopsSummary } from '@/lib/api';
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
  const [t, tHome, stopRes] = await Promise.all([
    getTranslations('areas'),
    getTranslations('home'),
    getStopsSummary(lang)
  ]);

  const stops = stopRes?.stops ?? [];
  const totalStops = stopRes?.count ?? (stops.length || networkStatsFallback.mappedStops);
  const majorHubsCount =
    stops.length > 0
      ? stops.filter((s) => s.routeCount >= 5).length
      : networkStatsFallback.majorHubs;

  return (
    <div className="mx-auto max-w-[1280px] space-y-10 px-4 py-8 sm:px-6 lg:px-8">
      {/* =====================================================================
          DARK GLOWING AREAS HERO BANNER (Home & Routes Consistent Style)
         ===================================================================== */}
      <section
        className="relative overflow-hidden rounded-[32px] border border-white/10 px-6 py-10 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.45)] sm:px-10 sm:py-12 lg:px-14"
        style={{
          background:
            'radial-gradient(620px 440px at 94% 12%, rgba(4, 118, 175, 0.5), rgba(4, 118, 175, 0.14) 48%, transparent 74%), radial-gradient(460px 320px at 100% 100%, rgba(14, 165, 233, 0.16), transparent 65%), #0a0d12'
        }}
      >
        <div className="relative z-10 flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-4">
            <p className="font-mono-eyebrow inline-flex items-center gap-2 text-[#38bdf8]">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('eyebrow')}</span>
            </p>

            <h1 className="font-heading text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl lg:text-4xl">
              {t('title')}
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
              {t('subtitle')}
            </p>

            <div className="pt-1">
              <Link
                href="/plan"
                className="inline-flex min-h-[48px] items-center gap-2.5 rounded-full bg-[#0476af] py-2 pe-2.5 ps-5 text-sm font-semibold text-white shadow-lg shadow-[#0476af]/30 transition-all hover:bg-[#0588c9]"
              >
                <span>{tHome('heroCtaPrimary')}</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#0476af]">
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                </span>
              </Link>
            </div>
          </div>

          {/* Right Live Stats Dark Glass Pills */}
          <div className="grid shrink-0 grid-cols-2 gap-3 sm:gap-4 lg:w-[270px]">
            <div className="rounded-2xl border border-white/15 bg-white/10 px-5 py-4 text-center backdrop-blur-md">
              <div className="font-heading text-3xl font-bold text-[#7dd3fc]">
                {totalStops}
              </div>
              <div className="mt-1 text-xs font-medium text-white/70">{t('totalStopsStat')}</div>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 px-5 py-4 text-center backdrop-blur-md">
              <div className="font-heading text-3xl font-bold text-[#7dd3fc]">
                {majorHubsCount}
              </div>
              <div className="mt-1 text-xs font-medium text-white/70">{t('majorHubsStat')}</div>
            </div>
          </div>
        </div>
      </section>

      <AreasClient stops={stops} />
    </div>
  );
}
