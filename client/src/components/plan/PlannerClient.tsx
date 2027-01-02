'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations, useLocale } from 'next-intl';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpDown,
  Bus,
  Compass,
  Footprints,
  GitBranch,
  Loader2,
  LocateFixed,
  MapPin,
  Pencil,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket
} from 'lucide-react';
import { Link, useRouter } from '@/i18n/routing';
import { StopCombobox } from '@/components/search/StopCombobox';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { SaveButton } from '@/components/saved/SaveButton';
import { LiveLocation } from '@/components/plan/LiveLocation';
import { JourneyRouteMap } from '@/components/plan/JourneyRouteMap';
import { JourneySplitLayout } from '@/components/plan/JourneySplitLayout';
import { RouteStopsDropdown, fetchRouteWithCache } from '@/components/plan/RouteStopsDropdown';
import { NaturalSearchBar } from '@/components/plan/NaturalSearchBar';
import { ShareJourneyActions } from '@/components/plan/ShareJourneyActions';
import { GoogleMapsButton } from '@/components/plan/GoogleMapsButton';
import type { Landmark } from '@/data/landmarks';
import mapDataset from '@/data/karachi-bus-map.json';
import nearestStopsDataset from '@/data/nearest-stops.json';
import {
  buildJourneyMapData,
  getFleetLineColor,
  type UnifiedJourneyOption,
  type VerifiedStopCoord
} from '@/lib/journeyMapData';
import { MAP_ENABLED_CATEGORIES, type MapDatasetRoute } from '@/lib/routeMapSlice';
import { applyPinkFilterWithReplacements } from '@/lib/planFilter';
import {
  buildDirectJourneyShareMessage,
  buildPlanShareUrl,
  buildTransferJourneyShareMessage
} from '@/utils/shareJourney';
import { buildGoogleMapsDirectionsUrl } from '@/utils/googleMaps';
import type { MapRouteInput } from '@/utils/nearestStops';
import type { MatchableStop } from '@/utils/naturalQueryParser';
import { toStopSlug } from '@/utils/routeSlice';
import { computeFuzzyDistance } from '@/utils/fuzzy';
import type {
  AutocompleteStop,
  JourneyOption,
  PlanResponse,
  PlanResultEntry,
  RouteStop
} from '@/types/transit';

const PLANNER_MAP_ROUTES = (mapDataset.routes || []) as unknown as MapRouteInput[];
const PLANNER_DATASET_ROUTES = (mapDataset.routes || []) as unknown as MapDatasetRoute[];
const VERIFIED_STOP_COORDS = (
  nearestStopsDataset.stops || []
) as unknown as VerifiedStopCoord[];
const VERIFIED_COORD_BY_SLUG = new Map<string, [number, number]>(
  VERIFIED_STOP_COORDS.map((s) => [s.slug, s.coord])
);

function lookupStopCoord(slug?: string, name?: string): [number, number] | null {
  if (slug) {
    const direct = VERIFIED_COORD_BY_SLUG.get(slug) ?? VERIFIED_COORD_BY_SLUG.get(toStopSlug(slug));
    if (direct) return direct;
  }
  if (name) {
    const byName = VERIFIED_COORD_BY_SLUG.get(toStopSlug(name));
    if (byName) return byName;
  }
  return null;
}

const FLEET_VISUAL: Record<
  string,
  { codeBg: string; lineHex: string; wash: string; borderHover: string }
> = {
  red_bus: {
    codeBg: 'bg-red-600 text-white',
    lineHex: '#dc2626',
    wash: 'radial-gradient(260px 180px at 100% 0%, rgba(220, 38, 38, 0.11), transparent 72%)',
    borderHover: 'hover:border-red-300/80'
  },
  ev_bus: {
    codeBg: 'bg-emerald-600 text-white',
    lineHex: '#059669',
    wash: 'radial-gradient(260px 180px at 100% 0%, rgba(5, 150, 105, 0.11), transparent 72%)',
    borderHover: 'hover:border-emerald-300/80'
  },
  pink_bus: {
    codeBg: 'bg-pink-600 text-white',
    lineHex: '#db2777',
    wash: 'radial-gradient(260px 180px at 100% 0%, rgba(219, 39, 119, 0.12), transparent 72%)',
    borderHover: 'hover:border-pink-300/80'
  },
  brt: {
    codeBg: 'bg-[#0476af] text-white',
    lineHex: '#0476af',
    wash: 'radial-gradient(260px 180px at 100% 0%, rgba(4, 118, 175, 0.13), transparent 72%)',
    borderHover: 'hover:border-sky-300/80'
  },
  double_decker: {
    codeBg: 'bg-violet-600 text-white',
    lineHex: '#7c3aed',
    wash: 'radial-gradient(260px 180px at 100% 0%, rgba(124, 58, 237, 0.11), transparent 72%)',
    borderHover: 'hover:border-violet-300/80'
  },
  mini_bus: {
    codeBg: 'bg-amber-600 text-white',
    lineHex: '#d97706',
    wash: 'radial-gradient(260px 180px at 100% 0%, rgba(217, 119, 6, 0.11), transparent 72%)',
    borderHover: 'hover:border-amber-300/80'
  },
  coach: {
    codeBg: 'bg-indigo-600 text-white',
    lineHex: '#4f46e5',
    wash: 'radial-gradient(260px 180px at 100% 0%, rgba(79, 70, 229, 0.11), transparent 72%)',
    borderHover: 'hover:border-indigo-300/80'
  },
  named_route: {
    codeBg: 'bg-slate-800 text-white',
    lineHex: '#334155',
    wash: 'radial-gradient(260px 180px at 100% 0%, rgba(4, 118, 175, 0.10), transparent 72%)',
    borderHover: 'hover:border-slate-300'
  },
  other: {
    codeBg: 'bg-slate-700 text-white',
    lineHex: '#475569',
    wash: 'radial-gradient(260px 180px at 100% 0%, rgba(4, 118, 175, 0.10), transparent 72%)',
    borderHover: 'hover:border-slate-300'
  }
};

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5000/api/v1';

interface CandidateStop {
  _id: string;
  slug: string;
  name: string;
}

interface PlannerClientProps {
  heroSlot?: React.ReactNode;
}

export function PlannerClient({ heroSlot }: PlannerClientProps) {
  const t = useTranslations('planner');
  const tHome = useTranslations('home');
  const tRoutes = useTranslations('routes');
  const tLiveLocation = useTranslations('liveLocation');
  const tLandmarks = useTranslations('landmarks');
  const locale = useLocale();
  const isUrdu = locale === 'ur';
  const router = useRouter();
  const searchParams = useSearchParams();

  const urlFrom = searchParams.get('from') || '';
  const urlTo = searchParams.get('to') || '';
  const urlWomenOnly = searchParams.get('womenOnly') === 'true';
  const urlSort = searchParams.get('sort') === 'fare' ? 'fare' : 'stops';

  const [fromInput, setFromInput] = useState(urlFrom);
  const [toInput, setToInput] = useState(urlTo);
  const [fromSlug, setFromSlug] = useState(urlFrom);
  const [toSlug, setToSlug] = useState(urlTo);
  const [womenOnly, setWomenOnly] = useState(urlWomenOnly);
  const [sort, setSort] = useState<'stops' | 'fare'>(urlSort);
  const [swapSpin, setSwapSpin] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [fromLandmarkNote, setFromLandmarkNote] = useState<{
    landmarkName: string;
    stopName: string | null;
    choices?: { slug: string; name: string }[];
  } | null>(null);
  const [toLandmarkNote, setToLandmarkNote] = useState<{
    landmarkName: string;
    stopName: string | null;
    choices?: { slug: string; name: string }[];
  } | null>(null);

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<PlanResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<{ field: string; list: CandidateStop[]; isDidYouMean?: boolean } | null>(null);
  const [selectedOptionIdx, setSelectedOptionIdx] = useState(0);
  const [editingSearch, setEditingSearch] = useState(false);

  const handleSelectNearbyStop = useCallback((stop: { slug: string; name: string }) => {
    setFromInput(stop.name);
    setFromSlug(stop.slug);
    setErrorMsg(null);
    setCandidates(null);
    setLocationModalOpen(false);
    if (typeof window !== 'undefined') {
      const fromEl = document.getElementById('plan-from');
      if (fromEl) {
        fromEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      window.setTimeout(() => {
        document.getElementById('plan-to')?.focus();
      }, 250);
    }
  }, []);

  const resolveLandmarkSelection = useCallback(
    async (field: 'from' | 'to', landmark: Landmark) => {
      const lmName = isUrdu && landmark.nameUr ? landmark.nameUr : landmark.name;
      let resolvedStops: { slug: string; name: string }[] = landmark.stopSlugs.map((slug) => ({
        slug,
        name: slug
      }));

      try {
        const res = await fetch(`${API_BASE}/stops?lang=${isUrdu ? 'ur' : 'en'}`);
        if (res.ok) {
          const json = await res.json();
          const allStops: AutocompleteStop[] = Array.isArray(json.stops) ? json.stops : [];
          const bySlug = new Map(allStops.map((s) => [s.slug, s]));
          const matched = landmark.stopSlugs
            .map((slug) => bySlug.get(slug))
            .filter((s): s is AutocompleteStop => Boolean(s))
            .map((s) => ({ slug: s.slug, name: s.displayName || s.name }));
          if (matched.length > 0) resolvedStops = matched;
        }
      } catch {
        // Keep slug fallback if stops directory is unreachable
      }

      if (resolvedStops.length === 1) {
        const chosen = resolvedStops[0];
        if (field === 'from') {
          setFromInput(chosen.name);
          setFromSlug(chosen.slug);
          setFromLandmarkNote({ landmarkName: lmName, stopName: chosen.name });
        } else {
          setToInput(chosen.name);
          setToSlug(chosen.slug);
          setToLandmarkNote({ landmarkName: lmName, stopName: chosen.name });
        }
      } else {
        if (field === 'from') {
          setFromSlug('');
          setFromLandmarkNote({ landmarkName: lmName, stopName: null, choices: resolvedStops });
        } else {
          setToSlug('');
          setToLandmarkNote({ landmarkName: lmName, stopName: null, choices: resolvedStops });
        }
      }
    },
    [isUrdu]
  );

  const handleNaturalBoth = useCallback(
    (
      fromStop: MatchableStop,
      toStop: MatchableStop,
      meta?: { fromLandmark?: Landmark | null; toLandmark?: Landmark | null }
    ) => {
      const fromName = fromStop.displayName || fromStop.name;
      const toName = toStop.displayName || toStop.name;
      setFromInput(fromName);
      setFromSlug(fromStop.slug);
      setToInput(toName);
      setToSlug(toStop.slug);
      setFromLandmarkNote(
        meta?.fromLandmark
          ? {
              landmarkName:
                isUrdu && meta.fromLandmark.nameUr
                  ? meta.fromLandmark.nameUr
                  : meta.fromLandmark.name,
              stopName: fromName
            }
          : null
      );
      setToLandmarkNote(
        meta?.toLandmark
          ? {
              landmarkName:
                isUrdu && meta.toLandmark.nameUr
                  ? meta.toLandmark.nameUr
                  : meta.toLandmark.name,
              stopName: toName
            }
          : null
      );
      setErrorMsg(null);
      setCandidates(null);
      const qs = new URLSearchParams();
      qs.set('from', fromStop.slug);
      qs.set('to', toStop.slug);
      if (womenOnly) qs.set('womenOnly', 'true');
      if (sort !== 'stops') qs.set('sort', sort);
      router.push(`/plan?${qs.toString()}`);
    },
    [isUrdu, router, sort, womenOnly]
  );

  const handleNaturalDestinationOnly = useCallback(
    (toStop: MatchableStop, toLandmark?: Landmark | null) => {
      const toName = toStop.displayName || toStop.name;
      setToInput(toName);
      setToSlug(toStop.slug);
      setToLandmarkNote(
        toLandmark
          ? {
              landmarkName: isUrdu && toLandmark.nameUr ? toLandmark.nameUr : toLandmark.name,
              stopName: toName
            }
          : null
      );
      setErrorMsg(null);
      setCandidates(null);
      if (typeof window !== 'undefined') {
        window.setTimeout(() => document.getElementById('plan-from')?.focus(), 100);
      }
    },
    [isUrdu]
  );

  const handleNaturalOriginOnly = useCallback(
    (fromStop: MatchableStop, fromLandmark?: Landmark | null) => {
      const fromName = fromStop.displayName || fromStop.name;
      setFromInput(fromName);
      setFromSlug(fromStop.slug);
      setFromLandmarkNote(
        fromLandmark
          ? {
              landmarkName: isUrdu && fromLandmark.nameUr ? fromLandmark.nameUr : fromLandmark.name,
              stopName: fromName
            }
          : null
      );
      setErrorMsg(null);
      setCandidates(null);
      if (typeof window !== 'undefined') {
        window.setTimeout(() => document.getElementById('plan-to')?.focus(), 100);
      }
    },
    [isUrdu]
  );

  const runPlan = useCallback(
    async (f: string, toVal: string, w: boolean, s: 'stops' | 'fare') => {
      if (!f.trim() || !toVal.trim()) return;
      if (f.trim().toLowerCase() === toVal.trim().toLowerCase()) {
        setErrorMsg(t('sameStopError'));
        setData(null);
        return;
      }

      setLoading(true);
      setErrorMsg(null);
      setCandidates(null);

      try {
        const qs = new URLSearchParams({ from: f.trim(), to: toVal.trim(), sort: s });
        if (w) qs.set('womenOnly', 'true');

        const res = await fetch(`${API_BASE}/plan?${qs.toString()}`);
        const json = await res.json();

        if (!res.ok) {
          if (res.status === 400 && json.error?.details?.candidates) {
            setCandidates({
              field: json.error.details.field || 'from',
              list: json.error.details.candidates
            });
            setData(null);
            return;
          }
          // Client-side fuzzy "Do you mean" recovery if a stop was misspelled (works even on older servers)
          if (res.status === 404) {
            const msg = String(json.error?.message || '');
            const missingField = msg.includes('for to:') ? 'to' : 'from';
            const badQuery = missingField === 'to' ? toVal.trim() : f.trim();
            if (badQuery.length >= 3) {
              try {
                const stopsRes = await fetch(`${API_BASE}/stops?lang=en`);
                if (stopsRes.ok) {
                  const stopsJson = await stopsRes.json();
                  const allStops: AutocompleteStop[] = Array.isArray(stopsJson.stops)
                    ? stopsJson.stops
                    : [];
                  const scored: { stop: AutocompleteStop; dist: number }[] = [];
                  for (const st of allStops) {
                    let best = computeFuzzyDistance(badQuery, st.name);
                    if (Array.isArray(st.aliases)) {
                      for (const alias of st.aliases) {
                        const ad = computeFuzzyDistance(badQuery, alias);
                        if (ad !== null && (best === null || ad < best)) best = ad;
                      }
                    }
                    if (best !== null) scored.push({ stop: st, dist: best });
                  }
                  scored.sort(
                    (a, b) =>
                      a.dist - b.dist ||
                      (b.stop.routeCount || 0) - (a.stop.routeCount || 0) ||
                      a.stop.name.localeCompare(b.stop.name)
                  );
                  if (scored.length > 0) {
                    setCandidates({
                      field: missingField,
                      isDidYouMean: true,
                      list: scored.slice(0, 4).map((x) => ({
                        _id: x.stop._id,
                        slug: x.stop.slug,
                        name: x.stop.displayName || x.stop.name
                      }))
                    });
                    setData(null);
                    return;
                  }
                }
              } catch {
                // ignore fallback errors
              }
            }
          }
          throw new Error(json.error?.message || t('errorTitle'));
        }

        const rawPlanRes = json as PlanResponse;
        const planRes = await applyPinkFilterWithReplacements(rawPlanRes, {
          apiBase: API_BASE,
          womenOnly: w,
          sort: s
        });
        setData(planRes);
        setSelectedOptionIdx(0);
        setEditingSearch(false);
        if (planRes.from?.name) {
          setFromInput(planRes.from.name);
          setFromSlug(planRes.from.slug);
        }
        if (planRes.to?.name) {
          setToInput(planRes.to.name);
          setToSlug(planRes.to.slug);
        }
      } catch (err) {
        setErrorMsg((err as Error).message || t('errorTitle'));
        setData(null);
      } finally {
        setLoading(false);
      }
    },
    [t]
  );

  useEffect(() => {
    setWomenOnly(urlWomenOnly);
    setSort(urlSort);
    if (!urlFrom && !urlTo) {
      setData(null);
      setErrorMsg(null);
      setCandidates(null);
      return;
    }
    if (urlFrom) {
      setFromSlug(urlFrom);
      setFromInput((prev) => prev || urlFrom);
    }
    if (urlTo) {
      setToSlug(urlTo);
      setToInput((prev) => prev || urlTo);
    }
    if (!urlFrom || !urlTo) return;
    const timer = setTimeout(() => {
      runPlan(urlFrom, urlTo, urlWomenOnly, urlSort);
    }, 0);
    return () => clearTimeout(timer);
  }, [urlFrom, urlTo, urlWomenOnly, urlSort, runPlan]);

  function pushUrl(f: string, toVal: string, w: boolean, s: 'stops' | 'fare') {
    const qs = new URLSearchParams();
    if (f.trim()) qs.set('from', f.trim());
    if (toVal.trim()) qs.set('to', toVal.trim());
    if (w) qs.set('womenOnly', 'true');
    if (s !== 'stops') qs.set('sort', s);
    router.push(`/plan?${qs.toString()}`);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const f = fromSlug || fromInput;
    const toVal = toSlug || toInput;
    pushUrl(f, toVal, womenOnly, sort);
  }

  function handleSwap() {
    setSwapSpin(true);
    setTimeout(() => setSwapSpin(false), 320);

    const nextFromIn = toInput;
    const nextToIn = fromInput;
    const nextFromSlug = toSlug;
    const nextToSlug = fromSlug;
    setFromInput(nextFromIn);
    setToInput(nextToIn);
    setFromSlug(nextFromSlug);
    setToSlug(nextToSlug);
    if (nextFromIn && nextToIn) {
      pushUrl(nextFromSlug || nextFromIn, nextToSlug || nextToIn, womenOnly, sort);
    }
  }

  function renderResultCard(
    entry: PlanResultEntry,
    idx: number,
    planData: PlanResponse,
    isViaRelated = false
  ) {
    const visual = FLEET_VISUAL[entry.route.category] || FLEET_VISUAL.other;
    const fareText =
      entry.fare.min === entry.fare.max ? `${entry.fare.min}` : `${entry.fare.min}–${entry.fare.max}`;
    const boardSlug =
      entry.boardAtSlug || (isViaRelated ? toStopSlug(entry.boardAt) : planData.from.slug);
    const alightSlug =
      entry.alightAtSlug || (isViaRelated ? toStopSlug(entry.alightAt) : planData.to.slug);
    const viewRouteHref = `/routes/${entry.route.slug}?from=${encodeURIComponent(boardSlug)}&to=${encodeURIComponent(alightSlug)}`;
    const shareBaseUrl =
      process.env.NEXT_PUBLIC_SITE_URL || 'https://manzil-transit-web.vercel.app';
    const directShareUrl = buildPlanShareUrl({
      fromSlug: boardSlug,
      toSlug: alightSlug,
      womenOnly,
      sort,
      locale: isUrdu ? 'ur' : 'en',
      baseUrl: shareBaseUrl
    });
    const directShareMsg = buildDirectJourneyShareMessage({
      entry,
      fromName: planData.from.name,
      toName: planData.to.name,
      shareUrl: directShareUrl,
      locale: isUrdu ? 'ur' : 'en'
    });

    return (
      <div
        key={`${entry.route._id}-${idx}`}
        className={`group relative flex flex-col justify-between overflow-hidden rounded-[24px] border border-[#e0e5eb] bg-white p-5 shadow-[0_6px_24px_-12px_rgba(15,19,26,0.12)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-18px_rgba(4,118,175,0.22)] sm:p-6 ${visual.borderHover}`}
        style={{ backgroundImage: visual.wash }}
      >
        <div className="space-y-4">
          {/* Top Row: Route Code + Fleet Badge + Recommended/Via Pill */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex min-h-[30px] items-center rounded-xl px-3 py-1 text-xs font-extrabold tracking-wide shadow-xs ${visual.codeBg}`}
              >
                <bdi dir="ltr">{entry.route.code}</bdi>
              </span>
              <Badge categoryKey={entry.route.category} label={entry.route.categoryName} />
              {entry.route.womenOnly && (
                <span className="inline-flex items-center gap-1 rounded-full border border-pink-200 bg-pink-50 px-2.5 py-0.5 text-[11px] font-semibold text-pink-700">
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  <span>{tRoutes('womenOnlyBadge')}</span>
                </span>
              )}
            </div>

            {entry.viaLabel ? (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                {entry.viaLabel}
              </span>
            ) : idx === 0 && !isViaRelated ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0476af]/10 px-2.5 py-1 text-[11px] font-semibold text-[#0476af]">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>{t('bestOptionBadge')}</span>
              </span>
            ) : (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#5a6272]">
                {t('directBadge')}
              </span>
            )}
          </div>

          {/* Visual Mini Stop-Track (Origin -> Stops Pill -> Destination) */}
          <div className="rounded-2xl border border-[#e8edf3] bg-[#f8fafc]/90 p-3.5">
            <div className="flex items-start gap-3">
              <div className="flex flex-col items-center pt-1">
                <span
                  className="h-2.5 w-2.5 rounded-full ring-4 ring-white"
                  style={{ backgroundColor: visual.lineHex }}
                  aria-hidden="true"
                />
                <span
                  className="my-1 h-7 w-0.5 rounded-full opacity-45"
                  style={{ backgroundColor: visual.lineHex }}
                  aria-hidden="true"
                />
                <span
                  className="h-2.5 w-2.5 rounded-full border-2 bg-white"
                  style={{ borderColor: visual.lineHex }}
                  aria-hidden="true"
                />
              </div>

              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-bold text-[#0f131a]">{entry.boardAt}</p>
                  <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#5a6272] shadow-2xs ring-1 ring-[#e0e5eb]">
                    {t('stopsShort', { count: entry.stopsBetween })}
                  </span>
                </div>
                <p className="truncate text-sm font-semibold text-[#334155]">{entry.alightAt}</p>
              </div>
            </div>
          </div>

          {/* Metadata Pills */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e0e5eb] bg-white px-3 py-1 font-semibold text-[#0f131a]">
              <Ticket className="h-3.5 w-3.5 text-[#0476af]" aria-hidden="true" />
              <span>{tRoutes('estFare', { fare: fareText })}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100/90 px-3 py-1 font-medium text-[#5a6272]">
              <MapPin className="h-3.5 w-3.5 text-[#0476af]" aria-hidden="true" />
              <span>{t('stopsBetween', { count: entry.stopsBetween })}</span>
            </span>
            <span className="rounded-full bg-slate-100/90 px-3 py-1 font-medium text-[#5a6272]">
              {entry.direction === 'forward' ? t('forward') : t('reverse')}
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#e0e5eb]/80 pt-4">
          <Link
            href={viewRouteHref}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0476af] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-all hover:bg-[#03608f] sm:text-sm"
          >
            <span>{t('viewRoute')}</span>
            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <SaveButton
              item={{
                id: `trip:${entry.boardAt}:${entry.alightAt}:${entry.route.slug}`,
                type: 'trip',
                from: entry.boardAt,
                to: entry.alightAt,
                routeSlug: entry.route.slug,
                label: `${entry.route.code}: ${entry.boardAt} → ${entry.alightAt}`
              }}
            />
            <ShareJourneyActions message={directShareMsg} />
            <GoogleMapsButton
              href={buildGoogleMapsDirectionsUrl({
                origin: {
                  name: entry.boardAt,
                  coord: lookupStopCoord(entry.boardAtSlug, entry.boardAt)
                },
                destination: {
                  name: entry.alightAt,
                  coord: lookupStopCoord(entry.alightAtSlug, entry.alightAt)
                }
              })}
            />
          </div>
        </div>
      </div>
    );
  }

  function renderJourneyCard(journey: JourneyOption, idx: number, planData: PlanResponse) {
    const fareText =
      journey.fare.min === journey.fare.max
        ? `${journey.fare.min}`
        : `${journey.fare.min}–${journey.fare.max}`;
    const busLegs = journey.legs.filter((l) => l.type === 'bus');
    const routeCodes = busLegs.map((l) => l.route.code).join(' → ');
    const routeSlugsKey = busLegs.map((l) => l.route.slug).join('+');
    const journeyQs = new URLSearchParams({
      from: planData.from.slug,
      to: planData.to.slug,
      option: String(idx)
    });
    if (womenOnly) journeyQs.set('womenOnly', 'true');
    if (sort !== 'stops') journeyQs.set('sort', sort);
    const journeyDetailHref = `/plan/journey?${journeyQs.toString()}`;
    const shareBaseUrl =
      process.env.NEXT_PUBLIC_SITE_URL || 'https://manzil-transit-web.vercel.app';
    const transferShareUrl = buildPlanShareUrl({
      fromSlug: planData.from.slug,
      toSlug: planData.to.slug,
      womenOnly,
      sort,
      locale: isUrdu ? 'ur' : 'en',
      baseUrl: shareBaseUrl
    });
    const transferShareMsg = buildTransferJourneyShareMessage({
      journey,
      fromName: planData.from.name,
      toName: planData.to.name,
      shareUrl: transferShareUrl,
      locale: isUrdu ? 'ur' : 'en'
    });

    let transferIdx = 0;

    return (
      <div
        key={`journey-${idx}-${routeSlugsKey}`}
        className="overflow-hidden rounded-[24px] border border-[#e0e5eb] bg-white shadow-[0_6px_24px_-12px_rgba(15,19,26,0.12)] transition-all duration-300 lg:hover:border-[#0476af]/40 lg:hover:shadow-[0_18px_40px_-18px_rgba(4,118,175,0.2)]"
      >
        {/* Top Multi-Bus Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e0e5eb] bg-[#f8fafc] px-5 py-4 sm:px-6 lg:py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            {busLegs.map((leg, bIdx) => {
              const v = FLEET_VISUAL[leg.route.category] || FLEET_VISUAL.other;
              return (
                <React.Fragment key={`${leg.route.slug}-${bIdx}`}>
                  {bIdx > 0 && (
                    <ArrowRight
                      className="h-3.5 w-3.5 text-[#94a3b8] rtl:rotate-180"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-extrabold shadow-2xs ${v.codeBg}`}
                  >
                    <bdi dir="ltr">{leg.route.code}</bdi>
                  </span>
                </React.Fragment>
              );
            })}
            <span className="ms-1 inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-100">
              <GitBranch className="h-3 w-3" aria-hidden="true" />
              <span>
                {journey.transfers === 1
                  ? t('transfersShort', { count: journey.transfers })
                  : t('transfersShortPlural', { count: journey.transfers })}
              </span>
            </span>
            {idx === 0 && (
              <span className="hidden items-center gap-1 rounded-full bg-[#0476af]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#0476af] lg:inline-flex">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>{t('bestOptionBadge')}</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-full border border-[#e0e5eb] bg-white px-3 py-1 text-[#0f131a] lg:hidden">
              {tRoutes('estFare', { fare: fareText })}
            </span>
            <span className="rounded-full bg-slate-200/70 px-3 py-1 text-[#334155]">
              {t('stopsShort', { count: journey.totalStops })}
            </span>
          </div>
        </div>

        {/* Body: Full-width stack on mobile/tablet, 2-column itinerary + action rail on desktop (lg+) */}
        <div className="lg:grid lg:grid-cols-12">
          {/* Vertical Thread Timeline */}
          <div className="p-5 sm:p-6 lg:col-span-9">
            <ol className="space-y-4 lg:space-y-3">
              {journey.legs.map((leg, legIdx) => {
                if (leg.type === 'walk') {
                  return (
                    <li key={`walk-${legIdx}`} className="flex items-start gap-3.5">
                      <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-amber-200 bg-amber-50 text-amber-700">
                        <Footprints className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="flex-1 rounded-2xl border border-dashed border-amber-200 bg-amber-50/50 px-4 py-3 text-sm lg:w-fit lg:flex-initial">
                        <p className="font-semibold text-[#0f131a]">
                          {leg.walkDistance && leg.walkMinutes
                            ? t.rich('walkDetailedLeg', {
                                from: leg.from.name,
                                to: leg.to.name,
                                distTag: () => <bdi dir="ltr">{leg.walkDistance}</bdi>,
                                minTag: () => <bdi dir="ltr">{leg.walkMinutes}</bdi>
                              })
                            : t('walkLeg', { from: leg.from.name, to: leg.to.name })}
                        </p>
                        {!leg.walkDistance && (
                          <p className="mt-0.5 text-xs text-amber-800/80">{t('walkNearbyNote')}</p>
                        )}
                      </div>
                    </li>
                  );
                }

                const visual = FLEET_VISUAL[leg.route.category] || FLEET_VISUAL.other;
                const isWomenOnly = Boolean(leg.womenOnly || leg.route.womenOnly);
                const nextLeg = journey.legs[legIdx + 1];
                const showTransferHere = Boolean(nextLeg);
                const tp = showTransferHere ? journey.transferPoints[transferIdx++] : undefined;

                return (
                  <React.Fragment key={`bus-${legIdx}-${leg.route.slug}`}>
                    <li className="flex items-start gap-3.5">
                      <span
                        className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white shadow-xs lg:mt-1"
                        style={{ backgroundColor: visual.lineHex }}
                      >
                        <Bus className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div
                        className="flex-1 space-y-2 rounded-2xl border border-[#e8edf3] bg-[#f8fafc]/70 p-4 lg:flex lg:items-center lg:justify-between lg:gap-6 lg:space-y-0 lg:bg-white lg:px-5 lg:py-3.5"
                        style={{ backgroundImage: visual.wash }}
                      >
                        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                          <span
                            className={`inline-flex min-h-[26px] items-center rounded-lg px-2.5 py-0.5 text-xs font-extrabold ${visual.codeBg}`}
                          >
                            <bdi dir="ltr">{leg.route.code}</bdi>
                          </span>
                          <Badge
                            categoryKey={leg.route.category}
                            label={leg.route.categoryName || leg.route.category}
                          />
                          {isWomenOnly && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-pink-200 bg-pink-50 px-2.5 py-0.5 text-[11px] font-semibold text-pink-800">
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                              <span>{tRoutes('womenOnlyBadge')}</span>
                            </span>
                          )}
                        </div>

                        {/* Mobile/Tablet prose line (unchanged) */}
                        <p className="text-sm font-medium leading-relaxed text-[#0f131a] lg:hidden">
                          {t.rich('takeBusLeg', {
                            codeTag: () => (
                              <bdi dir="ltr" className="font-bold text-[#0476af]">
                                {leg.route.code}
                              </bdi>
                            ),
                            from: leg.boardAt.name,
                            to: leg.alightAt.name,
                            stops: leg.stopsBetween
                          })}
                        </p>

                        {/* Desktop structured Origin -> Stops Pill -> Destination route line */}
                        <div className="hidden min-w-0 flex-1 items-center gap-3 lg:flex">
                          <span className="truncate text-sm font-bold text-[#0f131a]">
                            {leg.boardAt.name}
                          </span>
                          <div className="flex min-w-[110px] flex-1 items-center gap-2">
                            <span
                              className="h-px flex-1 border-t border-dashed"
                              style={{ borderColor: visual.lineHex, opacity: 0.45 }}
                              aria-hidden="true"
                            />
                            <span className="shrink-0 rounded-full border border-[#e0e5eb] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#5a6272]">
                              {t('stopsShort', { count: leg.stopsBetween })}
                            </span>
                            <span
                              className="h-px flex-1 border-t border-dashed"
                              style={{ borderColor: visual.lineHex, opacity: 0.45 }}
                              aria-hidden="true"
                            />
                          </div>
                          <span className="truncate text-sm font-bold text-[#0f131a]">
                            {leg.alightAt.name}
                          </span>
                        </div>
                      </div>
                    </li>

                    {showTransferHere && nextLeg?.type === 'bus' && (
                      <li className="ms-4 border-s-2 border-dashed border-[#0476af]/40 py-1 ps-6">
                        <div className="rounded-xl border border-sky-200/80 bg-sky-50/70 px-3.5 py-2.5 lg:inline-flex lg:flex-wrap lg:items-center lg:gap-x-3 lg:gap-y-1 lg:py-2">
                          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f131a]">
                            <GitBranch
                              className="hidden h-3.5 w-3.5 shrink-0 text-[#0476af] lg:inline"
                              aria-hidden="true"
                            />
                            <span>{t('changeAtStop', { stop: leg.alightAt.name })}</span>
                          </p>
                          {tp?.locationUnverified && (
                            <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 lg:mt-0">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{t('locationUnverifiedNote')}</span>
                            </p>
                          )}
                          {tp?.verifyLocation && (
                            <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-amber-800 lg:mt-0">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{t('verifyLocationNote')}</span>
                            </p>
                          )}
                        </div>
                      </li>
                    )}
                  </React.Fragment>
                );
              })}
            </ol>

            {/* Mobile/Tablet Footer Actions */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#e0e5eb]/80 pt-4 lg:hidden">
              <Link
                href={journeyDetailHref}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0476af] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-all hover:bg-[#03608f] sm:text-sm"
              >
                <span>{t('journeyDetailTitle')}</span>
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              </Link>

              <div className="flex flex-wrap items-center gap-2">
                <SaveButton
                  item={{
                    id: `trip:${planData.from.slug}:${planData.to.slug}:${routeSlugsKey}`,
                    type: 'trip',
                    from: planData.from.slug,
                    to: planData.to.slug,
                    label: `${planData.from.name} → ${planData.to.name} (${routeCodes})`
                  }}
                />
                <ShareJourneyActions message={transferShareMsg} />
                <GoogleMapsButton
                  href={buildGoogleMapsDirectionsUrl({
                    origin: {
                      name: planData.from.name,
                      coord: lookupStopCoord(planData.from.slug, planData.from.name)
                    },
                    destination: {
                      name: planData.to.name,
                      coord: lookupStopCoord(planData.to.slug, planData.to.name)
                    },
                    waypoints: busLegs.slice(0, -1).map((leg) => ({
                      name: leg.alightAt.name,
                      coord: lookupStopCoord(leg.alightAt.slug, leg.alightAt.name)
                    }))
                  })}
                />
              </div>
            </div>
          </div>

          {/* Desktop Fare Summary & Actions Rail (lg+) */}
          <div className="hidden lg:col-span-3 lg:flex lg:flex-col lg:justify-between lg:gap-5 lg:border-s lg:border-[#e8edf3] lg:bg-[#f8fafc]/80 lg:p-6">
            <div className="space-y-3">
              <div>
                <p className="font-mono-eyebrow text-[10px] font-bold text-[#5a6272]">
                  {tRoutes('estimated')}
                </p>
                <p className="mt-1 font-heading text-2xl font-extrabold tracking-tight text-[#0f131a]">
                  <bdi dir="ltr">Rs {fareText}</bdi>
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold text-[#5a6272]">
                <span className="rounded-full border border-[#e0e5eb] bg-white px-2.5 py-0.5">
                  {t('busesShort', { count: journey.buses })}
                </span>
                <span className="rounded-full border border-[#e0e5eb] bg-white px-2.5 py-0.5">
                  {journey.transfers === 1
                    ? t('transfersShort', { count: journey.transfers })
                    : t('transfersShortPlural', { count: journey.transfers })}
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              <Link
                href={journeyDetailHref}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#0476af] px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-[#0476af]/20 transition-all hover:bg-[#03608f]"
              >
                <span className="truncate">{t('journeyDetailTitle')}</span>
                <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden="true" />
              </Link>

              <div className="[&>div]:w-full [&_button]:w-full [&_button]:justify-center [&_button]:rounded-full">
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

              <ShareJourneyActions message={transferShareMsg} stacked />
              <GoogleMapsButton
                stacked
                href={buildGoogleMapsDirectionsUrl({
                  origin: {
                    name: planData.from.name,
                    coord: lookupStopCoord(planData.from.slug, planData.from.name)
                  },
                  destination: {
                    name: planData.to.name,
                    coord: lookupStopCoord(planData.to.slug, planData.to.name)
                  },
                  waypoints: busLegs.slice(0, -1).map((leg) => ({
                    name: leg.alightAt.name,
                    coord: lookupStopCoord(leg.alightAt.slug, leg.alightAt.name)
                  }))
                })}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const unifiedOptions = useMemo<UnifiedJourneyOption[]>(() => {
    if (!data) return [];
    const list: UnifiedJourneyOption[] = [];
    for (const entry of data.results || []) {
      list.push({
        kind: 'direct',
        entry,
        colors: [getFleetLineColor(entry.route.category, entry.route.code)],
        codes: [entry.route.code]
      });
    }
    for (const journey of data.journeys || []) {
      const busLegs = journey.legs.filter((l) => l.type === 'bus');
      list.push({
        kind: 'transfer',
        journey,
        colors: busLegs.map((l) => getFleetLineColor(l.route.category, l.route.code)),
        codes: busLegs.map((l) => l.route.code)
      });
    }
    return list;
  }, [data]);

  const safeSelectedIdx =
    unifiedOptions.length > 0
      ? Math.min(selectedOptionIdx, unifiedOptions.length - 1)
      : 0;
  const activeOption = unifiedOptions[safeSelectedIdx] ?? null;
  const [fullStopsBySlug, setFullStopsBySlug] = useState<Record<string, RouteStop[]>>({});
  const [extendedMapRoutes, setExtendedMapRoutes] = useState<MapDatasetRoute[]>([]);

  const needsExtendedMap = useMemo(() => {
    if (!activeOption) return false;
    const cats =
      activeOption.kind === 'direct'
        ? [activeOption.entry.route.category]
        : activeOption.journey.legs.filter((l) => l.type === 'bus').map((l) => l.route.category);
    return cats.some((c) => c === 'mini_bus' || c === 'coach' || c === 'named_route' || c === 'other');
  }, [activeOption]);

  // Lazy-load OSRM on-road geometry for mini_bus, coach & other only when needed
  useEffect(() => {
    if (!needsExtendedMap || extendedMapRoutes.length > 0) return;
    let cancelled = false;
    import('@/data/karachi-bus-map-extended.json')
      .then((mod) => {
        if (cancelled) return;
        const routes = (mod.default?.routes || mod.routes || []) as unknown as MapDatasetRoute[];
        if (routes.length > 0) {
          setExtendedMapRoutes(routes);
        }
      })
      .catch(() => {
        // Ignore if extended dataset unavailable
      });
    return () => {
      cancelled = true;
    };
  }, [needsExtendedMap, extendedMapRoutes.length]);

  const allDatasetRoutes = useMemo(
    () =>
      extendedMapRoutes.length > 0
        ? [...PLANNER_DATASET_ROUTES, ...extendedMapRoutes]
        : PLANNER_DATASET_ROUTES,
    [extendedMapRoutes]
  );

  // Load full ordered DB stops for active core/extended fleet legs so every stop pair
  // (even stops not in stop-coordinates.json) snaps cleanly onto the solid road line.
  useEffect(() => {
    if (!activeOption) return;
    const legTargets =
      activeOption.kind === 'direct'
        ? [activeOption.entry.route]
        : activeOption.journey.legs
            .filter((l) => l.type === 'bus')
            .map((l) => l.route);
    const missing = Array.from(
      new Set(
        legTargets
          .filter((r) => MAP_ENABLED_CATEGORIES.has(r.category) && !fullStopsBySlug[r.slug])
          .map((r) => r.slug)
      )
    );
    if (missing.length === 0) return;

    let cancelled = false;
    Promise.all(
      missing.map(async (slug) => {
        const routeData = await fetchRouteWithCache(slug);
        return routeData?.stops?.length ? { slug, stops: routeData.stops } : null;
      })
    ).then((results) => {
      if (cancelled) return;
      const patch: Record<string, RouteStop[]> = {};
      for (const item of results) {
        if (item) patch[item.slug] = item.stops;
      }
      if (Object.keys(patch).length > 0) {
        setFullStopsBySlug((prev) => ({ ...prev, ...patch }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [activeOption, fullStopsBySlug]);

  const activeMapData = useMemo(() => {
    if (!activeOption) return null;
    return buildJourneyMapData(
      activeOption,
      allDatasetRoutes,
      VERIFIED_STOP_COORDS,
      fullStopsBySlug
    );
  }, [activeOption, allDatasetRoutes, fullStopsBySlug]);

  const showSplitResults = Boolean(
    !loading && data && unifiedOptions.length > 0 && !editingSearch && activeOption && activeMapData
  );

  function renderAccordionOptionCard(option: UnifiedJourneyOption, idx: number, planData: PlanResponse, isActive: boolean) {
    const shareBaseUrl =
      process.env.NEXT_PUBLIC_SITE_URL || 'https://manzil-transit-web.vercel.app';
    const localeKey = isUrdu ? 'ur' : 'en';

    const fareObj = option.kind === 'direct' ? option.entry.fare : option.journey.fare;
    const fareText =
      fareObj.min === fareObj.max ? `${fareObj.min}` : `${fareObj.min}–${fareObj.max}`;
    const totalStops =
      option.kind === 'direct' ? option.entry.stopsBetween : option.journey.totalStops;
    const codes = option.codes;
    const busLegs =
      option.kind === 'transfer' ? option.journey.legs.filter((l) => l.type === 'bus') : [];

    return (
      <div
        key={`acc-opt-${idx}-${codes.join('-')}`}
        className="overflow-hidden rounded-2xl bg-white transition-all duration-200"
        style={{
          border: isActive ? '1px solid #b6daf0' : '1px solid #e6ebf1',
          boxShadow: isActive
            ? '0 14px 32px -20px rgba(4, 118, 175, 0.35)'
            : '0 2px 10px -8px rgba(15, 19, 26, 0.08)'
        }}
      >
        {/* Selectable Route Comparison Header (Real Bus Codes + Stops + Fare) */}
        <button
          type="button"
          aria-expanded={isActive}
          onClick={() => setSelectedOptionIdx(idx)}
          className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-start transition-colors hover:bg-[#f8fbfe]"
          style={{ backgroundColor: isActive ? '#f4fafe' : '#ffffff' }}
        >
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {option.kind === 'direct' ? (
                <span className="inline-flex min-h-[24px] items-center rounded-md bg-[#0476af] px-2.5 py-0.5 text-xs font-extrabold text-white">
                  <bdi dir="ltr">{option.entry.route.code}</bdi>
                </span>
              ) : (
                busLegs.map((leg, bIdx) => (
                  <React.Fragment key={`hdr-${leg.route.slug}-${bIdx}`}>
                    {bIdx > 0 && (
                      <ArrowRight
                        className="h-3 w-3 shrink-0 text-[#94a3b8] rtl:rotate-180"
                        aria-hidden="true"
                      />
                    )}
                    <span className="inline-flex min-h-[24px] items-center rounded-md bg-[#0476af] px-2.5 py-0.5 text-xs font-extrabold text-white">
                      <bdi dir="ltr">{leg.route.code}</bdi>
                    </span>
                  </React.Fragment>
                ))
              )}
            </div>

            <p className="text-[11px] font-medium text-[#64748b]">
              {option.kind === 'direct'
                ? option.entry.route.categoryName || t('directBadge')
                : option.journey.transfers === 1
                  ? t('transfersShort', { count: option.journey.transfers })
                  : t('transfersShortPlural', { count: option.journey.transfers })}
              {idx === 0 ? ` · ${t('bestOptionBadge')}` : ''}
            </p>
          </div>

          <div className="shrink-0 text-end">
            <p className="font-heading text-[15px] font-extrabold text-[#0f131a]">
              <bdi dir="ltr">Rs {fareText}</bdi>
            </p>
            <p className="text-[11px] font-medium text-[#64748b]">
              {t('stopsShort', { count: totalStops })}
            </p>
          </div>
        </button>

        {/* Expanded Details for Active Option Only */}
        {isActive && (() => {
          if (option.kind === 'direct') {
            const entry = option.entry;
            const viewRouteHref = `/routes/${encodeURIComponent(entry.route.slug)}?from=${encodeURIComponent(
              entry.boardAtSlug || toStopSlug(entry.boardAt)
            )}&to=${encodeURIComponent(entry.alightAtSlug || toStopSlug(entry.alightAt))}`;
            const shareUrl = buildPlanShareUrl({
              fromSlug: planData.from.slug,
              toSlug: planData.to.slug,
              womenOnly,
              sort,
              locale: localeKey,
              baseUrl: shareBaseUrl
            });
            const shareMsg = buildDirectJourneyShareMessage({
              entry,
              fromName: planData.from.name,
              toName: planData.to.name,
              shareUrl,
              locale: localeKey
            });

            return (
              <div
                className="space-y-4 px-4 pb-4 pt-4"
                style={{ borderTop: '1px solid #e6f0f8' }}
              >
                {/* Clean open vertical stepper (no nested boxes) */}
                <div className="grid grid-cols-[16px_minmax(0,1fr)] gap-x-3">
                  {/* Origin stop */}
                  <div className="flex flex-col items-center">
                    <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#0476af]" />
                    <span className="my-1 w-[2px] flex-1 bg-[#0476af]/30" />
                  </div>
                  <div className="min-w-0 pb-3.5">
                    <p className="text-sm font-bold leading-snug text-[#0f131a]">
                      {entry.boardAt}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#64748b]">
                      <span className="font-bold text-[#0476af]">
                        <bdi dir="ltr">{entry.route.code}</bdi>
                      </span>
                      <span>· {entry.direction === 'forward' ? t('forward') : t('reverse')}</span>
                      <span>· {t('directBadge')}</span>
                      {entry.route.womenOnly && (
                        <span className="inline-flex items-center gap-1 font-semibold text-pink-700">
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          <span>{tRoutes('womenOnlyBadge')}</span>
                        </span>
                      )}
                    </p>
                  </div>

                  {/* Destination stop */}
                  <div className="flex flex-col items-center">
                    <span className="mt-1 h-3 w-3 shrink-0 rounded-full border-2 border-[#0476af] bg-white ring-2 ring-[#0476af]/15" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold leading-snug text-[#0f131a]">
                      {entry.alightAt}
                    </p>
                  </div>
                </div>

                {/* Balanced action footer: expandable stops dropdown + equal 1x2 Save / WhatsApp */}
                <div className="space-y-2 border-t border-[#edf1f5] pt-3.5">
                  <RouteStopsDropdown
                    key={`direct-stops-${entry.route.slug}-${entry.boardAtSlug || entry.boardAt}-${entry.alightAtSlug || entry.alightAt}`}
                    label={t('journeyDetailTitle')}
                    legs={[
                      {
                        routeSlug: entry.route.slug,
                        routeCode: entry.route.code,
                        boardSlug: entry.boardAtSlug || toStopSlug(entry.boardAt),
                        boardName: entry.boardAt,
                        alightSlug: entry.alightAtSlug || toStopSlug(entry.alightAt),
                        alightName: entry.alightAt,
                        stopsBetween: entry.stopsBetween
                      }
                    ]}
                    fullPageHref={viewRouteHref}
                    fullPageLabel={t('viewRoute')}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <SaveButton
                      fullWidth
                      item={{
                        id: `trip:${entry.boardAt}:${entry.alightAt}:${entry.route.slug}`,
                        type: 'trip',
                        from: entry.boardAt,
                        to: entry.alightAt,
                        routeSlug: entry.route.slug,
                        label: `${entry.route.code}: ${entry.boardAt} → ${entry.alightAt}`
                      }}
                    />
                    <ShareJourneyActions fullWidth message={shareMsg} />
                  </div>
                  <GoogleMapsButton
                    fullWidth
                    href={buildGoogleMapsDirectionsUrl({
                      origin: {
                        name: entry.boardAt,
                        coord: lookupStopCoord(entry.boardAtSlug, entry.boardAt)
                      },
                      destination: {
                        name: entry.alightAt,
                        coord: lookupStopCoord(entry.alightAtSlug, entry.alightAt)
                      }
                    })}
                  />
                </div>
              </div>
            );
          }

          const journey = option.journey;
          const journeyIdx = idx - (planData.results?.length || 0);
          const routeCodes = busLegs.map((l) => l.route.code).join(' → ');
          const routeSlugsKey = busLegs.map((l) => l.route.slug).join('+');
          const journeyQs = new URLSearchParams({
            from: planData.from.slug,
            to: planData.to.slug,
            option: String(Math.max(0, journeyIdx))
          });
          if (womenOnly) journeyQs.set('womenOnly', 'true');
          if (sort !== 'stops') journeyQs.set('sort', sort);
          const journeyDetailHref = `/plan/journey?${journeyQs.toString()}`;
          const transferShareUrl = buildPlanShareUrl({
            fromSlug: planData.from.slug,
            toSlug: planData.to.slug,
            womenOnly,
            sort,
            locale: localeKey,
            baseUrl: shareBaseUrl
          });
          const transferShareMsg = buildTransferJourneyShareMessage({
            journey,
            fromName: planData.from.name,
            toName: planData.to.name,
            shareUrl: transferShareUrl,
            locale: localeKey
          });
          let tIdx = 0;

          return (
            <div
              className="space-y-4 px-4 pb-4 pt-4"
              style={{ borderTop: '1px solid #e6f0f8' }}
            >
              {/* Clean open vertical stepper (no nested sub-cards or repeated heavy badges) */}
              <ol className="space-y-0">
                {journey.legs.map((leg, legIdx) => {
                  const isLastLeg = legIdx === journey.legs.length - 1;

                  if (leg.type === 'walk') {
                    tIdx++;
                    return (
                      <React.Fragment key={`acc-walk-${legIdx}`}>
                        <li className="grid grid-cols-[16px_minmax(0,1fr)] gap-x-3">
                          <div className="flex flex-col items-center">
                            <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full border-2 border-amber-500 bg-white" />
                            <span className="my-1 min-h-[24px] w-0 flex-1 border-s-2 border-dashed border-amber-400/70" />
                          </div>
                          <div className="min-w-0 pb-3">
                            <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                              <Footprints className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>
                                {leg.walkDistance && leg.walkMinutes
                                  ? t.rich('walkDetailedLeg', {
                                      from: leg.from.name,
                                      to: leg.to.name,
                                      distTag: () => <bdi dir="ltr">{leg.walkDistance}</bdi>,
                                      minTag: () => <bdi dir="ltr">{leg.walkMinutes}</bdi>
                                    })
                                  : t('walkLeg', { from: leg.from.name, to: leg.to.name })}
                              </span>
                            </p>
                          </div>
                        </li>
                        {isLastLeg && (
                          <li className="grid grid-cols-[16px_minmax(0,1fr)] gap-x-3">
                            <div className="flex flex-col items-center">
                              <span className="mt-1 h-3 w-3 shrink-0 rounded-full border-2 border-[#0476af] bg-white ring-2 ring-[#0476af]/15" />
                            </div>
                            <p className="text-sm font-bold leading-snug text-[#0f131a]">
                              {leg.to.name}
                            </p>
                          </li>
                        )}
                      </React.Fragment>
                    );
                  }

                  const prevLeg = journey.legs[legIdx - 1];
                  const isTransferBoarding = Boolean(prevLeg && prevLeg.type === 'bus');
                  const transferPoint = isTransferBoarding
                    ? journey.transferPoints[tIdx++]
                    : undefined;
                  const transferNote = isTransferBoarding
                    ? t('changeAtStop', { stop: leg.boardAt.name })
                    : null;

                  return (
                    <React.Fragment key={`acc-bus-${legIdx}-${leg.route.slug}`}>
                      <li className="grid grid-cols-[16px_minmax(0,1fr)] gap-x-3">
                        <div className="flex flex-col items-center">
                          {legIdx === 0 ? (
                            <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#0476af]" />
                          ) : (
                            <span className="mt-1 h-3 w-3 shrink-0 rounded-full border-2 border-[#0476af] bg-white" />
                          )}
                          <span className="my-1 min-h-[30px] w-[2px] flex-1 bg-[#0476af]/30" />
                        </div>
                        <div className="min-w-0 pb-3.5">
                          <p className="text-sm font-bold leading-snug text-[#0f131a]">
                            {leg.boardAt.name}
                          </p>
                          {transferNote && (
                            <p className="mt-0.5 text-[11px] font-medium text-[#0476af]">
                              {transferNote}
                            </p>
                          )}
                          {transferPoint?.locationUnverified && (
                            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-amber-800">
                              <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>{t('locationUnverifiedBadge')}</span>
                            </p>
                          )}
                          {transferPoint?.verifyLocation && (
                            <p className="mt-0.5 text-[11px] text-amber-800">
                              {t('verifyLocationNote')}
                            </p>
                          )}
                          <p className="mt-1 text-xs text-[#64748b]">
                            <span className="font-bold text-[#0476af]">
                              <bdi dir="ltr">{leg.route.code}</bdi>
                            </span>
                            <span> · {t('stopsShort', { count: leg.stopsBetween })}</span>
                          </p>
                        </div>
                      </li>

                      {isLastLeg && (
                        <li className="grid grid-cols-[16px_minmax(0,1fr)] gap-x-3">
                          <div className="flex flex-col items-center">
                            <span className="mt-1 h-3 w-3 shrink-0 rounded-full border-2 border-[#0476af] bg-white ring-2 ring-[#0476af]/15" />
                          </div>
                          <p className="text-sm font-bold leading-snug text-[#0f131a]">
                            {leg.alightAt.name}
                          </p>
                        </li>
                      )}
                    </React.Fragment>
                  );
                })}
              </ol>

              {/* Balanced action footer: expandable stops dropdown + equal 1x2 Save / WhatsApp */}
              <div className="space-y-2 border-t border-[#edf1f5] pt-3.5">
                <RouteStopsDropdown
                  key={`transfer-stops-${planData.from.slug}-${planData.to.slug}-${routeSlugsKey}`}
                  label={t('journeyDetailTitle')}
                  legs={busLegs.map((leg, bIdx) => ({
                    routeSlug: leg.route.slug,
                    routeCode: leg.route.code,
                    boardSlug: leg.boardAt.slug,
                    boardName: leg.boardAt.name,
                    alightSlug: leg.alightAt.slug,
                    alightName: leg.alightAt.name,
                    stopsBetween: leg.stopsBetween,
                    transferNote:
                      bIdx < busLegs.length - 1
                        ? t('changeAtStop', { stop: leg.alightAt.name })
                        : null
                  }))}
                  fullPageHref={journeyDetailHref}
                  fullPageLabel={t('viewRoute')}
                />
                <div className="grid grid-cols-2 gap-2">
                  <SaveButton
                    fullWidth
                    item={{
                      id: `trip:${planData.from.slug}:${planData.to.slug}:${routeSlugsKey}`,
                      type: 'trip',
                      from: planData.from.slug,
                      to: planData.to.slug,
                      label: `${planData.from.name} → ${planData.to.name} (${routeCodes})`
                    }}
                  />
                  <ShareJourneyActions fullWidth message={transferShareMsg} />
                </div>
                <GoogleMapsButton
                  fullWidth
                  href={buildGoogleMapsDirectionsUrl({
                    origin: {
                      name: planData.from.name,
                      coord: lookupStopCoord(planData.from.slug, planData.from.name)
                    },
                    destination: {
                      name: planData.to.name,
                      coord: lookupStopCoord(planData.to.slug, planData.to.name)
                    },
                    waypoints: busLegs.slice(0, -1).map((leg) => ({
                      name: leg.alightAt.name,
                      coord: lookupStopCoord(leg.alightAt.slug, leg.alightAt.name)
                    }))
                  })}
                />
              </div>
            </div>
          );
        })()}
      </div>
    );
  }

  return (
    <div className="space-y-10 sm:space-y-12">
      {/* =====================================================================
          MODE A: ORIGINAL MANZIL TRANSIT DASHBOARD + STICKY LIVE ROUTE MAP
         ===================================================================== */}
      {showSplitResults && data && activeOption && activeMapData ? (
        <JourneySplitLayout
          dragHandleLabel={t('sheetDragLabel')}
          mapSlot={
            <JourneyRouteMap
              data={activeMapData}
              mobileEdgeToEdge
              onBack={() => {
                setEditingSearch(false);
                setData(null);
                router.push('/plan');
              }}
              backLabel={t('backToSearch')}
              routeCountLabel={
                unifiedOptions.length === 1
                  ? t('routesAvailableSingle')
                  : t('routesAvailable', { count: unifiedOptions.length })
              }
            />
          }
          desktopToolbar={
            <div className="mb-4 hidden items-center justify-between gap-2 lg:flex">
              <button
                type="button"
                onClick={() => {
                  setEditingSearch(false);
                  setData(null);
                  router.push('/plan');
                }}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 text-xs font-bold text-[#334155] transition-colors hover:text-[#0476af]"
              >
                <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                <span>{t('backToSearch')}</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSwap}
                  aria-label={t('reverseTrip')}
                  title={t('reverseTrip')}
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-white text-[#0476af] transition-colors hover:bg-sky-50"
                  style={{ border: '1px solid #e0e5eb' }}
                >
                  <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingSearch(true)}
                  className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl bg-white px-3.5 text-xs font-bold text-[#0f131a] transition-colors hover:bg-sky-50 hover:text-[#0476af]"
                  style={{ border: '1px solid #e0e5eb' }}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('editTrip')}</span>
                </button>
              </div>
            </div>
          }
          summaryHeader={
            <div
              className="overflow-hidden rounded-2xl bg-white"
              style={{
                border: '1px solid #e6ebf1',
                boxShadow: '0 10px 28px -18px rgba(15, 19, 26, 0.14)'
              }}
            >
              <div className="flex items-start justify-between gap-3 p-3.5 sm:p-4">
                <div className="min-w-0 space-y-2">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#0476af]">
                    {unifiedOptions.length === 1
                      ? t('routesAvailableSingle')
                      : t('routesAvailable', { count: unifiedOptions.length })}
                  </p>
                  <h1 className="font-heading flex flex-wrap items-center gap-x-2 gap-y-1 text-lg font-bold leading-snug text-[#0f131a] sm:text-xl">
                    <span>{data.from.name}</span>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-[#0476af] rtl:rotate-180"
                      aria-hidden="true"
                    />
                    <span className="text-[#0476af]">{data.to.name}</span>
                  </h1>
                </div>

                {/* Mobile-only compact Swap + Edit buttons */}
                <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
                  <button
                    type="button"
                    onClick={handleSwap}
                    aria-label={t('reverseTrip')}
                    title={t('reverseTrip')}
                    className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-[#f7f9fc] text-[#0476af] transition-colors hover:bg-sky-50"
                    style={{ border: '1px solid #e0e5eb' }}
                  >
                    <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSearch(true)}
                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#f7f9fc] px-3 text-xs font-bold text-[#0f131a] transition-colors hover:bg-sky-50 hover:text-[#0476af]"
                    style={{ border: '1px solid #e0e5eb' }}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('editTrip')}</span>
                  </button>
                </div>
              </div>
            </div>
          }
          sheetBody={
            <>
              {(data.autoCorrected?.from || data.autoCorrected?.to) && (
                <div
                  role="status"
                  className="flex flex-wrap items-center gap-2 rounded-2xl border border-sky-200/80 bg-sky-50/70 px-3.5 py-2.5 text-xs text-[#0f131a]"
                >
                  <span className="font-semibold text-[#5a6272]">{t('autoCorrectedNotice')}</span>
                  {data.autoCorrected.from && (
                    <span className="rounded-full bg-white px-2.5 py-0.5 font-bold text-[#0476af] ring-1 ring-sky-200">
                      {data.autoCorrected.from.original} → {data.autoCorrected.from.corrected}
                    </span>
                  )}
                  {data.autoCorrected.to && (
                    <span className="rounded-full bg-white px-2.5 py-0.5 font-bold text-[#0476af] ring-1 ring-sky-200">
                      {data.autoCorrected.to.original} → {data.autoCorrected.to.corrected}
                    </span>
                  )}
                </div>
              )}

              {unifiedOptions.length > 1 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[#5a6272]">{t('chooseRoute')}</p>
                  <div
                    role="group"
                    aria-label={t('chooseRoute')}
                    className="flex flex-wrap items-center gap-2"
                  >
                    {unifiedOptions.map((opt, idx) => {
                      const isSelected = idx === safeSelectedIdx;
                      return (
                        <button
                          key={`choose-opt-${idx}-${opt.codes.join('-')}`}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setSelectedOptionIdx(idx)}
                          className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                            isSelected
                              ? 'bg-[#0476af] text-white shadow-xs'
                              : 'bg-white text-[#0f131a] hover:border-[#b6daf0] hover:text-[#0476af]'
                          }`}
                          style={{
                            border: isSelected ? '1px solid #0476af' : '1px solid #e0e5eb'
                          }}
                        >
                          {opt.codes.map((code, cIdx) => (
                            <React.Fragment key={`choose-code-${idx}-${cIdx}-${code}`}>
                              {cIdx > 0 && (
                                <ArrowRight
                                  className={`h-3 w-3 shrink-0 rtl:rotate-180 ${
                                    isSelected ? 'text-white/80' : 'text-[#94a3b8]'
                                  }`}
                                  aria-hidden="true"
                                />
                              )}
                              <bdi dir="ltr">{code}</bdi>
                            </React.Fragment>
                          ))}
                          {idx === 0 && (
                            <span
                              className={`text-[10px] font-semibold ${
                                isSelected ? 'text-white/85' : 'text-[#0476af]'
                              }`}
                            >
                              · {t('optionBest')}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {renderAccordionOptionCard(activeOption, safeSelectedIdx, data, true)}
              </div>
            </>
          }
        />
      ) : (
        <>
          {/* =====================================================================
              MODE B: SPLIT HERO: LEFT TITLE/PILLS + RIGHT PLANNER TICKET CARD
             ===================================================================== */}
          <div className="grid items-center gap-5 sm:gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-10">
        {heroSlot && <div className="min-w-0">{heroSlot}</div>}

        <div
          className={
            heroSlot
              ? 'mx-auto w-full max-w-[540px] lg:mx-0 lg:max-w-none'
              : 'w-full'
          }
        >
          <div
            className="relative rounded-[24px] bg-white sm:rounded-[28px]"
            style={{
              border: '1px solid #e6ebf1',
              boxShadow: '0 24px 64px -22px rgba(15, 19, 26, 0.12)'
            }}
          >
            {/* Top Metadata Strip (Tablet & Desktop only) */}
            <div
              className="hidden items-center justify-between px-5 py-2.5 sm:flex sm:px-6 sm:py-3"
              style={{ borderBottom: '1px solid #edf1f5' }}
            >
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#5a6272]">
                {t('title')}
              </span>
              <span className="font-mono text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#0476af]">
                {tHome('heroCardBrandTag')}
              </span>
            </div>

            <div className="px-4 pt-4 sm:px-6 sm:pt-4">
              {/* Mic stays centered at top, with horizontal divider line below */}
              <NaturalSearchBar
                onResolveBoth={handleNaturalBoth}
                onResolveDestinationOnly={handleNaturalDestinationOnly}
                onResolveOriginOnly={handleNaturalOriginOnly}
              />
            </div>

            <form onSubmit={handleSubmit}>
              {/* Stacked FROM -> Swap -> TO Fields */}
              <div className="px-4 pb-2 sm:px-6">
                <div className="space-y-1">
                  <div className="relative z-20 min-w-0">
                    <label htmlFor="plan-from" className="mb-1 flex items-center gap-1.5 sm:mb-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#4a7b91]" aria-hidden="true" />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#1e293b] sm:text-xs">
                        {t('fromLabel')}
                      </span>
                    </label>
                    <StopCombobox
                      id="plan-from"
                      label=""
                      placeholder={t('fromPlaceholder')}
                      value={fromInput}
                      onChange={(val) => {
                        setFromInput(val);
                        setFromSlug('');
                        setFromLandmarkNote(null);
                      }}
                      onSelect={(stop) => {
                        setFromSlug(stop.slug);
                        setFromLandmarkNote(null);
                      }}
                      onSelectLandmark={(lm) => resolveLandmarkSelection('from', lm)}
                      endAction={
                        <button
                          type="button"
                          onClick={() => setLocationModalOpen(true)}
                          aria-label={tLiveLocation('currentLocation')}
                          title={tLiveLocation('currentLocation')}
                          className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] text-[#0476af] transition-colors hover:bg-[#0476af]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0476af]"
                        >
                          <LocateFixed className="h-[18px] w-[18px]" aria-hidden="true" />
                        </button>
                      }
                    />
                    {fromLandmarkNote && !fromLandmarkNote.stopName && fromLandmarkNote.choices && (
                      <div className="mt-1.5 space-y-1 rounded-xl border border-amber-200 bg-amber-50/70 p-2 text-xs">
                        <p className="font-semibold text-amber-950">
                          {tLandmarks('chooseStop', { landmark: fromLandmarkNote.landmarkName })}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {fromLandmarkNote.choices.map((ch) => (
                            <button
                              key={`lm-from-${ch.slug}`}
                              type="button"
                              onClick={() => {
                                setFromInput(ch.name);
                                setFromSlug(ch.slug);
                                setFromLandmarkNote(null);
                              }}
                              className="cursor-pointer rounded-full border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0f131a] hover:border-[#0476af] hover:text-[#0476af]"
                            >
                              {ch.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Centered circular vertical swap button between hairline dividers */}
                  <div className="relative z-10 flex items-center py-0.5">
                    <div
                      aria-hidden="true"
                      className="h-px flex-1"
                      style={{ backgroundColor: '#e8edf3' }}
                    />
                    <button
                      type="button"
                      aria-label={t('swapLabel')}
                      title={t('swapLabel')}
                      onClick={handleSwap}
                      className="mx-2.5 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#0476af] transition-all hover:bg-[#0476af] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0476af]"
                      style={{
                        backgroundColor: '#f4f7fa',
                        border: '1px solid #e0e5eb'
                      }}
                    >
                      <ArrowUpDown
                        className={`h-3.5 w-3.5 transition-transform duration-300 ${
                          swapSpin ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    <div
                      aria-hidden="true"
                      className="h-px flex-1"
                      style={{ backgroundColor: '#e8edf3' }}
                    />
                  </div>

                  <div className="relative z-10 min-w-0">
                    <label htmlFor="plan-to" className="mb-1 flex items-center gap-1.5 sm:mb-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#4a7b91]" aria-hidden="true" />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#1e293b] sm:text-xs">
                        {t('toLabel')}
                      </span>
                    </label>
                    <StopCombobox
                      id="plan-to"
                      label=""
                      placeholder={t('toPlaceholder')}
                      value={toInput}
                      onChange={(val) => {
                        setToInput(val);
                        setToSlug('');
                        setToLandmarkNote(null);
                      }}
                      onSelect={(stop) => {
                        setToSlug(stop.slug);
                        setToLandmarkNote(null);
                      }}
                      onSelectLandmark={(lm) => resolveLandmarkSelection('to', lm)}
                    />
                    {toLandmarkNote && !toLandmarkNote.stopName && toLandmarkNote.choices && (
                      <div className="mt-1.5 space-y-1 rounded-xl border border-amber-200 bg-amber-50/70 p-2 text-xs">
                        <p className="font-semibold text-amber-950">
                          {tLandmarks('chooseStop', { landmark: toLandmarkNote.landmarkName })}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {toLandmarkNote.choices.map((ch) => (
                            <button
                              key={`lm-to-${ch.slug}`}
                              type="button"
                              onClick={() => {
                                setToInput(ch.name);
                                setToSlug(ch.slug);
                                setToLandmarkNote(null);
                              }}
                              className="cursor-pointer rounded-full border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0f131a] hover:border-[#0476af] hover:text-[#0476af]"
                            >
                              {ch.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Subtle Divider */}
              <div
                aria-hidden="true"
                className="mx-4 my-2.5 sm:mx-6 sm:my-2"
                style={{ borderTop: '1px solid #edf1f5' }}
              />

              {/* Controls: stacked on narrow mobile (prevents "Wome..." truncation), 1x2 on sm+ */}
              <div className="flex flex-col gap-2.5 px-4 pb-4 pt-1 sm:grid sm:grid-cols-2 sm:gap-3 sm:px-6 sm:pb-5 sm:pt-1.5">
                <button
                  type="button"
                  role="switch"
                  aria-checked={womenOnly}
                  onClick={() => {
                    const nextW = !womenOnly;
                    setWomenOnly(nextW);
                    if (urlFrom && urlTo) pushUrl(urlFrom, urlTo, nextW, sort);
                  }}
                  className={`flex min-h-[46px] min-w-0 w-full cursor-pointer items-center justify-between gap-1.5 rounded-2xl px-3 py-2 text-start text-xs font-semibold leading-tight transition-all sm:px-3.5 sm:text-[13px] ${
                    womenOnly
                      ? 'bg-pink-600 text-white shadow-sm shadow-pink-600/25'
                      : 'text-pink-900 hover:bg-pink-100/70'
                  }`}
                  style={
                    womenOnly
                      ? { border: '1px solid #db2777' }
                      : { backgroundColor: '#fdf2f6', border: '1px solid #fbcfe8' }
                  }
                >
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <Bus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{t('womenOnly')}</span>
                  </span>
                  <span
                    className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                      womenOnly ? 'bg-white/30' : 'bg-pink-300/80'
                    }`}
                  >
                    <span
                      className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                        womenOnly ? 'translate-x-4 rtl:-translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>

                <button
                  type="submit"
                  disabled={loading}
                  className="group flex min-h-[46px] min-w-0 w-full cursor-pointer items-center justify-between gap-1.5 rounded-2xl bg-[#0476af] px-3.5 text-xs font-bold text-white shadow-lg shadow-[#0476af]/25 transition-colors hover:bg-[#03608f] disabled:opacity-60 sm:px-4 sm:text-sm"
                >
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    {loading ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                    ) : (
                      <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">{loading ? t('loading') : t('findBuses')}</span>
                  </span>
                  {!loading && (
                    <ArrowRight
                      className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
                      aria-hidden="true"
                    />
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Live Location Popup Modal (Opened from "Show my location" next to Women-only) */}
      {locationModalOpen && (
        <LiveLocation
          routes={PLANNER_MAP_ROUTES}
          onSelectStop={handleSelectNearbyStop}
          variant="modal"
          onClose={() => setLocationModalOpen(false)}
        />
      )}

      {/* =====================================================================
          LOADING SKELETONS
         ===================================================================== */}
      {loading && (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-4 rounded-[24px] border border-[#e0e5eb] bg-white p-6">
            <div className="flex items-center gap-2">
              <Skeleton className="h-7 w-16 rounded-xl" />
              <Skeleton className="h-6 w-28 rounded-full" />
            </div>
            <Skeleton className="h-20 w-full rounded-2xl" />
            <div className="flex gap-2">
              <Skeleton className="h-6 w-24 rounded-full" />
              <Skeleton className="h-6 w-28 rounded-full" />
            </div>
          </div>
          <div className="space-y-4 rounded-[24px] border border-[#e0e5eb] bg-white p-6">
            <div className="flex items-center gap-2">
              <Skeleton className="h-7 w-16 rounded-xl" />
              <Skeleton className="h-6 w-28 rounded-full" />
            </div>
            <Skeleton className="h-20 w-full rounded-2xl" />
            <div className="flex gap-2">
              <Skeleton className="h-6 w-24 rounded-full" />
              <Skeleton className="h-6 w-28 rounded-full" />
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          AMBIGUOUS / DID-YOU-MEAN STOP DISAMBIGUATION
         ===================================================================== */}
      {!loading && candidates && (
        <div
          className={`rounded-[24px] border p-6 space-y-3 ${
            candidates.isDidYouMean
              ? 'border-sky-200 bg-sky-50/70'
              : 'border-amber-200 bg-amber-50/60'
          }`}
        >
          <p
            className={`text-sm font-semibold ${
              candidates.isDidYouMean ? 'text-[#0f131a]' : 'text-amber-950'
            }`}
          >
            {candidates.isDidYouMean ? t('didYouMean') : t('ambiguousTitle')}
          </p>
          <div className="flex flex-wrap gap-2">
            {candidates.list.map((c, idx) => (
              <button
                key={c._id}
                type="button"
                onClick={() => {
                  if (candidates.field === 'to') {
                    pushUrl(fromSlug || fromInput, c.slug, womenOnly, sort);
                  } else {
                    pushUrl(c.slug, toSlug || toInput, womenOnly, sort);
                  }
                }}
                className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-semibold shadow-2xs transition-colors ${
                  candidates.isDidYouMean && idx === 0
                    ? 'border-[#0476af] bg-[#0476af] text-white hover:bg-[#03608f]'
                    : 'border-sky-200 bg-white text-[#0f131a] hover:border-[#0476af] hover:bg-[#0476af] hover:text-white'
                }`}
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{c.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* =====================================================================
          ERROR STATE
         ===================================================================== */}
      {!loading && errorMsg && (
        <div className="flex flex-col items-start justify-between gap-4 rounded-[24px] border border-red-200 bg-red-50/70 p-6 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
            <p className="text-sm font-semibold text-red-900">{errorMsg}</p>
          </div>
          <button
            type="button"
            onClick={() => runPlan(fromSlug || fromInput, toSlug || toInput, womenOnly, sort)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('retry')}</span>
          </button>
        </div>
      )}

      {/* =====================================================================
          ACTIVE JOURNEY RESULTS (Shown only when 0 options / empty fallback)
         ===================================================================== */}
      {!loading && data && !showSplitResults && unifiedOptions.length === 0 && (
        <div className="space-y-8">
          {/* Auto-corrected spelling banner when user typed a 1-2 letter typo */}
          {(data.autoCorrected?.from || data.autoCorrected?.to) && (
            <div
              role="status"
              className="flex flex-wrap items-center gap-2 rounded-2xl border border-sky-200/80 bg-sky-50/70 px-4 py-3 text-sm text-[#0f131a]"
            >
              <span className="font-semibold text-[#5a6272]">{t('autoCorrectedNotice')}</span>
              {data.autoCorrected.from && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-0.5 text-xs font-bold text-[#0476af] ring-1 ring-sky-200">
                  <span className="line-through opacity-60">{data.autoCorrected.from.original}</span>
                  <span>→</span>
                  <span>{data.autoCorrected.from.corrected}</span>
                </span>
              )}
              {data.autoCorrected.to && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-0.5 text-xs font-bold text-[#0476af] ring-1 ring-sky-200">
                  <span className="line-through opacity-60">{data.autoCorrected.to.original}</span>
                  <span>→</span>
                  <span>{data.autoCorrected.to.corrected}</span>
                </span>
              )}
            </div>
          )}

          {/* Active Trip Summary Banner with One-Tap Reverse Trip */}
          <div
            className="flex flex-col justify-between gap-4 rounded-[24px] border border-[#e0e5eb] bg-[#f8fafc] px-5 py-4 sm:flex-row sm:items-center sm:px-6 lg:bg-white lg:py-4 lg:shadow-xs"
            style={{
              backgroundImage:
                'radial-gradient(360px 140px at 0% 50%, rgba(4, 118, 175, 0.06), transparent 72%)'
            }}
          >
            <div className="space-y-1 lg:space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-base font-bold text-[#0f131a] sm:text-lg lg:text-xl">
                <span className="hidden h-2.5 w-2.5 rounded-full bg-[#0476af] ring-4 ring-sky-100 lg:inline-block" aria-hidden="true" />
                <span>{data.from.name}</span>
                <ArrowRight
                  className="h-4 w-4 text-[#0476af] rtl:rotate-180"
                  aria-hidden="true"
                />
                <span>{data.to.name}</span>
              </div>
              <div
                aria-live="polite"
                className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#5a6272] sm:text-sm"
              >
                <span className="lg:hidden">
                  {t('directCount', { count: data.count })}
                  {data.journeys && data.journeys.length > 0
                    ? ` · ${t('journeysCount', { count: data.journeys.length })}`
                    : ''}
                </span>
                <span className="hidden rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-[#5a6272] lg:inline-flex">
                  {t('directCount', { count: data.count })}
                </span>
                {data.journeys && data.journeys.length > 0 && (
                  <span className="hidden items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-[#0476af] ring-1 ring-sky-100 lg:inline-flex">
                    <GitBranch className="h-3 w-3" aria-hidden="true" />
                    <span>{t('journeysCount', { count: data.journeys.length })}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {data.results.length === 0 && data.journeys && data.journeys.length > 0 && (
                <>
                  <Link
                    href="/routes"
                    className="hidden min-h-[40px] items-center gap-1.5 rounded-full border border-[#e0e5eb] bg-white px-4 py-2 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af]/50 hover:text-[#0476af] lg:inline-flex"
                  >
                    <span>{t('browseRoutes')}</span>
                    <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/areas"
                    className="hidden min-h-[40px] items-center rounded-full border border-[#e0e5eb] bg-white px-4 py-2 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af]/50 hover:text-[#0476af] lg:inline-flex"
                  >
                    <span>{t('browseAreas')}</span>
                  </Link>
                </>
              )}

              <button
                type="button"
                onClick={handleSwap}
                className="inline-flex min-h-[40px] w-fit items-center gap-2 rounded-full border border-[#e0e5eb] bg-white px-4 py-2 text-xs font-semibold text-[#0f131a] shadow-2xs transition-all hover:border-[#0476af]/50 hover:bg-sky-50 hover:text-[#0476af]"
              >
                <ArrowLeftRight className="h-3.5 w-3.5 text-[#0476af]" aria-hidden="true" />
                <span>{t('reverseTrip')}</span>
              </button>
            </div>
          </div>

          {/* Direct Results or Empty State */}
          {data.results.length === 0 ? (
            <div
              className={`rounded-[24px] border border-[#e0e5eb] bg-white p-6 sm:p-8 space-y-5 ${
                data.journeys && data.journeys.length > 0 && (!data.suggestions || data.suggestions.length === 0)
                  ? 'lg:hidden'
                  : data.journeys && data.journeys.length > 0
                    ? 'lg:space-y-3 lg:py-4 lg:px-6 lg:bg-[#f8fafc]/70'
                    : ''
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-[#0476af]">
                  <Compass className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#0f131a] sm:text-base">
                    {data.reason === 'no_connection_found' &&
                    (!data.journeys || data.journeys.length === 0)
                      ? t('noConnectionFound')
                      : t('noDirectTitle')}
                  </p>
                </div>
              </div>

              {data.suggestions && data.suggestions.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#5a6272]">
                    {t('suggestionsTitle')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {data.suggestions.map((s) => (
                      <Link
                        key={s._id}
                        href={`/plan?from=${encodeURIComponent(s.slug)}`}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-3.5 py-1.5 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af] hover:text-[#0476af]"
                      >
                        <MapPin className="h-3.5 w-3.5 text-[#0476af]" aria-hidden="true" />
                        <span>{s.name}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <div
                className={`flex flex-wrap gap-2.5 pt-1 ${
                  data.journeys && data.journeys.length > 0 ? 'lg:hidden' : ''
                }`}
              >
                <Link
                  href="/routes"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#0476af] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#03608f] sm:text-sm"
                >
                  <span>{t('browseRoutes')}</span>
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                </Link>
                <Link
                  href="/areas"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-[#e0e5eb] bg-white px-5 py-2 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af]/50 hover:text-[#0476af] sm:text-sm"
                >
                  <span>{t('browseAreas')}</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {data.results.map((entry, idx) => renderResultCard(entry, idx, data, false))}
            </div>
          )}

          {/* Via Related Stops */}
          {data.viaRelatedStops && data.viaRelatedStops.length > 0 && (
            <section className="space-y-4 border-t border-[#e0e5eb] pt-6">
              <h2 className="font-heading text-lg font-bold text-[#0f131a] sm:text-xl">
                {t('viaRelatedTitle')}
              </h2>
              <div className="grid gap-5 md:grid-cols-2">
                {data.viaRelatedStops.map((entry, idx) =>
                  renderResultCard(entry, idx, data, true)
                )}
              </div>
            </section>
          )}

          {/* Multi-Bus Transfer Journeys */}
          {data.journeys && data.journeys.length > 0 && (
            <section className="space-y-4 border-t border-[#e0e5eb] pt-6 lg:border-t-0 lg:pt-2">
              <div className="flex flex-col gap-1 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-center gap-3">
                  <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#0476af] ring-1 ring-sky-100 lg:inline-flex">
                    <GitBranch className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="space-y-0.5">
                    <h2 className="font-heading text-lg font-bold text-[#0f131a] sm:text-xl">
                      {data.results.length === 0 ? t('journeysTitle') : t('journeysAltTitle')}
                    </h2>
                    <p aria-live="polite" className="text-sm text-[#5a6272] lg:hidden">
                      {t('journeysCount', { count: data.journeys.length })}
                    </p>
                  </div>
                </div>
                <span className="hidden rounded-full border border-[#e0e5eb] bg-white px-3.5 py-1 text-xs font-semibold text-[#5a6272] lg:inline-flex">
                  {t('journeysCount', { count: data.journeys.length })}
                </span>
              </div>
              <div className="space-y-5">
                {data.journeys.map((journey, idx) => renderJourneyCard(journey, idx, data))}
              </div>
            </section>
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
}
