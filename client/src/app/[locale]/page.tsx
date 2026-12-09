import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/routing';
import { getCategories, getRoutesSummary, getStopsSummary } from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { GlobalSearch } from '@/components/search/GlobalSearch';
import { HomePlannerTeaser } from '@/components/home/HomePlannerTeaser';
import type { Category, CategoryGroup } from '@/types/transit';

export const revalidate = 60;

const GROUP_ORDER: CategoryGroup[] = [
  'red',
  'ev',
  'pink',
  'brt',
  'double_decker',
  'local',
  'other'
];

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const t = await getTranslations({ locale, namespace: 'home' });

  return {
    title: `Manzil منزل — ${t('heroTitle')}`,
    description: t('heroSubtitle'),
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur` : siteUrl,
      languages: {
        en: siteUrl,
        ur: `${siteUrl}/ur`
      }
    }
  };
}

export default async function HomePage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const lang = locale === 'ur' ? 'ur' : 'en';
  const t = await getTranslations('home');
  const tGroups = await getTranslations('groups');

  const [catRes, routeRes, stopRes] = await Promise.all([
    getCategories(lang),
    getRoutesSummary(),
    getStopsSummary(lang)
  ]);

  const apiDown = !catRes && !routeRes && !stopRes;
  const totalRoutes = routeRes?.total ?? '—';
  const totalStops = stopRes?.count ?? '—';
  const categories = (catRes?.categories ?? []).filter((c) => (c.routeCount || 0) > 0);
  const totalServices = catRes ? categories.length : '—';

  const grouped = new Map<CategoryGroup, Category[]>();
  for (const g of GROUP_ORDER) grouped.set(g, []);
  for (const c of categories) {
    const list = grouped.get(c.group) || [];
    list.push(c);
    grouped.set(c.group, list);
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Manzil منزل',
    url: siteUrl,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${siteUrl}/plan?from={search_term_string}`,
      'query-input': 'required name=search_term_string'
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 py-8 md:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {/* Hero Section */}
      <section className="rounded-[16px] bg-gradient-to-br from-teal-900 via-teal-800 to-teal-700 px-6 py-10 text-white shadow-sm md:px-10 md:py-14">
        <div className="max-w-2xl space-y-4">
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">{t('heroTitle')}</h1>
          <p className="text-base text-teal-100 md:text-lg">{t('heroSubtitle')}</p>

          <GlobalSearch placeholder={t('searchPlaceholder')} />

          {stopRes?.stops && stopRes.stops.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <span className="text-xs font-semibold text-teal-100">{t('popularStops')}:</span>
              {stopRes.stops.slice(0, 6).map((stop) => (
                <Link
                  key={stop._id}
                  href={`/plan?from=${encodeURIComponent(stop.slug)}`}
                  className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white hover:bg-white/25"
                >
                  {stop.displayName || stop.name}
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {apiDown && (
        <div
          role="status"
          className="rounded-[12px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          {t('apiFallback')}
        </div>
      )}

      {/* Stats + From/To Planner Teaser */}
      <section className="grid gap-6 md:grid-cols-12">
        <Card className="md:col-span-7">
          <HomePlannerTeaser />
        </Card>

        <div className="grid grid-cols-3 gap-3 md:col-span-5 md:grid-cols-1">
          <Card className="flex flex-col justify-center">
            <span className="text-2xl font-bold text-[var(--color-primary)] md:text-3xl">
              {totalRoutes}
            </span>
            <span className="text-xs font-medium text-[var(--color-muted)] md:text-sm">
              {t('statsRoutes')}
            </span>
          </Card>
          <Card className="flex flex-col justify-center">
            <span className="text-2xl font-bold text-[var(--color-primary)] md:text-3xl">
              {totalStops}
            </span>
            <span className="text-xs font-medium text-[var(--color-muted)] md:text-sm">
              {t('statsStops')}
            </span>
          </Card>
          <Card className="flex flex-col justify-center">
            <span className="text-2xl font-bold text-[var(--color-primary)] md:text-3xl">
              {totalServices}
            </span>
            <span className="text-xs font-medium text-[var(--color-muted)] md:text-sm">
              {t('statsCategories')}
            </span>
          </Card>
        </div>
      </section>

      {/* Service Types grouped by `group` */}
      <section className="space-y-4">
        <div>
          <h2 className="text-2xl font-bold text-[var(--color-text)]">{t('servicesTitle')}</h2>
          <p className="text-sm text-[var(--color-muted)]">{t('servicesSubtitle')}</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {GROUP_ORDER.map((groupKey) => {
            const items = grouped.get(groupKey) || [];
            if (items.length === 0) return null;
            const primary = items[0];
            const totalGroupRoutes = items.reduce((sum, c) => sum + (c.routeCount || 0), 0);
            const minFare = Math.min(...items.map((c) => c.fareRange?.min ?? 0));
            const maxFare = Math.max(...items.map((c) => c.fareRange?.max ?? 0));

            return (
              <Link key={groupKey} href="/routes" className="block">
                <Card className="h-full transition-colors hover:border-[var(--color-primary)]">
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge categoryKey={primary.key} label={tGroups(groupKey)} />
                      <span className="text-xs font-semibold text-[var(--color-muted)]">
                        {t('routesCount', { count: totalGroupRoutes })}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[var(--color-text)]">
                      PKR {minFare === maxFare ? minFare : `${minFare} – ${maxFare}`}
                    </p>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
