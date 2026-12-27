import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getStopsSummary } from '@/lib/api';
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
  const [t, stopRes] = await Promise.all([
    getTranslations('areas'),
    getStopsSummary(lang)
  ]);

  const stops = stopRes?.stops ?? [];

  return (
    <div
      className="overflow-x-clip pb-12 pt-8 sm:pb-16 sm:pt-12"
      style={{ backgroundColor: '#f7f9fc' }}
    >
      <div className="mx-auto max-w-[1280px] space-y-6 px-4 sm:space-y-8 sm:px-6 lg:px-8">
        {/* Clean Minimal Heading (Matches Reference Style) */}
        <header className="space-y-2.5 text-start">
          <h1
            className="font-jakarta font-extrabold text-[#0f131a]"
            style={{
              fontSize: 'clamp(2rem, 4.2vw, 3.1rem)',
              lineHeight: 1.08,
              letterSpacing: '-0.032em'
            }}
          >
            <span>{t('heroLine1')} </span>
            <span className="text-[#0476af]">{t('heroLine2')}</span>
          </h1>
          <p className="text-sm text-[#5a6272] sm:text-base">{t('subtitle')}</p>
        </header>

        <AreasClient stops={stops} />
      </div>
    </div>
  );
}
