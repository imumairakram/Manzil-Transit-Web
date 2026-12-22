'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  AlertTriangle,
  ArrowRight,
  Crosshair,
  Loader2,
  MapPin,
  Navigation,
  ShieldCheck,
  Square
} from 'lucide-react';
import { Link } from '@/i18n/routing';
import nearestStopsDataset from '@/data/nearest-stops.json';
import {
  extractUniqueStops,
  findNearestStops,
  formatDistanceValue,
  POOR_ACCURACY_THRESHOLD_METERS,
  type ExtraStopInput,
  type MapRouteInput
} from '@/utils/nearestStops';

const VERIFIED_LOCAL_STOPS = (nearestStopsDataset.stops || []) as unknown as ExtraStopInput[];
const MAX_VISIBLE_ROUTE_BADGES = 6;

export interface UserLocationFix {
  lat: number;
  lng: number;
  accuracy: number;
}

type TrackingStatus =
  | 'idle'
  | 'locating'
  | 'active'
  | 'permission_denied'
  | 'unavailable'
  | 'unsupported';

interface LiveLocationProps {
  routes: MapRouteInput[];
  onLocationChange?: (fix: UserLocationFix | null) => void;
  onSelectStop?: (stop: { slug: string; name: string }) => void;
}

const GEOLOCATION_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 10_000,
  timeout: 15_000
};

export function LiveLocation({
  routes,
  onLocationChange,
  onSelectStop
}: LiveLocationProps) {
  const t = useTranslations('liveLocation');
  const locale = useLocale();
  const isUrdu = locale === 'ur';

  const [status, setStatus] = useState<TrackingStatus>('idle');
  const [fix, setFix] = useState<UserLocationFix | null>(null);
  const [tempWarning, setTempWarning] = useState(false);

  const watchIdRef = useRef<number | null>(null);
  const hasFixRef = useRef(false);
  const onLocationChangeRef = useRef(onLocationChange);

  useEffect(() => {
    onLocationChangeRef.current = onLocationChange;
  }, [onLocationChange]);

  const uniqueStops = useMemo(
    () => extractUniqueStops(routes, VERIFIED_LOCAL_STOPS),
    [routes]
  );

  const nearestResult = useMemo(() => {
    if (!fix) return null;
    return findNearestStops([fix.lat, fix.lng], uniqueStops, { limit: 3 });
  }, [fix, uniqueStops]);

  function clearWatch() {
    if (
      watchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }

  function handleStop() {
    clearWatch();
    hasFixRef.current = false;
    setFix(null);
    setTempWarning(false);
    setStatus('idle');
    onLocationChangeRef.current?.(null);
  }

  function handleStart() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('unsupported');
      return;
    }

    clearWatch();
    hasFixRef.current = false;
    setTempWarning(false);
    setStatus('locating');

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const nextFix: UserLocationFix = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy
        };
        hasFixRef.current = true;
        setFix(nextFix);
        setTempWarning(false);
        setStatus('active');
        onLocationChangeRef.current?.(nextFix);
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          clearWatch();
          hasFixRef.current = false;
          setFix(null);
          setTempWarning(false);
          setStatus('permission_denied');
          onLocationChangeRef.current?.(null);
          return;
        }

        // Temporary GPS error (unavailable / timeout) after a good fix must NOT stop tracking
        if (hasFixRef.current) {
          setTempWarning(true);
          return;
        }

        // Before first fix: stay subscribed so tracking recovers automatically once GPS locks
        setStatus('unavailable');
      },
      GEOLOCATION_OPTIONS
    );
  }

  useEffect(() => {
    return () => {
      if (
        watchIdRef.current !== null &&
        typeof navigator !== 'undefined' &&
        navigator.geolocation
      ) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  const isWatching =
    status === 'locating' || status === 'active' || status === 'unavailable';
  const hasPoorAccuracy =
    fix !== null && fix.accuracy > POOR_ACCURACY_THRESHOLD_METERS;

  return (
    <div className="card-clean space-y-4 p-4 sm:p-6">
      {/* Header + Opt-in Toggle Button */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-mono-eyebrow text-[#0476af]">{t('eyebrow')}</p>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              <span>{t('privacyInline')}</span>
            </span>
          </div>
          <h2 className="font-heading text-lg font-bold text-[#0f131a] sm:text-xl">
            {t('title')}
          </h2>
        </div>

        <button
          type="button"
          onClick={isWatching ? handleStop : handleStart}
          className={`inline-flex min-h-[44px] w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-all sm:w-auto ${
            isWatching
              ? 'border border-red-200 bg-red-50 text-red-700 hover:border-red-300 hover:bg-red-100'
              : 'bg-[#0476af] text-white shadow-sm shadow-[#0476af]/25 hover:bg-[#03608f]'
          }`}
        >
          {status === 'locating' ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : isWatching ? (
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          ) : (
            <Crosshair className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{isWatching ? t('stopSharing') : t('showLocation')}</span>
        </button>
      </div>

      {/* Live Status & Error Notices */}
      <div aria-live="polite" className="space-y-2.5">
        {status === 'locating' && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs font-medium text-[#0476af] sm:text-sm">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
            <span>{t('locating')}</span>
          </div>
        )}

        {status === 'active' && fix && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-100 bg-[#f8fafc] px-4 py-2.5 text-xs text-[#5a6272]">
            <span className="inline-flex items-center gap-2 font-semibold text-[#0476af]">
              <span
                className="h-2.5 w-2.5 rounded-full bg-blue-600 ring-4 ring-blue-100"
                aria-hidden="true"
              />
              <span>{t('trackingActive')}</span>
            </span>
            <span className="font-medium text-[#5a6272]">
              {t.rich('accuracyMeters', {
                meters: () => <bdi dir="ltr">±{Math.round(fix.accuracy)}</bdi>
              })}
            </span>
          </div>
        )}

        {status === 'permission_denied' && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium leading-relaxed text-red-800 sm:text-sm"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{t('permissionDenied')}</span>
          </div>
        )}

        {status === 'unavailable' && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium leading-relaxed text-amber-900 sm:text-sm"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span>{t('locationUnavailable')}</span>
          </div>
        )}

        {status === 'unsupported' && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium leading-relaxed text-amber-900 sm:text-sm"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span>{t('unsupported')}</span>
          </div>
        )}

        {hasPoorAccuracy && fix && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium leading-relaxed text-amber-900 sm:text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span>
              {t('poorAccuracyWarning', { meters: Math.round(fix.accuracy) })}
            </span>
          </div>
        )}

        {tempWarning && fix && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs font-medium leading-relaxed text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span>{t('temporaryErrorWarning')}</span>
          </div>
        )}
      </div>

      {/* Nearest 3 Unique Stops OR Too-Far (> 10 km) Notice */}
      {fix && nearestResult?.isTooFar && (
        <div className="rounded-2xl border border-[#e0e5eb] bg-[#f8fafc] p-4 text-center sm:p-5">
          <p className="font-heading text-sm font-bold text-[#0f131a] sm:text-base">
            {t('tooFarTitle')}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#5a6272] sm:text-sm">
            {t('tooFarDesc')}
          </p>
        </div>
      )}

      {fix && nearestResult && nearestResult.stops.length > 0 && (
        <ol className="grid gap-3 sm:grid-cols-3">
          {nearestResult.stops.map((stop, idx) => {
            const displayName = isUrdu && stop.nameUr ? stop.nameUr : stop.name;
            const dist = formatDistanceValue(stop.distanceMeters);
            const distLabel =
              dist.unit === 'm'
                ? t('distanceMeters', { value: dist.value })
                : t('distanceKm', { value: dist.value });

            return (
              <li
                key={stop.slug}
                className="flex min-w-0 flex-col justify-between gap-3 rounded-2xl border border-[#e0e5eb] bg-[#f8fafc] p-4 transition-colors hover:border-[#0476af]/40 hover:bg-white"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0476af] text-xs font-bold text-white">
                      {idx + 1}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-bold text-[#0476af]">
                      <Navigation className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <bdi dir="ltr">{distLabel}</bdi>
                    </span>
                  </div>

                  <p className="font-heading flex items-start gap-1.5 text-sm font-bold leading-snug text-[#0f131a] sm:text-base">
                    <MapPin
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#0476af]"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 break-words">{displayName}</span>
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="sr-only">{t('routesServing')}:</span>
                    {stop.routeCodes.slice(0, MAX_VISIBLE_ROUTE_BADGES).map((code) => (
                      <span
                        key={code}
                        className="inline-flex items-center rounded-full border border-[#e0e5eb] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#0f131a]"
                      >
                        <bdi dir="ltr">{code}</bdi>
                      </span>
                    ))}
                    {stop.routeCodes.length > MAX_VISIBLE_ROUTE_BADGES && (
                      <span className="inline-flex items-center rounded-full border border-[#e0e5eb] bg-[#eef2f6] px-2.5 py-0.5 text-[11px] font-semibold text-[#5a6272]">
                        {t('moreRoutes', {
                          count: stop.routeCodes.length - MAX_VISIBLE_ROUTE_BADGES
                        })}
                      </span>
                    )}
                  </div>
                </div>

                {onSelectStop ? (
                  <button
                    type="button"
                    onClick={() => onSelectStop({ slug: stop.slug, name: stop.name })}
                    className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#0476af] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#03608f] sm:text-sm"
                  >
                    <span>{t('planFromHere')}</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 rtl:rotate-180"
                      aria-hidden="true"
                    />
                  </button>
                ) : (
                  <Link
                    href={`/plan?from=${encodeURIComponent(stop.slug)}`}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-[#0476af] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#03608f] sm:text-sm"
                  >
                    <span>{t('planFromHere')}</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 rtl:rotate-180"
                      aria-hidden="true"
                    />
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {/* Straight-line & Mapped-Routes-Only Disclosure */}
      <p className="border-t border-[#e0e5eb]/80 pt-3 text-xs leading-relaxed text-[#5a6272]">
        {t('disclaimerNote')}
      </p>
    </div>
  );
}
