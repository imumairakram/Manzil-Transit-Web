import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowRight, Bookmark, Compass, HardDrive, Navigation } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { SavedClient } from '@/components/saved/SavedClient';

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const t = await getTranslations({ locale, namespace: 'saved' });

  return {
    title: `${t('title')} — Manzil منزل`,
    description: t('subtitle'),
    robots: { index: false, follow: true },
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/saved` : `${siteUrl}/saved`,
      languages: {
        en: `${siteUrl}/saved`,
        ur: `${siteUrl}/ur/saved`
      }
    }
  };
}

export default async function SavedPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('saved');

  return (
    <div className="mx-auto max-w-[1280px] space-y-5 px-3 py-3 sm:space-y-8 sm:px-6 sm:py-8 lg:px-8">
      {/* =====================================================================
          MOBILE-ONLY COMPACT HEADER (Keeps saved items immediately visible)
         ===================================================================== */}
      <section className="space-y-2.5 px-1 sm:hidden">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="font-mono-eyebrow inline-flex items-center gap-1.5 text-[10px] text-[#0476af]">
              <Bookmark className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{t('eyebrow')}</span>
            </p>
            <h1 className="font-jakarta text-2xl font-bold leading-tight tracking-tight text-[#0f131a]">
              {t('title')}
            </h1>
          </div>

          <Link
            href="/plan"
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-[#0476af] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#03608f]"
          >
            <Navigation className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t('planTrip')}</span>
          </Link>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-3 py-1 text-[11px] font-semibold text-[#5a6272]">
          <HardDrive className="h-3 w-3 shrink-0 text-[#0476af]" aria-hidden="true" />
          <span>{t('localBadge')}</span>
        </span>
      </section>

      {/* =====================================================================
          DESKTOP DARK ATMOSPHERIC HERO BANNER (Tablet & Desktop)
         ===================================================================== */}
      <section
        className="relative hidden overflow-hidden rounded-[32px] border border-white/10 px-10 py-12 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.45)] sm:block lg:px-14"
        style={{
          background:
            'radial-gradient(620px 420px at 92% 14%, rgba(4, 118, 175, 0.52), rgba(4, 118, 175, 0.14) 50%, transparent 74%), radial-gradient(440px 300px at 10% 95%, rgba(16, 185, 129, 0.16), transparent 65%), #0a0d12'
        }}
      >
        <div
          aria-hidden="true"
          dir="ltr"
          className="font-heading text-stroke-dark pointer-events-none absolute end-10 top-8 hidden select-none pe-4 text-[88px] font-black italic leading-none opacity-40 lg:block xl:text-[106px]"
        >
          Saved
        </div>

        <div className="relative z-10 max-w-2xl space-y-4">
          <p className="font-mono-eyebrow inline-flex items-center gap-2 text-[#38bdf8]">
            <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('eyebrow')}</span>
          </p>

          <h1 className="font-jakarta text-3xl font-bold leading-[1.12] tracking-tight sm:text-4xl lg:text-[42px]">
            <span className="block text-white">{t('heroLine1')}</span>
            <span className="block text-[#7dd3fc]">{t('heroLine2')}</span>
          </h1>

          <p className="max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
            {t('subtitle')}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/plan"
              className="inline-flex min-h-[46px] items-center gap-2.5 rounded-full bg-[#0476af] py-2 pe-2.5 ps-5 text-sm font-semibold text-white shadow-lg shadow-[#0476af]/30 transition-all hover:bg-[#0588c9]"
            >
              <Navigation className="h-4 w-4" aria-hidden="true" />
              <span>{t('planTrip')}</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#0476af]">
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              </span>
            </Link>

            <Link
              href="/routes"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 py-2 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/20"
            >
              <Compass className="h-4 w-4 text-[#7dd3fc]" aria-hidden="true" />
              <span>{t('exploreRoutes')}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* =====================================================================
          INTERACTIVE SAVED ITEMS MANAGER
         ===================================================================== */}
      <SavedClient />
    </div>
  );
}
