import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getCategories } from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';

export const revalidate = 3600;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const t = await getTranslations({ locale, namespace: 'static' });
  return {
    title: `${t('faresTitle')} — Manzil منزل`,
    description: t('faresSubtitle'),
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/fares` : `${siteUrl}/fares`,
      languages: { en: `${siteUrl}/fares`, ur: `${siteUrl}/ur/fares` }
    }
  };
}

export default async function FaresPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const lang = locale === 'ur' ? 'ur' : 'en';
  const [t, catRes] = await Promise.all([getTranslations('static'), getCategories(lang)]);
  const categories = catRes?.categories ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text)] md:text-3xl">{t('faresTitle')}</h1>
        <p className="text-sm text-[var(--color-muted)]">{t('faresSubtitle')}</p>
      </div>
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-start text-sm">
          <thead className="border-b border-[var(--color-border)] bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-start font-semibold">{t('colCategory')}</th>
              <th className="px-4 py-3 text-start font-semibold">{t('colFare')}</th>
              <th className="px-4 py-3 text-start font-semibold">{t('colRoutes')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {categories.map((c) => (
              <tr key={c._id}>
                <td className="px-4 py-3">
                  <Badge categoryKey={c.key} label={c.displayName || c.name} />
                </td>
                <td className="px-4 py-3 font-medium">
                  <bdi dir="ltr">
                    {c.fareRange.min === c.fareRange.max
                      ? `PKR ${c.fareRange.min}`
                      : `PKR ${c.fareRange.min}–${c.fareRange.max}`}
                  </bdi>
                </td>
                <td className="px-4 py-3">{c.routeCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
