import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowRight, MapPin, Navigation } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { getAllRouteSlugs, getCategories, getRouteBySlug } from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SaveButton } from '@/components/saved/SaveButton';
import { siteConfig } from '@/lib/site';
import { sliceJourneySegment, toStopSlug } from '@/utils/routeSlice';

export const revalidate = 3600;
export const dynamicParams = true;
const AREA_PAGES_ENABLED = true;

export async function generateStaticParams() {
  const slugs = await getAllRouteSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const route = await getRouteBySlug(slug);

  if (!route) {
    return { title: 'Route Not Found — Manzil منزل' };
  }

  const title = `${route.code} (${route.origin.name} → ${route.destination.name}) — Manzil منزل`;
  const description = `${route.categoryName} route ${route.code} from ${route.origin.name} to ${route.destination.name} with ${route.stopCount} stops.`;

  return {
    title,
    description,
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/routes/${slug}` : `${siteUrl}/routes/${slug}`,
      languages: {
        en: `${siteUrl}/routes/${slug}`,
        ur: `${siteUrl}/ur/routes/${slug}`
      }
    },
    openGraph: { title, description }
  };
}

export default async function RouteDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const [{ locale, slug }, { from, to }] = await Promise.all([params, searchParams]);
  setRequestLocale(locale);
  const lang = locale === 'ur' ? 'ur' : 'en';

  const [route, catRes, t, tFooter] = await Promise.all([
    getRouteBySlug(slug),
    getCategories(lang),
    getTranslations('routes'),
    getTranslations('footer')
  ]);

  if (!route) {
    notFound();
  }

  const catMap = new Map((catRes?.categories ?? []).map((c) => [c.key, c.displayName || c.name]));
  const categoryLabel = catMap.get(route.category) || route.categoryName;
  const fareText =
    route.fare.min === route.fare.max ? `${route.fare.min}` : `${route.fare.min}–${route.fare.max}`;

  const hasSliceParams = Boolean(from && to);
  const slicedStops = hasSliceParams
    ? sliceJourneySegment(route.stops, from, to, route.isBidirectional)
    : route.stops;
  const isSliced = hasSliceParams && slicedStops.length > 0 && slicedStops.length <= route.stops.length;
  const displayedOrigin = isSliced ? slicedStops[0].name : route.origin.name;
  const displayedDestination = isSliced ? slicedStops[slicedStops.length - 1].name : route.destination.name;
  const displayedStopCount = isSliced ? Math.max(0, slicedStops.length - 1) : route.stopCount;

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: siteUrl },
      { '@type': 'ListItem', position: 2, name: 'Routes', item: `${siteUrl}/routes` },
      { '@type': 'ListItem', position: 3, name: route.code, item: `${siteUrl}/routes/${route.slug}` }
    ]
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {isSliced && from && to ? (
        <Link
          href={`/plan?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`}
          className="inline-block text-sm font-medium text-[var(--color-primary)] hover:underline"
        >
          ← {t('backToSearchResults')}
        </Link>
      ) : (
        <Link href="/routes" className="inline-block text-sm font-medium text-[var(--color-primary)] hover:underline">
          ← {t('backToRoutes')}
        </Link>
      )}

      {/* Header Card */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex min-h-[32px] items-center rounded-[8px] bg-[var(--color-primary)] px-3 py-1 text-sm font-bold text-white">
            <bdi dir="ltr">{route.code}</bdi>
          </span>
          <Badge categoryKey={route.category} label={categoryLabel} />
          {route.womenOnly && (
            <span className="rounded-full bg-pink-100 px-3 py-1 text-xs font-semibold text-pink-800">
              {t('womenOnlyBadge')}
            </span>
          )}
        </div>

        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold text-[var(--color-text)]">
          <span>{displayedOrigin}</span>
          <ArrowRight className="h-5 w-5 shrink-0 text-[var(--color-muted)] rtl:rotate-180" aria-hidden="true" />
          <span>{displayedDestination}</span>
        </h1>

        <div className="flex flex-wrap items-center gap-3 text-sm text-[var(--color-muted)]">
          <span className="rounded-full bg-slate-100 px-3 py-1 font-semibold text-[var(--color-text)]">
            {t('estFare', { fare: fareText })} ({t('estimated')})
          </span>
          <span className="inline-flex items-center gap-1 font-medium">
            <MapPin className="h-4 w-4" aria-hidden="true" />
            <span>
              {t.rich('stopsCountRich', {
                count: displayedStopCount,
                numTag: () => <bdi dir="ltr">{displayedStopCount}</bdi>
              })}
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link href="/plan">
            <Button type="button">
              <Navigation className="h-4 w-4" aria-hidden="true" />
              <span>{t('planWithRoute')}</span>
            </Button>
          </Link>
          <SaveButton
            item={{
              id: `route:${route.slug}`,
              type: 'route',
              slug: route.slug,
              label: `${route.code} (${route.origin.name} → ${route.destination.name})`
            }}
          />
        </div>
      </Card>

      {/* Ordered Stop Timeline */}
      <Card className="space-y-4">
        <h2 className="text-lg font-bold text-[var(--color-text)]">{t('stopsTimeline')}</h2>
        <ol className="relative space-y-4 border-s-2 border-[var(--color-border)] ps-6">
          {slicedStops.map((stop, idx) => {
            const isStart = idx === 0;
            const isEnd = idx === slicedStops.length - 1;
            const isEdge = isStart || isEnd;
            return (
              <li key={`${stop.stopId}-${stop.order}-${idx}`} className="relative flex flex-wrap items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`absolute -start-[31px] top-1.5 h-3.5 w-3.5 rounded-full border-2 border-white ${
                    isEdge ? 'bg-[var(--color-primary)] ring-2 ring-teal-200' : 'bg-slate-400'
                  }`}
                />
                {AREA_PAGES_ENABLED ? (
                  <Link href={`/areas/${toStopSlug(stop.name)}`} className={`text-sm hover:underline ${isEdge ? 'font-bold text-[var(--color-text)]' : 'text-[var(--color-text)]'}`}>
                    {stop.name}
                  </Link>
                ) : (
                  <span className={`text-sm ${isEdge ? 'font-bold text-[var(--color-text)]' : 'text-[var(--color-text)]'}`}>
                    {stop.name}
                  </span>
                )}
                {isSliced && isStart && (
                  <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-[var(--color-primary)]">
                    {t('boardHereBadge')}
                  </span>
                )}
                {isSliced && isEnd && !isStart && (
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                    {t('getOffHereBadge')}
                  </span>
                )}
              </li>
            );
          })}
        </ol>

        {isSliced && (
          <details className="border-t border-[var(--color-border)] pt-4">
            <summary className="cursor-pointer text-sm font-semibold text-[var(--color-primary)] hover:underline">
              {t.rich('showFullRoute', {
                count: route.stopCount,
                numTag: () => <bdi dir="ltr">{route.stopCount}</bdi>
              })}
            </summary>
            <ol className="relative mt-4 space-y-4 border-s-2 border-[var(--color-border)] ps-6">
              {route.stops.map((stop, idx) => {
                const isEdge = idx === 0 || idx === route.stops.length - 1;
                return (
                  <li key={`full-${stop.stopId}-${stop.order}`} className="relative">
                    <span
                      aria-hidden="true"
                      className={`absolute -start-[31px] top-1.5 h-3.5 w-3.5 rounded-full border-2 border-white ${
                        isEdge ? 'bg-[var(--color-primary)] ring-2 ring-teal-200' : 'bg-slate-400'
                      }`}
                    />
                    <Link
                      href={`/areas/${toStopSlug(stop.name)}`}
                      className={`text-sm hover:underline ${isEdge ? 'font-bold text-[var(--color-text)]' : 'text-[var(--color-text)]'}`}
                    >
                      {stop.name}
                    </Link>
                  </li>
                );
              })}
            </ol>
          </details>
        )}
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-muted)]">
        <p>{tFooter('disclaimer')}</p>
        <a
          href={siteConfig.reportIssueUrl}
          className="font-medium text-[var(--color-primary)] hover:underline"
        >
          {tFooter('reportIssue')}
        </a>
      </div>
    </div>
  );
}
