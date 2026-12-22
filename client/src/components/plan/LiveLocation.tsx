'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocale, useTranslations } from 'next-intl';
import {
  AlertTriangle,
  ArrowRight,
  Crosshair,
  Loader2,
  MapPin,
  Navigation,
  ShieldCheck,
  Square,
  X
} from 'lucide-react';
import { Link } from '@/i18n/routing';
import nearestStopsDataset from '@/data/nearest-stops.json';
import {
  extractUniqueStops,
  findNearestStops,
  formatDistanceValue,
  type ExtraStopInput,
  type MapRouteInput
} from '@/utils/nearestStops';

const VERIFIED_LOCAL_STOPS = (nearestStopsDataset.stops || []) as unknown as ExtraStopInput[];
const MAX_VISIBLE_ROUTE_BADGES = 6;
const MAX_VISIBLE_ROUTE_BADGES_MOBILE = 3;

function getRouteBadgeClasses(code: string): string {
  const upper = code.trim().toUpperCase();
  if (upper.startsWith('PINK ')) {
    return 'border-pink-200 bg-pink-50 text-pink-700';
  }
  if (upper.startsWith('EV-')) {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  }
  if (upper.startsWith('DD')) {
    return 'border-violet-200 bg-violet-50 text-violet-700';
  }
  if (upper.includes('GREEN LINE')) {
    return 'border-green-200 bg-green-50 text-green-700';
  }
  if (upper.includes('ORANGE LINE')) {
    return 'border-orange-200 bg-orange-50 text-orange-700';
  }
  if (/^R-\d+/.test(upper)) {
    return 'border-red-200 bg-red-50 text-red-700';
  }
  return 'border-[#e0e5eb] bg-[#f8fafc] text-[#334155]';
}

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
  variant?: 'inline' | 'modal';
  onClose?: () => void;
}

const GEOLOCATION_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 10_000,
  timeout: 15_000
};

export function LiveLocation({
  routes,
  onLocationChange,
  onSelectStop,
  variant = 'inline',
  onClose
}: LiveLocationProps) {
  const t = useTranslations('liveLocation');
  const locale = useLocale();
  const isUrdu = locale === 'ur';
  const isModal = variant === 'modal';

  const [status, setStatus] = useState<TrackingStatus>(isModal ? 'locating' : 'idle');
  const [fix, setFix] = useState<UserLocationFix | null>(null);
  const [tempWarning, setTempWarning] = useState(false);

  const watchIdRef = useRef<number | null>(null);
  const hasFixRef = useRef(false);
  const onLocationChangeRef = useRef(onLocationChange);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onLocationChangeRef.current = onLocationChange;
  }, [onLocationChange]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const uniqueStops = useMemo(
    () => extractUniqueStops(routes, VERIFIED_LOCAL_STOPS),
    [routes]
  );

  const nearestResult = useMemo(() => {
    if (!fix) return null;
    return findNearestStops([fix.lat, fix.lng], uniqueStops, { limit: 3 });
  }, [fix, uniqueStops]);

  const clearWatch = useCallback(() => {
    if (
      watchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const startWatch = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      queueMicrotask(() => setStatus('unsupported'));
      return;
    }

    clearWatch();
    hasFixRef.current = false;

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
  }, [clearWatch]);

  const handleStop = useCallback(() => {
    clearWatch();
    hasFixRef.current = false;
    setFix(null);
    setTempWarning(false);
    setStatus('idle');
    onLocationChangeRef.current?.(null);
  }, [clearWatch]);

  const handleStart = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('unsupported');
      return;
    }
    setTempWarning(false);
    setStatus('locating');
    startWatch();
  }, [startWatch]);

  const handleCloseModal = useCallback(() => {
    handleStop();
    onCloseRef.current?.();
  }, [handleStop]);

  // In modal mode, the user already tapped "Show my location" to open this dialog,
  // so begin watching immediately and lock background scroll while open.
  useEffect(() => {
    if (!isModal) return;

    startWatch();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        clearWatch();
        hasFixRef.current = false;
        onLocationChangeRef.current?.(null);
        onCloseRef.current?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      clearWatch();
    };
  }, [isModal, startWatch, clearWatch]);

  // Always clear any active geolocation watch on unmount
  useEffect(() => {
    return () => {
      clearWatch();
    };
  }, [clearWatch]);

  const isWatching =
    status === 'locating' || status === 'active' || status === 'unavailable';

  const triggerSelectStop = (stop: { slug: string; name: string }) => {
    clearWatch();
    hasFixRef.current = false;
    onLocationChangeRef.current?.(null);
    onSelectStop?.(stop);
  };

  const panel = (
    <div
      className={
        isModal
          ? 'relative w-full max-w-3xl max-h-[90dvh] overflow-y-auto rounded-[22px] border border-[#e0e5eb] bg-white p-4 shadow-2xl sm:rounded-[28px] sm:p-7'
          : 'card-clean p-4 sm:p-6'
      }
    >
      <div className="space-y-3 sm:space-y-4">
        {/* Header + Toggle Button (plus Close X in modal mode) */}
        <div
          className={
            isModal
              ? 'flex items-center justify-between gap-3 sm:items-start'
              : 'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'
          }
        >
          <div className="min-w-0 space-y-1">
            {/* Eyebrow & Privacy badge hidden on compact mobile modal to eliminate scroll */}
            <div
              className={`${isModal ? 'hidden sm:flex' : 'flex'} flex-wrap items-center gap-2`}
            >
              <p className="font-mono-eyebrow text-[#0476af]">{t('eyebrow')}</p>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                <span>{t('privacyInline')}</span>
              </span>
            </div>
            <h2
              id={isModal ? 'live-location-dialog-title' : undefined}
              className="font-heading text-base font-bold text-[#0f131a] sm:text-xl"
            >
              {t('title')}
            </h2>
          </div>

          <div className="flex items-center gap-2.5 sm:shrink-0">
            {/* On mobile modal, hide the duplicate tall Stop bar when active/locating (compact Stop pill sits in status row & X closes) */}
            <button
              type="button"
              onClick={isWatching ? handleStop : handleStart}
              className={`${
                isModal && isWatching ? 'hidden sm:inline-flex' : isModal ? 'hidden sm:inline-flex' : 'inline-flex'
              } min-h-[44px] w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-all sm:w-auto ${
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

            {isModal && (
              <button
                type="button"
                onClick={handleCloseModal}
                aria-label="Close"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#e0e5eb] bg-[#f8fafc] text-[#5a6272] transition-colors hover:border-[#0476af]/40 hover:text-[#0f131a] sm:h-11 sm:w-11"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Live Status & Error Notices */}
        <div aria-live="polite" className="space-y-2">
          {status === 'locating' && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-medium text-[#0476af] sm:px-4 sm:py-3 sm:text-sm">
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                <span>{t('locating')}</span>
              </span>
              {isModal && (
                <button
                  type="button"
                  onClick={handleStop}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-700 sm:hidden"
                >
                  <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                  <span>{t('stopShort')}</span>
                </button>
              )}
            </div>
          )}

          {status === 'active' && fix && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-sky-100 bg-[#f8fafc] px-3 py-2 text-xs text-[#5a6272] sm:px-4 sm:py-2.5">
              <span className="inline-flex items-center gap-2 font-semibold text-[#0476af]">
                <span
                  className="h-2 w-2 shrink-0 rounded-full bg-blue-600 ring-4 ring-blue-100"
                  aria-hidden="true"
                />
                <span className={isModal ? 'hidden sm:inline' : ''}>
                  {t('trackingActive')}
                </span>
                <span className="font-medium text-[#5a6272] sm:hidden">
                  {t.rich('accuracyMeters', {
                    meters: () => <bdi dir="ltr">±{Math.round(fix.accuracy)}</bdi>
                  })}
                </span>
              </span>

              <span className="hidden font-medium text-[#5a6272] sm:inline">
                {t.rich('accuracyMeters', {
                  meters: () => <bdi dir="ltr">±{Math.round(fix.accuracy)}</bdi>
                })}
              </span>

              {isModal && (
                <button
                  type="button"
                  onClick={handleStop}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 transition-colors hover:bg-red-100 sm:hidden"
                >
                  <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                  <span>{t('stopShort')}</span>
                </button>
              )}
            </div>
          )}

          {/* Mobile modal retry button when stopped/denied/idle */}
          {isModal && !isWatching && (
            <button
              type="button"
              onClick={handleStart}
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#0476af] px-5 py-2 text-sm font-semibold text-white shadow-sm shadow-[#0476af]/25 transition-all hover:bg-[#03608f] sm:hidden"
            >
              <Crosshair className="h-4 w-4" aria-hidden="true" />
              <span>{t('showLocation')}</span>
            </button>
          )}

          {status === 'permission_denied' && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-red-800 sm:px-4 sm:py-3 sm:text-sm"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <span>{t('permissionDenied')}</span>
            </div>
          )}

          {status === 'unavailable' && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-amber-900 sm:px-4 sm:py-3 sm:text-sm"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <span>{t('locationUnavailable')}</span>
            </div>
          )}

          {status === 'unsupported' && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-amber-900 sm:px-4 sm:py-3 sm:text-sm"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <span>{t('unsupported')}</span>
            </div>
          )}

          {tempWarning && fix && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-[11px] font-medium leading-snug text-amber-900 sm:gap-3 sm:px-3.5 sm:py-2.5 sm:text-xs">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 sm:h-7 sm:w-7 sm:rounded-xl">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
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
          <ol className="grid gap-2.5 sm:grid-cols-3 sm:gap-3.5">
            {nearestResult.stops.map((stop, idx) => {
              const isClosest = idx === 0;
              const displayName = isUrdu && stop.nameUr ? stop.nameUr : stop.name;
              const dist = formatDistanceValue(stop.distanceMeters);
              const distLabel =
                dist.unit === 'm'
                  ? t('distanceMeters', { value: dist.value })
                  : t('distanceKm', { value: dist.value });

              const ctaClasses = isClosest
                ? 'group inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#0476af] px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-[#0476af]/25 transition-all hover:bg-[#03608f] sm:text-sm'
                : 'group inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#0476af]/25 bg-sky-50/60 px-4 py-2 text-xs font-semibold text-[#0476af] transition-all hover:border-[#0476af] hover:bg-[#0476af] hover:text-white sm:text-sm';

              const mobileRowContent = (
                <>
                  <span
                    className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] font-bold ${
                      isClosest
                        ? 'bg-[#0476af] text-white'
                        : 'bg-[#f1f5f9] text-[#475569] ring-1 ring-[#e2e8f0]'
                    }`}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>

                  <div className="min-w-0 flex-1 space-y-1 text-start">
                    <p className="font-heading truncate text-sm font-bold leading-tight text-[#0f131a]">
                      {displayName}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${
                          isClosest
                            ? 'bg-sky-50 text-[#0476af] ring-sky-200/80'
                            : 'bg-[#f8fafc] text-[#334155] ring-[#e0e5eb]'
                        }`}
                      >
                        <Navigation className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                        <bdi dir="ltr">{distLabel}</bdi>
                      </span>
                      {stop.routeCodes.slice(0, MAX_VISIBLE_ROUTE_BADGES_MOBILE).map((code) => (
                        <span
                          key={code}
                          className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-bold leading-none ${getRouteBadgeClasses(code)}`}
                        >
                          <bdi dir="ltr">{code}</bdi>
                        </span>
                      ))}
                      {stop.routeCodes.length > MAX_VISIBLE_ROUTE_BADGES_MOBILE && (
                        <span className="text-[10px] font-semibold text-[#5a6272]">
                          +{stop.routeCodes.length - MAX_VISIBLE_ROUTE_BADGES_MOBILE}
                        </span>
                      )}
                    </div>
                  </div>

                  <span
                    className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
                      isClosest
                        ? 'bg-[#0476af] text-white'
                        : 'border border-[#0476af]/25 bg-sky-50/70 text-[#0476af]'
                    }`}
                  >
                    <ArrowRight
                      className="h-4 w-4 rtl:rotate-180"
                      aria-hidden="true"
                    />
                  </span>
                </>
              );

              return (
                <li key={stop.slug} className="min-w-0">
                  {/* MOBILE COMPACT ROW (Zero scroll, entire card tappable) */}
                  {onSelectStop ? (
                    <button
                      type="button"
                      onClick={() => triggerSelectStop({ slug: stop.slug, name: stop.name })}
                      style={
                        isClosest
                          ? {
                              backgroundImage:
                                'radial-gradient(180px 100px at 100% 0%, rgba(4, 118, 175, 0.1), transparent 72%)'
                            }
                          : undefined
                      }
                      className={`flex min-h-[68px] w-full cursor-pointer items-center gap-3 rounded-2xl border bg-white px-3.5 py-3 transition-colors sm:hidden ${
                        isClosest
                          ? 'border-[#0476af]/40 shadow-[0_8px_22px_-16px_rgba(4,118,175,0.45)] active:bg-sky-50/50'
                          : 'border-[#e0e5eb] active:bg-[#f8fafc]'
                      }`}
                    >
                      {mobileRowContent}
                    </button>
                  ) : (
                    <Link
                      href={`/plan?from=${encodeURIComponent(stop.slug)}`}
                      style={
                        isClosest
                          ? {
                              backgroundImage:
                                'radial-gradient(180px 100px at 100% 0%, rgba(4, 118, 175, 0.1), transparent 72%)'
                            }
                          : undefined
                      }
                      className={`flex min-h-[68px] w-full items-center gap-3 rounded-2xl border bg-white px-3.5 py-3 transition-colors sm:hidden ${
                        isClosest
                          ? 'border-[#0476af]/40 shadow-[0_8px_22px_-16px_rgba(4,118,175,0.45)] active:bg-sky-50/50'
                          : 'border-[#e0e5eb] active:bg-[#f8fafc]'
                      }`}
                    >
                      {mobileRowContent}
                    </Link>
                  )}

                  {/* TABLET & DESKTOP FULL 3-COLUMN CARD */}
                  <div
                    style={
                      isClosest
                        ? {
                            backgroundImage:
                              'radial-gradient(220px 140px at 100% 0%, rgba(4, 118, 175, 0.11), transparent 72%)'
                          }
                        : undefined
                    }
                    className={`hidden h-full min-w-0 flex-col justify-between gap-4 rounded-[20px] border bg-white p-4 transition-all duration-200 sm:flex ${
                      isClosest
                        ? 'border-[#0476af]/35 shadow-[0_12px_30px_-18px_rgba(4,118,175,0.42)] hover:border-[#0476af]/60'
                        : 'border-[#e0e5eb] shadow-[0_4px_16px_-12px_rgba(15,19,26,0.12)] hover:border-[#0476af]/40 hover:shadow-[0_12px_28px_-18px_rgba(15,19,26,0.2)]'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex h-7 min-w-[28px] shrink-0 items-center justify-center rounded-lg px-1.5 font-mono text-xs font-bold ${
                            isClosest
                              ? 'bg-[#0476af] text-white shadow-2xs'
                              : 'bg-[#f1f5f9] text-[#475569] ring-1 ring-[#e2e8f0]'
                          }`}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>

                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${
                            isClosest
                              ? 'bg-sky-50 text-[#0476af] ring-sky-200/80'
                              : 'bg-[#f8fafc] text-[#334155] ring-[#e0e5eb]'
                          }`}
                        >
                          <Navigation className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <bdi dir="ltr">{distLabel}</bdi>
                        </span>
                      </div>

                      <p className="font-heading flex items-start gap-2 text-base font-bold leading-snug text-[#0f131a]">
                        <MapPin
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            isClosest ? 'text-[#0476af]' : 'text-[#64748b]'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 break-words">{displayName}</span>
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="sr-only">{t('routesServing')}:</span>
                        {stop.routeCodes.slice(0, MAX_VISIBLE_ROUTE_BADGES).map((code) => (
                          <span
                            key={code}
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold tracking-tight ${getRouteBadgeClasses(code)}`}
                          >
                            <bdi dir="ltr">{code}</bdi>
                          </span>
                        ))}
                        {stop.routeCodes.length > MAX_VISIBLE_ROUTE_BADGES && (
                          <span className="inline-flex items-center rounded-md border border-[#e0e5eb] bg-[#f1f5f9] px-2 py-0.5 text-[11px] font-semibold text-[#5a6272]">
                            {t('moreRoutes', {
                              count: stop.routeCodes.length - MAX_VISIBLE_ROUTE_BADGES
                            })}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="border-t border-[#eef2f6] pt-3">
                      {onSelectStop ? (
                        <button
                          type="button"
                          onClick={() => triggerSelectStop({ slug: stop.slug, name: stop.name })}
                          className={ctaClasses}
                        >
                          <span>{t('planFromHere')}</span>
                          <ArrowRight
                            className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
                            aria-hidden="true"
                          />
                        </button>
                      ) : (
                        <Link
                          href={`/plan?from=${encodeURIComponent(stop.slug)}`}
                          className={ctaClasses}
                        >
                          <span>{t('planFromHere')}</span>
                          <ArrowRight
                            className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
                            aria-hidden="true"
                          />
                        </Link>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {/* Compact 1-line disclosure on mobile, full text on sm+ */}
        <p className="border-t border-[#e0e5eb]/80 pt-2.5 text-[11px] leading-snug text-[#5a6272] sm:pt-3 sm:text-xs sm:leading-relaxed">
          <span className="sm:hidden">{t('disclaimerShort')}</span>
          <span className="hidden sm:inline">{t('disclaimerNote')}</span>
        </p>
      </div>
    </div>
  );

  if (!isModal) {
    return panel;
  }

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-location-dialog-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-xs sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleCloseModal();
        }
      }}
    >
      {panel}
    </div>,
    document.body
  );
}
