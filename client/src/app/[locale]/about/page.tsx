import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Card } from '@/components/ui/Card';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const t = await getTranslations({ locale, namespace: 'static' });
  return {
    title: `${t('aboutTitle')} — Manzil منزل`,
    description: t('aboutBody'),
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/about` : `${siteUrl}/about`,
      languages: { en: `${siteUrl}/about`, ur: `${siteUrl}/ur/about` }
    }
  };
}

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('static');
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Card className="space-y-4">
        <h1 className="text-2xl font-bold text-[var(--color-text)]">{t('aboutTitle')}</h1>
        <p className="text-sm text-[var(--color-muted)]">{t('aboutBody')}</p>
        <p className="text-xs text-[var(--color-muted)]">{t('aboutDataSource')}</p>
      </Card>
    </div>
  );
}
