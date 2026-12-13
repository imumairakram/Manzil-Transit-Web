import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PlannerClient } from '@/components/plan/PlannerClient';
import { KarachiBusMap } from '@/components/plan/KarachiBusMap';
import { Skeleton } from '@/components/ui/Skeleton';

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
  const t = await getTranslations('planner');

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div className="space-y-1.5">
        <p className="font-mono-eyebrow text-[#0476af]">{t('eyebrow')}</p>
        <h1 className="font-heading text-3xl font-bold tracking-tight text-[#0f131a] sm:text-4xl">
          {t('title')}
        </h1>
        <p className="text-sm text-[#5a6272] sm:text-base">{t('subtitle')}</p>
      </div>

      <Suspense fallback={<Skeleton className="h-48 w-full" />}>
        <PlannerClient />
      </Suspense>

      <KarachiBusMap />
    </div>
  );
}
