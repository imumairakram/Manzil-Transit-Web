'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AlertCircle, ArrowRight, MapPin, RotateCcw } from 'lucide-react';
import {
  attachCooperativeGestures,
  type MapGestureHintKind
} from '@/lib/leafletCooperativeGestures';
import type { SlicedRouteMapData } from '@/lib/routeMapSlice';
import 'leaflet/dist/leaflet.css';

interface RouteDetailMapProps {
  data: SlicedRouteMapData;
  categoryLabel: string;
  stopsLabel: string;
}

export function RouteDetailMap({
  data,
  categoryLabel,
  stopsLabel
}: RouteDetailMapProps) {
  const t = useTranslations('routes');
  const tGestures = useTranslations('mapGestures');
  const locale = useLocale();
  const isUrdu = locale === 'ur';

  const [gestureHint, setGestureHint] = useState<MapGestureHintKind>(null);
  const wheelHintText =
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)
      ? tGestures('wheelHintMac')
      : tGestures('wheelHint');

  const mapElRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<import('leaflet').Map | null>(null);
  const boundsRef = useRef<import('leaflet').LatLngBounds | null>(null);

  useEffect(() => {
    let cancelled = false;
    let detachGestures: (() => void) | null = null;
    const container = mapElRef.current;
    if (!container || data.path.length < 2) return;

    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !mapElRef.current) return;

      const boundPts: [number, number][] = [
        ...data.path,
        ...data.stops.map((s) => s.coord),
        ...(data.unverifiedLinks || []).flatMap((l) => [l.from, l.to])
      ];
      const bounds = L.latLngBounds(boundPts);
      boundsRef.current = bounds;

      const map = L.map(mapElRef.current, {
        center: bounds.getCenter(),
        zoom: 13,
        minZoom: 10,
        maxZoom: 18,
        zoomControl: true,
        scrollWheelZoom: false,
        touchZoom: true
      });

      detachGestures = attachCooperativeGestures(map, mapElRef.current, setGestureHint);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: 'Routes: Think Transportation &middot; &copy; OpenStreetMap',
        maxZoom: 18
      }).addTo(map);

      const isDashedUnverified = Boolean(data.unverifiedPath);

      // Subtle white halo beneath the route line for sharp map contrast
      L.polyline(data.path, {
        color: '#ffffff',
        weight: isDashedUnverified ? 8 : 9,
        opacity: isDashedUnverified ? 0.85 : 0.9,
        dashArray: isDashedUnverified ? '10, 8' : undefined,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(map);

      // Route line: dashed when path failed reliability checks, solid when verified
      const routePolyline = L.polyline(data.path, {
        color: data.routeColor,
        weight: isDashedUnverified ? 4.5 : 5.5,
        opacity: isDashedUnverified ? 0.88 : 0.96,
        dashArray: isDashedUnverified ? '10, 8' : undefined,
        lineCap: 'round',
        lineJoin: 'round'
      });
      if (isDashedUnverified) {
        routePolyline.bindTooltip(t('routeMapUnverifiedPathTooltip'), { sticky: true });
      }
      routePolyline.addTo(map);

      // Dashed connectors when road path does not reach a trusted boarding/alighting pin
      for (const link of data.unverifiedLinks || []) {
        const pts: [number, number][] = [link.from, link.to];
        L.polyline(pts, {
          color: '#ffffff',
          weight: 7,
          opacity: 0.85,
          dashArray: '8, 8',
          lineCap: 'round'
        }).addTo(map);
        L.polyline(pts, {
          color: data.routeColor,
          weight: 3.5,
          opacity: 0.85,
          dashArray: '8, 8',
          lineCap: 'round'
        })
          .bindTooltip(t('routeMapUnverifiedPathBadge'), { sticky: true })
          .addTo(map);
      }

      // Render intermediate stop dots first, then Start & End pins on top
      const approxTag = t('routeMapApproximateStop');
      const unverifiedTag = t('routeMapUnverifiedPathBadge');
      for (const stop of data.stops) {
        if (stop.kind !== 'intermediate') continue;
        const baseLabel = isUrdu && stop.nameUr ? stop.nameUr : stop.name;
        const isApproxOrUnv = Boolean(stop.approximate || stop.unverified);
        const label = stop.approximate
          ? `${baseLabel} (${approxTag})`
          : stop.unverified
            ? `${baseLabel} (${unverifiedTag})`
            : baseLabel;
        const dot = L.circleMarker(stop.coord, {
          radius: 4.5,
          color: isApproxOrUnv ? '#64748b' : data.routeColor,
          weight: 2,
          dashArray: isApproxOrUnv ? '2, 2' : undefined,
          fillColor: '#ffffff',
          fillOpacity: 1
        });
        dot.bindTooltip(label, { direction: 'top', offset: [0, -6] });
        dot.addTo(map);
      }

      const makePinTooltip = (prefix: string, label: string, approximate?: boolean) => {
        const el = document.createElement('div');
        el.style.fontWeight = '700';
        el.style.fontSize = '12px';
        el.textContent = approximate
          ? `${prefix}: ${label} (${approxTag})`
          : `${prefix}: ${label}`;
        return el;
      };

      const startStop = data.stops.find((s) => s.kind === 'start');
      if (startStop) {
        const label = isUrdu && startStop.nameUr ? startStop.nameUr : startStop.name;
        const startPin = L.circleMarker(startStop.coord, {
          radius: 8,
          color: '#ffffff',
          weight: 3,
          fillColor: '#16a34a',
          fillOpacity: 1
        });
        startPin.bindTooltip(makePinTooltip(t('routeMapStart'), label, startStop.approximate), {
          direction: 'top',
          offset: [0, -8]
        });
        startPin.addTo(map);
      }

      const endStop = data.stops.find((s) => s.kind === 'end');
      if (endStop) {
        const label = isUrdu && endStop.nameUr ? endStop.nameUr : endStop.name;
        const endPin = L.circleMarker(endStop.coord, {
          radius: 8,
          color: '#ffffff',
          weight: 3,
          fillColor: data.routeColor,
          fillOpacity: 1
        });
        endPin.bindTooltip(makePinTooltip(t('routeMapEnd'), label, endStop.approximate), {
          direction: 'top',
          offset: [0, -8]
        });
        endPin.addTo(map);
      }

      map.fitBounds(bounds, { padding: [46, 46], maxZoom: 14 });
      mapInstanceRef.current = map;
    })();

    return () => {
      cancelled = true;
      detachGestures?.();
      detachGestures = null;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        boundsRef.current = null;
      }
    };
  }, [data, isUrdu, t]);

  function handleRecenter() {
    if (mapInstanceRef.current && boundsRef.current) {
      mapInstanceRef.current.fitBounds(boundsRef.current, {
        padding: [46, 46],
        maxZoom: 14,
        animate: true
      });
    }
  }

  return (
    <section className="card-clean space-y-4 p-4 sm:space-y-5 sm:p-8">
      {/* Header Row */}
      <div className="flex flex-col gap-3 border-b border-[#e0e5eb] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="font-mono-eyebrow text-[#0476af]">{categoryLabel}</p>
          <h2 className="font-heading text-xl font-bold text-[#0f131a] sm:text-2xl">
            {t('routeMapTitle')}
          </h2>
          <p className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#5a6272] sm:text-sm">
            <span className="font-semibold text-[#0f131a]">{data.startName}</span>
            <ArrowRight
              className="h-3.5 w-3.5 shrink-0 text-[#0476af] rtl:rotate-180"
              aria-hidden="true"
            />
            <span className="font-semibold text-[#0f131a]">{data.endName}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data.unverifiedPath && (
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t('routeMapUnverifiedPathBadge')}</span>
            </span>
          )}
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-3.5 py-1 text-xs font-semibold text-[#5a6272]">
            <MapPin className="h-3.5 w-3.5 text-[#0476af]" aria-hidden="true" />
            <span>{stopsLabel}</span>
          </span>
        </div>
      </div>

      {/* Isolated Interactive Map Container (stays below floating Header/Drawer) */}
      <div className="karachi-map-container relative isolate z-0 overflow-hidden rounded-[18px] border border-[#e0e5eb] bg-[#f8fafc] sm:rounded-[22px]">
        <div
          ref={mapElRef}
          className="h-[320px] w-full sm:h-[420px] lg:h-[460px]"
          style={{ zIndex: 1 }}
        />

        <button
          type="button"
          onClick={handleRecenter}
          className="absolute end-3 top-3 z-[400] inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full bg-[#0476af] px-3 py-1.5 text-xs font-semibold text-white shadow-lg shadow-[#0476af]/30 transition-all hover:bg-[#03608f] sm:end-4 sm:top-4 sm:px-4 sm:py-2 sm:text-sm"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t('routeMapRecenter')}</span>
        </button>

        {/* Cooperative gesture hint overlay (two-finger touch / Ctrl+scroll or pinch) */}
        <div
          aria-live="polite"
          className={`pointer-events-none absolute inset-0 z-[450] flex items-center justify-center bg-slate-950/35 px-6 text-center transition-opacity duration-200 ${
            gestureHint ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <span className="rounded-full bg-slate-950/80 px-4 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-xs sm:text-sm">
            {gestureHint === 'touch'
              ? tGestures('touchHint')
              : gestureHint === 'wheel'
                ? wheelHintText
                : ''}
          </span>
        </div>
      </div>

      {/* Compact Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5a6272]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#0f131a]">
            <span
              className="h-3 w-3 rounded-full border-2 border-white bg-emerald-600 shadow-xs ring-1 ring-emerald-200"
              aria-hidden="true"
            />
            <span>
              {t('routeMapStart')}: {data.startName}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[#0f131a]">
            <span
              className="h-3 w-3 rounded-full border-2 border-white shadow-xs ring-1 ring-slate-200"
              style={{ backgroundColor: data.routeColor }}
              aria-hidden="true"
            />
            <span>
              {t('routeMapEnd')}: {data.endName}
            </span>
          </span>
        </div>

        {data.unverifiedBoundaryStops && data.unverifiedBoundaryStops.length > 0 ? (
          <p className="text-[11px] font-medium text-amber-800">
            {t('routeMapUnverifiedBoundaryNote', {
              stops: data.unverifiedBoundaryStops.join(', ')
            })}
          </p>
        ) : data.unverifiedPath ? (
          <p className="text-[11px] font-medium text-amber-800">
            {t('routeMapUnverifiedPathNote')}
          </p>
        ) : (data.hasEstimatedEndpoint || data.stops.some((s) => s.approximate)) ? (
          <p className="text-[11px] text-[#5a6272]">{t('routeMapEstimatedNote')}</p>
        ) : null}
      </div>
    </section>
  );
}
