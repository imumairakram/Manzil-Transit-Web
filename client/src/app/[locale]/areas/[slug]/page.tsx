import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { MapPin } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { getCategories, getStopBySlug, getTopStopSlugs } from '@/lib/api';
import { RouteCard } from '@/components/routes/RouteCard';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import type { RouteItem } from '@/types/transit';

export const revalidate = 3600;
export const dynamicParams = true;

export async function generateStaticParams() {
  const slugs = await getTopStopSlugs(100);
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const lang = locale === 'ur' ? 'ur' : 'en';
  const stop = await getStopBySlug(slug, lang);

  if (!stop) {
    return { title: 'Area Not Found — Manzil منزل' };
  }

  const name = stop.displayName || stop.name;
  const title = `${name} Bus Routes — Manzil منزل`;
  const description = `${stop.routeCount} bus routes pass through ${name} in Karachi.`;

  return {
    title,
    description,
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/areas/${slug}` : `${siteUrl}/areas/${slug}`,
      languages: {
        en: `${siteUrl}/areas/${slug}`,
        ur: `${siteUrl}/ur/areas/${slug}`
      }
    },
    openGraph: { title, description }
  };
}

export default async function AreaDetailPage({
  params
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const lang = locale === 'ur' ? 'ur' : 'en';

  const [stop, catRes, tAreas, tRoutes] = await Promise.all([
    getStopBySlug(slug, lang),
    getCategories(lang),
    getTranslations('areas'),
    getTranslations('routes')
  ]);

  if (!stop) {
    notFound();
  }

  const catMap = new Map((catRes?.categories ?? []).map((c) => [c.key, c.displayName || c.name]));
  const displayName = stop.displayName || stop.name;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: siteUrl },
      { '@type': 'ListItem', position: 2, name: 'Areas', item: `${siteUrl}/areas` },
      { '@type': 'ListItem', position: 3, name: displayName, item: `${siteUrl}/areas/${stop.slug}` }
    ]
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <Link href="/areas" className="inline-block text-sm font-medium text-[var(--color-primary)] hover:underline">
        ← {tAreas('backToAreas')}
      </Link>

      <Card className="space-y-4">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-bold text-[var(--color-text)] md:text-3xl">
            <MapPin className="h-6 w-6 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
            <span>{displayName}</span>
          </h1>
          <p className="text-sm font-medium text-[var(--color-muted)]">
            {tAreas('routesPassThrough', { count: stop.routeCount })}
          </p>
          {stop.aliases && stop.aliases.length > 0 && (
            <p className="text-xs text-[var(--color-muted)]">
              {tAreas('aliases')}: {stop.aliases.join(', ')}
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-3">
          <Link href={`/plan?from=${encodeURIComponent(stop.slug)}`}>
            <Button type="button">{tAreas('planFrom')}</Button>
          </Link>
          <Link href={`/plan?to=${encodeURIComponent(stop.slug)}`}>
            <Button variant="secondary" type="button">
              {tAreas('planTo')}
            </Button>
          </Link>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(stop.routes || []).map((r) => {
          const fareText =
            r.fare.min === r.fare.max ? `${r.fare.min}` : `${r.fare.min}–${r.fare.max}`;
          const routeObj: RouteItem = {
            ...r,
            routeId: 0,
            stops: [],
            isBidirectional: true,
            isActive: true
          };
          return (
            <RouteCard
              key={r._id}
              route={routeObj}
              categoryLabel={catMap.get(r.category) || r.categoryName}
              estFareLabel={tRoutes('estFare', { fare: fareText })}
              stopsLabel={tRoutes('stopsCount', { count: r.stopCount })}
              womenOnlyLabel={tRoutes('womenOnlyBadge')}
            />
          );
        })}
      </div>
    </div>
  );
}
