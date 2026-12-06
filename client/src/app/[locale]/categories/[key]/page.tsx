import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/routing';
import { getAllCategoryKeys, getCategories, getRoutes } from '@/lib/api';
import { RouteCard } from '@/components/routes/RouteCard';
import { Badge } from '@/components/ui/Badge';

export const revalidate = 3600;

export async function generateStaticParams() {
  const keys = await getAllCategoryKeys();
  return keys.map((key) => ({ key }));
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string; key: string }>;
}): Promise<Metadata> {
  const { locale, key } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const lang = locale === 'ur' ? 'ur' : 'en';
  const catRes = await getCategories(lang);
  const cat = (catRes?.categories ?? []).find((c) => c.key === key);

  if (!cat) {
    return { title: 'Category Not Found — Manzil منزل' };
  }

  const name = cat.displayName || cat.name;
  const title = `${name} — Manzil منزل`;
  const description = `${name} (${cat.routeCount} routes, PKR ${cat.fareRange.min}–${cat.fareRange.max})`;

  return {
    title,
    description,
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/categories/${key}` : `${siteUrl}/categories/${key}`,
      languages: {
        en: `${siteUrl}/categories/${key}`,
        ur: `${siteUrl}/ur/categories/${key}`
      }
    },
    openGraph: { title, description }
  };
}

export default async function CategoryPage({
  params
}: {
  params: Promise<{ locale: string; key: string }>;
}) {
  const { locale, key } = await params;
  setRequestLocale(locale);
  const lang = locale === 'ur' ? 'ur' : 'en';

  const [catRes, routesRes, t] = await Promise.all([
    getCategories(lang),
    getRoutes({ category: key, limit: 100 }),
    getTranslations('routes')
  ]);

  const cat = (catRes?.categories ?? []).find((c) => c.key === key);
  if (!cat) {
    notFound();
  }

  const displayName = cat.displayName || cat.name;
  const routes = routesRes?.routes ?? [];
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: siteUrl },
      { '@type': 'ListItem', position: 2, name: displayName, item: `${siteUrl}/categories/${key}` }
    ]
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <Link href="/routes" className="inline-block text-sm font-medium text-[var(--color-primary)] hover:underline">
        ← {t('backToRoutes')}
      </Link>

      <div className="space-y-2">
        <Badge categoryKey={cat.key} label={displayName} />
        <h1 className="text-2xl font-bold text-[var(--color-text)] md:text-3xl">{displayName}</h1>
        <p className="text-sm text-[var(--color-muted)]">
          {t('routesCount', { count: cat.routeCount })} · PKR{' '}
          {cat.fareRange.min === cat.fareRange.max
            ? cat.fareRange.min
            : `${cat.fareRange.min}–${cat.fareRange.max}`}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {routes.map((r) => {
          const fareText =
            r.fare.min === r.fare.max ? `${r.fare.min}` : `${r.fare.min}–${r.fare.max}`;
          return (
            <RouteCard
              key={r._id}
              route={r}
              categoryLabel={displayName}
              estFareLabel={t('estFare', { fare: fareText })}
              stopsLabel={t('stopsCount', { count: r.stopCount })}
              womenOnlyLabel={t('womenOnlyBadge')}
            />
          );
        })}
      </div>
    </div>
  );
}
