import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowRight, Compass, Map, Navigation } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { KarachiBusMap } from '@/components/plan/KarachiBusMap';

export const revalidate = 3600;

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const t = await getTranslations({ locale, namespace: 'planner' });

  return {
    title: `${t('mapTitle')} — Manzil منزل`,
    description: t('mapSubtitle'),
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/map` : `${siteUrl}/map`,
      languages: {
        en: `${siteUrl}/map`,
        ur: `${siteUrl}/ur/map`
      }
    },
    openGraph: {
      title: `${t('mapTitle')} — Manzil منزل`,
      description: t('mapSubtitle')
    }
  };
}

export default async function TransitMapPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const [t, tHome, tMap] = await Promise.all([
    getTranslations('planner'),
    getTranslations('home'),
    getTranslations('mapPage')
  ]);

  return (
    <div className="mx-auto max-w-[1280px] space-y-3.5 px-3 py-3 sm:space-y-8 sm:px-6 sm:py-8 lg:px-8">
      {/* =====================================================================
          MOBILE-ONLY COMPACT HEADER (Keeps interactive map immediately visible)
         ===================================================================== */}
      <div className="space-y-2.5 px-1 sm:hidden">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="font-mono-eyebrow inline-flex items-center gap-1.5 text-[10px] text-[#0476af]">
              <Map className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{t('mapEyebrow')}</span>
            </p>
            <h1 className="font-jakarta text-xl font-bold leading-tight tracking-tight text-[#0f131a]">
              {t('mapTitle')}
            </h1>
          </div>

          <Link
            href="/plan"
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-[#0476af] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#03608f]"
          >
            <Navigation className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{tHome('heroCtaPrimaryShort')}</span>
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#5a6272]">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-2.5 py-1">
            <span className="font-bold text-[#0476af]">23</span>
            <span>{tMap('corridorsStat')}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-2.5 py-1">
            <span className="font-bold text-[#0476af]">5</span>
            <span>{tMap('fleetsStat')}</span>
          </span>
        </div>
      </div>

      {/* =====================================================================
          DARK ATMOSPHERIC TRANSIT MAP HERO BANNER (Tablet & Desktop)
         ===================================================================== */}
      <section
        className="relative hidden overflow-hidden rounded-[24px] border border-white/10 px-5 py-8 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.45)] sm:block sm:rounded-[32px] sm:px-10 sm:py-12 lg:px-14"
        style={{
          background:
            'radial-gradient(640px 440px at 92% 14%, rgba(4, 118, 175, 0.52), rgba(4, 118, 175, 0.14) 50%, transparent 74%), radial-gradient(460px 320px at 12% 95%, rgba(16, 185, 129, 0.16), transparent 65%), #0a0d12'
        }}
      >
        <div
          aria-hidden="true"
          dir="ltr"
          className="font-heading text-stroke-dark pointer-events-none absolute end-10 top-8 hidden select-none pe-4 text-[88px] font-black italic leading-none opacity-40 lg:block xl:text-[108px]"
        >
          Map
        </div>

        <div className="relative z-10 flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <div className="max-w-2xl space-y-4">
            <p className="font-mono-eyebrow inline-flex items-center gap-2 text-[#38bdf8]">
              <Map className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('mapEyebrow')}</span>
            </p>

            <h1 className="font-jakarta text-3xl font-bold leading-[1.1] tracking-tight sm:text-4xl lg:text-5xl">
              <span className="block text-white">{tMap('heroLine1')}</span>
              <span className="block text-[#7dd3fc]">{tMap('heroLine2')}</span>
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
              {t('mapSubtitle')}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                href="/plan"
                className="inline-flex min-h-[46px] items-center gap-2.5 rounded-full bg-[#0476af] py-2 pe-2.5 ps-5 text-sm font-semibold text-white shadow-lg shadow-[#0476af]/30 transition-all hover:bg-[#0588c9]"
              >
                <Navigation className="h-4 w-4" aria-hidden="true" />
                <span>{tHome('heroCtaPrimary')}</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#0476af]">
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                </span>
              </Link>

              <Link
                href="/routes"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 py-2 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/20"
              >
                <Compass className="h-4 w-4 text-[#7dd3fc]" aria-hidden="true" />
                <span>{tHome('heroCtaSecondary')}</span>
              </Link>
            </div>
          </div>

          {/* Right Live Map Coverage Pills */}
          <div className="grid shrink-0 grid-cols-2 gap-2.5 sm:gap-4 lg:w-[290px]">
            <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 text-center backdrop-blur-md sm:px-4 sm:py-4">
              <div className="font-heading text-2xl font-bold text-[#7dd3fc] sm:text-3xl">23</div>
              <div className="mt-0.5 text-[11px] font-medium text-white/70 sm:mt-1 sm:text-xs">
                {tMap('corridorsStat')}
              </div>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 text-center backdrop-blur-md sm:px-4 sm:py-4">
              <div className="font-heading text-2xl font-bold text-[#7dd3fc] sm:text-3xl">5</div>
              <div className="mt-0.5 text-[11px] font-medium text-white/70 sm:mt-1 sm:text-xs">{tMap('fleetsStat')}</div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          INTERACTIVE KARACHI BUS CORRIDORS MAP
         ===================================================================== */}
      <KarachiBusMap />
    </div>
  );
}
