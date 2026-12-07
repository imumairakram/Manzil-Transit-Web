import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Card } from '@/components/ui/Card';
import { siteConfig } from '@/lib/site';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const t = await getTranslations({ locale, namespace: 'static' });
  return {
    title: `${t('contactTitle')} — Manzil منزل`,
    description: t('contactBody'),
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/contact` : `${siteUrl}/contact`,
      languages: { en: `${siteUrl}/contact`, ur: `${siteUrl}/ur/contact` }
    }
  };
}

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('static');
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Card className="space-y-4">
        <h1 className="text-2xl font-bold text-[var(--color-text)]">{t('contactTitle')}</h1>
        <p className="text-sm text-[var(--color-muted)]">{t('contactBody')}</p>
        <ul className="space-y-2 text-sm">
          <li>
            <strong>{t('emailLabel')}:</strong>{' '}
            <a href={`mailto:${siteConfig.contactEmail}`} className="text-[var(--color-primary)] hover:underline">
              {siteConfig.contactEmail}
            </a>
          </li>
          <li>
            <strong>{t('whatsappLabel')}:</strong>{' '}
            <a href={siteConfig.whatsappUrl} className="text-[var(--color-primary)] hover:underline">
              <bdi dir="ltr">{siteConfig.whatsappNumber}</bdi>
            </a>
          </li>
          <li>
            <a href={siteConfig.reportIssueUrl} className="font-semibold text-[var(--color-primary)] hover:underline">
              {t('reportLabel')}
            </a>
          </li>
        </ul>
      </Card>
    </div>
  );
}
