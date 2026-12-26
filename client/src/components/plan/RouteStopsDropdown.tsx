'use client';

import React, { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowRight, ChevronDown, Loader2 } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { sliceJourneySegment, toStopSlug } from '@/utils/routeSlice';
import type { RouteItem, RouteStop } from '@/types/transit';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5000/api/v1';

// Module-level cache avoids refetching the same route stops across toggles & option switches
const routeStopsCache = new Map<string, RouteItem>();

export interface DropdownLegInput {
  routeSlug: string;
  routeCode: string;
  boardSlug?: string;
  boardName: string;
  alightSlug?: string;
  alightName: string;
  stopsBetween: number;
  transferNote?: string | null;
}

interface RouteStopsDropdownProps {
  label: string;
  legs: DropdownLegInput[];
  fullPageHref?: string;
  fullPageLabel?: string;
}

interface LoadedLegStops {
  routeSlug: string;
  stops: RouteStop[];
  failed: boolean;
}

function getLegKey(leg: DropdownLegInput, idx: number): string {
  return `${idx}:${leg.routeSlug}:${leg.boardSlug || leg.boardName}:${leg.alightSlug || leg.alightName}`;
}

export function RouteStopsDropdown({
  label,
  legs,
  fullPageHref,
  fullPageLabel
}: RouteStopsDropdownProps) {
  const t = useTranslations('planner');
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadedMap, setLoadedMap] = useState<Record<string, LoadedLegStops>>({});

  async function handleToggle() {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (!nextOpen) return;

    const missingLegs = legs.filter((leg, idx) => !loadedMap[getLegKey(leg, idx)]);
    if (missingLegs.length === 0) return;

    setLoading(true);
    const nextEntries: Record<string, LoadedLegStops> = {};

    await Promise.all(
      legs.map(async (leg, idx) => {
        const key = getLegKey(leg, idx);
        if (loadedMap[key]) return;

        const slug = leg.routeSlug;
        const cached = routeStopsCache.get(slug);
        if (cached) {
          const sliced = sliceJourneySegment(
            cached.stops || [],
            leg.boardSlug || toStopSlug(leg.boardName),
            leg.alightSlug || toStopSlug(leg.alightName),
            cached.isBidirectional ?? true
          );
          nextEntries[key] = { routeSlug: slug, stops: sliced, failed: false };
          return;
        }

        try {
          const res = await fetch(`${API_BASE}/routes/${encodeURIComponent(slug)}`);
          if (!res.ok) throw new Error('Route fetch failed');
          const routeData = (await res.json()) as RouteItem;
          routeStopsCache.set(slug, routeData);
          const sliced = sliceJourneySegment(
            routeData.stops || [],
            leg.boardSlug || toStopSlug(leg.boardName),
            leg.alightSlug || toStopSlug(leg.alightName),
            routeData.isBidirectional ?? true
          );
          nextEntries[key] = { routeSlug: slug, stops: sliced, failed: false };
        } catch {
          nextEntries[key] = { routeSlug: slug, stops: [], failed: true };
        }
      })
    );

    setLoadedMap((prev) => ({ ...prev, ...nextEntries }));
    setLoading(false);
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={handleToggle}
        className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0476af] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#03608f]"
      >
        <span>{label}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={panelId}
          className="max-h-[300px] overflow-y-auto overscroll-contain rounded-xl border border-[#e2e8f0] bg-[#f8fbfe] p-3.5"
        >
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-4 text-xs font-medium text-[#64748b]">
              <Loader2 className="h-4 w-4 animate-spin text-[#0476af]" aria-hidden="true" />
              <span>{t('loadingStops')}</span>
            </div>
          ) : (
            <div className="space-y-4">
              {legs.map((leg, legIdx) => {
                const key = getLegKey(leg, legIdx);
                const loaded = loadedMap[key];
                const displayStops: { name: string; key: string }[] =
                  loaded && !loaded.failed && loaded.stops.length > 0
                    ? loaded.stops.map((s, sIdx) => ({
                        name: s.name,
                        key: `${key}-${s.stopId}-${sIdx}`
                      }))
                    : [
                        { name: leg.boardName, key: `${key}-board` },
                        { name: leg.alightName, key: `${key}-alight` }
                      ];

                return (
                  <div key={key} className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center rounded-md bg-[#0476af] px-2 py-0.5 text-[11px] font-extrabold text-white">
                        <bdi dir="ltr">{leg.routeCode}</bdi>
                      </span>
                      <span className="text-[11px] font-medium text-[#64748b]">
                        {t('stopsShort', { count: leg.stopsBetween })}
                      </span>
                    </div>

                    {loaded?.failed && (
                      <p className="text-[11px] font-medium text-amber-800">
                        {t('stopsLoadError')}
                      </p>
                    )}

                    <ol className="space-y-0">
                      {displayStops.map((stop, sIdx) => {
                        const isFirst = sIdx === 0;
                        const isLast = sIdx === displayStops.length - 1;
                        return (
                          <li
                            key={stop.key}
                            className="grid grid-cols-[14px_minmax(0,1fr)] gap-x-2.5"
                          >
                            <div className="flex flex-col items-center">
                              {isFirst ? (
                                <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#0476af]" />
                              ) : isLast ? (
                                <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full border-2 border-[#0476af] bg-white ring-2 ring-[#0476af]/15" />
                              ) : (
                                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full border-2 border-[#0476af] bg-white" />
                              )}
                              {!isLast && (
                                <span className="my-0.5 min-h-[14px] w-[2px] flex-1 bg-[#0476af]/25" />
                              )}
                            </div>
                            <div className={`min-w-0 ${isLast ? '' : 'pb-1.5'}`}>
                              <p
                                className={
                                  isFirst || isLast
                                    ? 'text-xs font-bold text-[#0f131a]'
                                    : 'text-xs font-medium text-[#334155]'
                                }
                              >
                                {stop.name}
                              </p>
                              {isLast && leg.transferNote && (
                                <p className="mt-0.5 text-[11px] font-semibold text-[#0476af]">
                                  {leg.transferNote}
                                </p>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                );
              })}

              {fullPageHref && fullPageLabel && (
                <div className="border-t border-[#e2e8f0] pt-2.5">
                  <Link
                    href={fullPageHref}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0476af] hover:underline"
                  >
                    <span>{fullPageLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
