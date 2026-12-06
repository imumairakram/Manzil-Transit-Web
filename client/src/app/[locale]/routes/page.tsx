import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/routing';
import { getCategories, getRoutes } from '@/lib/api';
import { RouteCard } from '@/components/routes/RouteCard';
import { RouteFilters } from '@/components/routes/RouteFilters';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

export const revalidate = 3600;

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const t = await getTranslations({ locale, namespace: 'routes' });

  return {
    title: `${t('title')} — Manzil منزل`,
    description: t('subtitle'),
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/routes` : `${siteUrl}/routes`,
      languages: {
        en: `${siteUrl}/routes`,
        ur: `${siteUrl}/ur/routes`
      }
    },
    openGraph: {
      title: `${t('title')} — Manzil منزل`,
      description: t('subtitle')
    }
  };
}

export default async function RoutesPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);

  const lang = locale === 'ur' ? 'ur' : 'en';
  const t = await getTranslations('routes');

  const category = typeof sp.category === 'string' ? sp.category : undefined;
  const maxFare = typeof sp.maxFare === 'string' && !Number.isNaN(Number(sp.maxFare)) ? Number(sp.maxFare) : undefined;
  const womenOnly = sp.womenOnly === 'true';
  const sort = sp.sort === 'fare' || sp.sort === 'stops' ? sp.sort : 'code';
  const page = typeof sp.page === 'string' && Number(sp.page) > 0 ? Number(sp.page) : 1;

  const [catRes, routesRes] = await Promise.all([
    getCategories(lang),
    getRoutes({ category, maxFare, womenOnly: womenOnly || undefined, sort, page, limit: 24 })
  ]);

  const categories = catRes?.categories ?? [];
  const catMap = new Map(categories.map((c) => [c.key, c.displayName || c.name]));

  const minFareBound = categories.length
    ? Math.min(...categories.map((c) => c.fareRange?.min ?? 30))
    : 30;
  const maxFareBound = categories.length
    ? Math.max(...categories.map((c) => c.fareRange?.max ?? 150))
    : 150;

  const routes = routesRes?.routes ?? [];
  const totalPages = routesRes?.totalPages ?? 1;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text)] md:text-3xl">{t('title')}</h1>
        <p className="text-sm text-[var(--color-muted)]">{t('subtitle')}</p>
      </div>

      <div className="grid gap-6 md:grid-cols-12">
        <RouteFilters
          categories={categories}
          minFareBound={minFareBound}
          maxFareBound={maxFareBound}
          currentCategory={category}
          currentMaxFare={maxFare}
          currentWomenOnly={womenOnly}
          currentSort={sort}
        />

        <div className="space-y-6 md:col-span-8 lg:col-span-9">
          {!routesRes ? (
            <Card className="space-y-3 text-center">
              <p className="text-sm font-medium text-[var(--color-danger)]">{t('errorTitle')}</p>
              <Link href="/routes">
                <Button variant="secondary">{t('retry')}</Button>
              </Link>
            </Card>
          ) : routes.length === 0 ? (
            <Card className="space-y-3 text-center">
              <p className="text-sm text-[var(--color-muted)]">{t('emptyTitle')}</p>
              <Link href="/routes">
                <Button variant="secondary">{t('clearFilters')}</Button>
              </Link>
            </Card>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {routes.map((r) => {
                  const fareText =
                    r.fare.min === r.fare.max ? `${r.fare.min}` : `${r.fare.min}–${r.fare.max}`;
                  return (
                    <RouteCard
                      key={r._id}
                      route={r}
                      categoryLabel={catMap.get(r.category) || r.categoryName}
                      estFareLabel={t('estFare', { fare: fareText })}
                      stopsLabel={t('stopsCount', { count: r.stopCount })}
                      womenOnlyLabel={t('womenOnlyBadge')}
                    />
                  );
                })}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-[var(--color-border)] pt-4">
                  <span className="text-sm text-[var(--color-muted)]">
                    {t('pageOf', { page, total: totalPages })}
                  </span>
                  <div className="flex gap-2">
                    {page > 1 && (
                      <Link
                        href={`/routes?${new URLSearchParams({
                          ...(category ? { category } : {}),
                          ...(maxFare ? { maxFare: String(maxFare) } : {}),
                          ...(womenOnly ? { womenOnly: 'true' } : {}),
                          ...(sort !== 'code' ? { sort } : {}),
                          page: String(page - 1)
                        }).toString()}`}
                      >
                        <Button variant="secondary">{t('prevPage')}</Button>
                      </Link>
                    )}
                    {page < totalPages && (
                      <Link
                        href={`/routes?${new URLSearchParams({
                          ...(category ? { category } : {}),
                          ...(maxFare ? { maxFare: String(maxFare) } : {}),
                          ...(womenOnly ? { womenOnly: 'true' } : {}),
                          ...(sort !== 'code' ? { sort } : {}),
                          page: String(page + 1)
                        }).toString()}`}
                      >
                        <Button variant="secondary">{t('nextPage')}</Button>
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
