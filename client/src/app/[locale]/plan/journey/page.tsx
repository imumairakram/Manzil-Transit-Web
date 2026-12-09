import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AlertTriangle, ArrowRight, Bus, Footprints, MapPin } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { getPlanWithTransfers, getRouteBySlug } from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SaveButton } from '@/components/saved/SaveButton';
import { sliceJourneySegment, toStopSlug } from '@/utils/routeSlice';
import { siteConfig } from '@/lib/site';
import type { JourneyBusLeg, JourneyWalkLeg, RouteItem, RouteStop } from '@/types/transit';

export const dynamic = 'force-dynamic';

const CODE_BADGE_STYLE: Record<string, string> = {
  red_bus: 'bg-red-700 text-white',
  ev_bus: 'bg-emerald-700 text-white',
  pink_bus: 'bg-pink-700 text-white',
  brt: 'bg-sky-700 text-white',
  double_decker: 'bg-violet-700 text-white',
  mini_bus: 'bg-amber-700 text-white',
  coach: 'bg-indigo-700 text-white',
  named_route: 'bg-slate-700 text-white',
  other: 'bg-slate-700 text-white'
};

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'planner' });
  return {
    title: `${t('journeyDetailTitle')} — Manzil منزل`
  };
}

export default async function JourneyDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    from?: string;
    to?: string;
    option?: string;
    womenOnly?: string;
    sort?: string;
  }>;
}) {
  const [{ locale }, { from = '', to = '', option = '0', womenOnly, sort }] = await Promise.all([
    params,
    searchParams
  ]);
  setRequestLocale(locale);

  const [t, tRoutes, tFooter] = await Promise.all([
    getTranslations('planner'),
    getTranslations('routes'),
    getTranslations('footer')
  ]);

  const backQs = new URLSearchParams();
  if (from) backQs.set('from', from);
  if (to) backQs.set('to', to);
  if (womenOnly === 'true') backQs.set('womenOnly', 'true');
  if (sort === 'fare') backQs.set('sort', 'fare');
  const backHref = backQs.toString() ? `/plan?${backQs.toString()}` : '/plan';

  const planData =
    from && to
      ? await getPlanWithTransfers({
          from,
          to,
          womenOnly: womenOnly === 'true',
          sort: sort === 'fare' ? 'fare' : 'stops'
        })
      : null;

  const optionIndex = Math.max(0, Number.parseInt(option, 10) || 0);
  const journeys = planData?.journeys ?? [];
  const journey = journeys[optionIndex] ?? journeys[0] ?? null;

  if (!planData || !journey) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
        <Link href={backHref} className="inline-block text-sm font-medium text-[var(--color-primary)] hover:underline">
          ← {t('backToSearchResults')}
        </Link>
        <Card className="space-y-4">
          <p className="text-sm font-medium text-[var(--color-text)]">{t('noConnectionFound')}</p>
          <Link href={backHref} className="inline-block">
            <Button variant="secondary" type="button">
              {t('backToSearchResults')}
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  // Fetch full route documents for each bus leg in parallel
  const busLegs = journey.legs.filter((l): l is JourneyBusLeg => l.type === 'bus');
  const uniqueSlugs = Array.from(new Set(busLegs.map((l) => l.route.slug)));
  const routeDetailsList = await Promise.all(uniqueSlugs.map((s) => getRouteBySlug(s)));
  const routeMap = new Map<string, RouteItem>();
  uniqueSlugs.forEach((s, idx) => {
    const doc = routeDetailsList[idx];
    if (doc) routeMap.set(s, doc);
  });

  // Slice stops for each bus leg
  const legSlices = new Map<number, RouteStop[]>();
  journey.legs.forEach((leg, legIdx) => {
    if (leg.type !== 'bus') return;
    const fullRoute = routeMap.get(leg.route.slug);
    if (fullRoute && fullRoute.stops.length > 0) {
      const sliced = sliceJourneySegment(
        fullRoute.stops,
        leg.boardAt.slug,
        leg.alightAt.slug,
        fullRoute.isBidirectional
      );
      legSlices.set(legIdx, sliced);
    } else {
      legSlices.set(legIdx, [
        { stopId: leg.boardAt.slug, name: leg.boardAt.name, order: 1 },
        { stopId: leg.alightAt.slug, name: leg.alightAt.name, order: 2 }
      ]);
    }
  });

  const fareText =
    journey.fare.min === journey.fare.max
      ? `${journey.fare.min}`
      : `${journey.fare.min}–${journey.fare.max}`;
  const routeCodes = busLegs.map((l) => l.route.code).join(' → ');
  const routeSlugsKey = busLegs.map((l) => l.route.slug).join('+');

  let busCounter = 0;
  let transferIdx = 0;

  function renderWalkStep(walkLeg: JourneyWalkLeg, key: string) {
    return (
      <div
        key={key}
        className="flex items-start gap-3 rounded-[12px] border border-dashed border-amber-300 bg-amber-50/70 p-3"
      >
        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-900">
          <Footprints className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="space-y-0.5 text-sm">
          <p className="font-semibold text-[var(--color-text)]">
            {walkLeg.walkDistance && walkLeg.walkMinutes
              ? t.rich('walkDetailedLeg', {
                  distance: walkLeg.walkDistance,
                  minutes: walkLeg.walkMinutes,
                  from: walkLeg.from.name,
                  to: walkLeg.to.name,
                  distTag: () => <bdi dir="ltr">{walkLeg.walkDistance}</bdi>,
                  minTag: () => <bdi dir="ltr">{walkLeg.walkMinutes}</bdi>
                })
              : t('walkLeg', { from: walkLeg.from.name, to: walkLeg.to.name })}
          </p>
          <p className="text-xs text-[var(--color-muted)]">{t('walkNearbyNote')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <Link href={backHref} className="inline-block text-sm font-medium text-[var(--color-primary)] hover:underline">
        ← {t('backToSearchResults')}
      </Link>

      {/* Summary Header Card */}
      <Card className="space-y-4">
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold text-[var(--color-text)]">
          <span>{planData.from.name}</span>
          <ArrowRight className="h-5 w-5 shrink-0 text-[var(--color-muted)] rtl:rotate-180" aria-hidden="true" />
          <span>{planData.to.name}</span>
        </h1>

        <div className="flex flex-wrap items-center gap-3 text-sm text-[var(--color-muted)]">
          <span className="rounded-full bg-slate-100 px-3 py-1 font-semibold text-[var(--color-text)]">
            {t.rich('journeySummaryRich', {
              buses: journey.buses,
              transfers: journey.transfers,
              stops: journey.totalStops,
              fare: fareText,
              busesTag: () => <bdi dir="ltr">{journey.buses}</bdi>,
              transfersTag: () => <bdi dir="ltr">{journey.transfers}</bdi>,
              stopsTag: () => <bdi dir="ltr">{journey.totalStops}</bdi>,
              fareTag: () => <bdi dir="ltr">{fareText}</bdi>
            })}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <SaveButton
            item={{
              id: `trip:${planData.from.slug}:${planData.to.slug}:${routeSlugsKey}`,
              type: 'trip',
              from: planData.from.slug,
              to: planData.to.slug,
              label: `${planData.from.name} → ${planData.to.name} (${routeCodes})`
            }}
          />
        </div>
      </Card>

      {/* Continuous Stitched Vertical Timeline */}
      <Card className="space-y-6">
        <h2 className="text-lg font-bold text-[var(--color-text)]">{t('journeyDetailTitle')}</h2>

        <div className="space-y-5">
          {journey.legs.map((leg, legIdx) => {
            if (leg.type === 'walk') {
              // Walk leg preceding Leg 1 or between bus legs
              return renderWalkStep(leg, `walk-${legIdx}`);
            }

            const currentBusIdx = busCounter++;
            const isFirstBus = currentBusIdx === 0;
            const isLastBus = currentBusIdx === busLegs.length - 1;
            const slicedStops = legSlices.get(legIdx) || [];
            const codeBadgeClass = CODE_BADGE_STYLE[leg.route.category] || CODE_BADGE_STYLE.other;
            const isWomenOnly = Boolean(leg.womenOnly || leg.route.womenOnly);

            // Find next bus leg for transfer divider card
            const nextBusLeg = journey.legs
              .slice(legIdx + 1)
              .find((l): l is JourneyBusLeg => l.type === 'bus');
            const tp = !isLastBus ? journey.transferPoints[transferIdx++] : undefined;

            return (
              <React.Fragment key={`leg-${legIdx}-${leg.route.slug}`}>
                <div className="space-y-3">
                  {/* Leg Header */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-teal-50 text-[var(--color-primary)]">
                      <Bus className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span
                      className={`inline-flex min-h-[28px] items-center rounded-[8px] px-2.5 py-1 text-xs font-bold ${codeBadgeClass}`}
                    >
                      <bdi dir="ltr">{leg.route.code}</bdi>
                    </span>
                    <Badge
                      categoryKey={leg.route.category}
                      label={leg.route.categoryName || leg.route.category}
                    />
                    {isWomenOnly && (
                      <span className="rounded-full border border-pink-200 bg-pink-50 px-2.5 py-0.5 text-xs font-semibold text-pink-900">
                        {tRoutes('womenOnlyBadge')}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-xs text-[var(--color-muted)]">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      <bdi dir="ltr">{leg.stopsBetween}</bdi>
                      <span>{t('stopsLabel')}</span>
                    </span>
                  </div>

                  {/* Sliced Stops for This Leg */}
                  <ol className="relative ms-3 space-y-3 border-s-2 border-[var(--color-border)] ps-6">
                    {slicedStops.map((stop, sIdx) => {
                      const isBoardStop = sIdx === 0;
                      const isAlightStop = sIdx === slicedStops.length - 1;
                      const isEdge = isBoardStop || isAlightStop;

                      return (
                        <li
                          key={`${legIdx}-${stop.stopId}-${stop.order}-${sIdx}`}
                          className="relative flex flex-wrap items-center gap-2"
                        >
                          <span
                            aria-hidden="true"
                            className={`absolute -start-[31px] top-1.5 h-3.5 w-3.5 rounded-full border-2 border-white ${
                              isEdge ? 'bg-[var(--color-primary)] ring-2 ring-teal-200' : 'bg-slate-400'
                            }`}
                          />
                          <Link
                            href={`/areas/${toStopSlug(stop.name)}`}
                            className={`text-sm hover:underline ${
                              isEdge ? 'font-bold text-[var(--color-text)]' : 'text-[var(--color-text)]'
                            }`}
                          >
                            {stop.name}
                          </Link>

                          {isBoardStop && (
                            <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-[var(--color-primary)]">
                              {t.rich('boardBusHere', {
                                codeTag: () => <bdi dir="ltr">{leg.route.code}</bdi>
                              })}
                            </span>
                          )}

                          {isAlightStop && !isBoardStop && (
                            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                              {isLastBus ? tRoutes('getOffHereBadge') : t('getOffShortBadge')}
                            </span>
                          )}

                          {isFirstBus && isBoardStop && (
                            <span className="sr-only">{planData.from.name}</span>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </div>

                {/* Dynamic Transfer Divider Card */}
                {nextBusLeg && (
                  <div className="rounded-[12px] border border-[var(--color-border)] bg-slate-50 p-3.5 space-y-1.5">
                    <p className="text-sm font-semibold text-[var(--color-text)]">
                      {t.rich('transferToBus', {
                        stop: leg.alightAt.name,
                        codeTag: () => (
                          <bdi dir="ltr" className="font-bold text-[var(--color-primary)]">
                            {nextBusLeg.route.code}
                          </bdi>
                        )
                      })}
                    </p>
                    {tp?.verifyLocation && (
                      <p className="inline-flex items-center gap-1.5 text-xs text-amber-800">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{t('verifyLocationNote')}</span>
                      </p>
                    )}
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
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
