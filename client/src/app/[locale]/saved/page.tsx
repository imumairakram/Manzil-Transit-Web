import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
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
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text)] md:text-3xl">{t('title')}</h1>
        <p className="text-sm text-[var(--color-muted)]">{t('subtitle')}</p>
      </div>
      <SavedClient />
    </div>
  );
}
