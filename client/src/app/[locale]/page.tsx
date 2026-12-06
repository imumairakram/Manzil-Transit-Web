import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowRight, Search, MapPin } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { getCategories, getRoutesSummary, getStopsSummary } from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import type { Category, CategoryGroup } from '@/types/transit';

export const revalidate = 3600;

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
  const totalRoutes = routeRes?.total ?? 81;
  const totalStops = stopRes?.count ?? 700;
  const categories = catRes?.categories ?? [];

  const grouped = new Map<CategoryGroup, Category[]>();
  for (const g of GROUP_ORDER) grouped.set(g, []);
  for (const c of categories) {
    const list = grouped.get(c.group) || [];
    list.push(c);
    grouped.set(c.group, list);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 py-8 md:py-12">
      {/* Hero Section */}
      <section className="rounded-[16px] bg-gradient-to-br from-teal-900 via-teal-800 to-teal-700 px-6 py-10 text-white shadow-sm md:px-10 md:py-14">
        <div className="max-w-2xl space-y-4">
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">{t('heroTitle')}</h1>
          <p className="text-base text-teal-100 md:text-lg">{t('heroSubtitle')}</p>

          {/* Static Search-box UI linking to /plan */}
          <Link
            href="/plan"
            className="mt-4 flex min-h-[48px] items-center justify-between gap-3 rounded-[12px] bg-white px-4 py-2.5 text-sm text-[var(--color-muted)] shadow-sm transition-colors hover:bg-slate-50"
          >
            <span className="flex items-center gap-2.5 truncate">
              <Search className="h-5 w-5 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
              <span className="truncate">{t('searchPlaceholder')}</span>
            </span>
            <span className="shrink-0 rounded-[8px] bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white">
              {t('searchButton')}
            </span>
          </Link>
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
          <div className="space-y-4">
            <div>
              <h2 className="text-xl font-bold text-[var(--color-text)]">{t('plannerTitle')}</h2>
              <p className="text-sm text-[var(--color-muted)]">{t('plannerSubtitle')}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                id="teaser-from"
                label={t('fromLabel')}
                placeholder={t('fromPlaceholder')}
                readOnly
              />
              <Input
                id="teaser-to"
                label={t('toLabel')}
                placeholder={t('toPlaceholder')}
                readOnly
              />
            </div>
            <Link href="/plan" className="inline-block">
              <Button type="button">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                <span>{t('findBus')}</span>
                <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
              </Button>
            </Link>
          </div>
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
              {categories.length || 9}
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
