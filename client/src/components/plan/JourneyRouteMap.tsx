'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AlertCircle, RotateCcw } from 'lucide-react';
import {
  attachCooperativeGestures,
  type MapGestureHintKind
} from '@/lib/leafletCooperativeGestures';
import type { JourneyMapData } from '@/lib/journeyMapData';
import 'leaflet/dist/leaflet.css';

interface JourneyRouteMapProps {
  data: JourneyMapData;
  routeCountLabel: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function JourneyRouteMap({ data, routeCountLabel }: JourneyRouteMapProps) {
  const t = useTranslations('planner');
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
    if (!container) return;

    const allPoints = data.segments.flatMap((s) => s.path);

    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !mapElRef.current) return;

      const defaultCenter: [number, number] = [24.8607, 67.0011];
      const map = L.map(mapElRef.current, {
        center: defaultCenter,
        zoom: 12,
        minZoom: 10,
        maxZoom: 18,
        zoomControl: false,
        scrollWheelZoom: false,
        touchZoom: true
      });

      L.control.zoom({ position: isUrdu ? 'topleft' : 'topright' }).addTo(map);
      detachGestures = attachCooperativeGestures(map, mapElRef.current, setGestureHint);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 18
      }).addTo(map);

      if (allPoints.length >= 2) {
        const bounds = L.latLngBounds(allPoints);
        boundsRef.current = bounds;

        for (const seg of data.segments) {
          // Crisp white halo under each line
          L.polyline(seg.path, {
            color: '#ffffff',
            weight: 9,
            opacity: 0.92,
            lineCap: 'round',
            lineJoin: 'round',
            dashArray: seg.isApproximate ? '8 8' : undefined
          }).addTo(map);

          // Primary colored route polyline (dashed only when approximate)
          L.polyline(seg.path, {
            color: seg.color,
            weight: 5,
            opacity: 0.96,
            lineCap: 'round',
            lineJoin: 'round',
            dashArray: seg.isApproximate ? '8 8' : undefined
          }).addTo(map);

          // Route code pill positioned near segment midpoint
          const midIdx = Math.floor(seg.path.length / 2);
          const midCoord = seg.path[midIdx];
          if (midCoord) {
            const safeCode = escapeHtml(seg.routeCode);
            const badgeIcon = L.divIcon({
              className: 'bus-route-badge-marker',
              html: `<div dir="ltr" style="display:inline-flex;align-items:center;justify-content:center;padding:3px 9px;border-radius:9999px;background:${seg.color};color:#fff;font-size:11px;font-weight:800;white-space:nowrap;border:2px solid #fff;box-shadow:0 4px 12px rgba(15,19,26,0.28);transform:translate(-50%,-50%);">${safeCode}</div>`,
              iconSize: [0, 0],
              iconAnchor: [0, 0]
            });
            L.marker(midCoord, { icon: badgeIcon, interactive: false }).addTo(map);
          }
        }

        // Start, Transfer, and Destination Pins with crisp permanent labels
        for (const pin of data.pins) {
          const label = isUrdu && pin.nameUr ? pin.nameUr : pin.name;
          const safeLabel = escapeHtml(label);

          if (pin.kind === 'start') {
            L.circleMarker(pin.coord, {
              radius: 7,
              color: '#ffffff',
              weight: 3,
              fillColor: '#0f131a',
              fillOpacity: 1
            }).addTo(map);

            const labelIcon = L.divIcon({
              className: 'bus-route-badge-marker',
              html: `<div style="padding:3px 10px;border-radius:9999px;background:#0f131a;color:#fff;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 4px 12px rgba(15,19,26,0.25);transform:translate(10px,-50%);">${safeLabel}</div>`,
              iconSize: [0, 0],
              iconAnchor: [0, 0]
            });
            L.marker(pin.coord, { icon: labelIcon, interactive: false }).addTo(map);
          } else if (pin.kind === 'transfer') {
            const safeChange = escapeHtml(t('changeLabel', { stop: label }));
            L.circleMarker(pin.coord, {
              radius: 9,
              color: '#0476af',
              weight: 3,
              fillColor: '#ffffff',
              fillOpacity: 1
            }).addTo(map);

            const transferIcon = L.divIcon({
              className: 'bus-route-badge-marker',
              html: `<div style="padding:3px 10px;border-radius:9999px;background:#ffffff;color:#0f131a;border:1px solid #cbd5e1;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 4px 12px rgba(15,19,26,0.18);transform:translate(-50%,-155%);">${safeChange}</div>`,
              iconSize: [0, 0],
              iconAnchor: [0, 0]
            });
            L.marker(pin.coord, { icon: transferIcon, interactive: false }).addTo(map);
          } else {
            L.circleMarker(pin.coord, {
              radius: 8,
              color: '#ffffff',
              weight: 3,
              fillColor: '#0476af',
              fillOpacity: 1
            }).addTo(map);

            const endIcon = L.divIcon({
              className: 'bus-route-badge-marker',
              html: `<div style="padding:3px 10px;border-radius:9999px;background:#0476af;color:#fff;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 4px 12px rgba(4,118,175,0.32);transform:translate(-50%,-155%);">${safeLabel}</div>`,
              iconSize: [0, 0],
              iconAnchor: [0, 0]
            });
            L.marker(pin.coord, { icon: endIcon, interactive: false }).addTo(map);
          }
        }

        map.fitBounds(bounds, { padding: [54, 54], maxZoom: 14 });
      } else {
        boundsRef.current = null;
      }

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

  function handleReset() {
    if (mapInstanceRef.current && boundsRef.current) {
      mapInstanceRef.current.fitBounds(boundsRef.current, { padding: [54, 54], maxZoom: 14 });
    }
  }

  return (
    <div
      className="karachi-map-container relative h-[280px] w-full overflow-hidden rounded-[24px] bg-[#eef3f8] sm:h-[360px] lg:h-[calc(100vh-112px)] lg:min-h-[500px]"
      style={{
        border: '1px solid #e6ebf1',
        boxShadow: '0 16px 40px -24px rgba(15, 19, 26, 0.22)'
      }}
    >
      <div ref={mapElRef} className="h-full w-full" />

      {/* Top-start floating route count pill (clears Leaflet zoom controls on opposite side) */}
      <div
        className="pointer-events-none absolute start-3 top-3 z-[400] rounded-full bg-white/95 px-3.5 py-1.5 text-xs font-bold text-[#0f131a] shadow-md backdrop-blur-xs"
        style={{ border: '1px solid #e6ebf1' }}
      >
        {routeCountLabel}
      </div>

      {/* Reset Bounds Button */}
      {data.segments.length > 0 && (
        <button
          type="button"
          onClick={handleReset}
          aria-label={t('mapResetView')}
          title={t('mapResetView')}
          className="absolute bottom-4 end-3 z-[400] inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full bg-white/95 px-3 text-xs font-semibold text-[#0f131a] shadow-md backdrop-blur-xs transition-colors hover:text-[#0476af]"
          style={{ border: '1px solid #e6ebf1' }}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">{t('mapResetView')}</span>
        </button>
      )}

      {/* Cooperative Gesture Hint Overlay */}
      {gestureHint && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute inset-0 z-[500] flex items-center justify-center bg-[#0f131a]/35 px-4 text-center backdrop-blur-[1px]"
        >
          <p className="rounded-full bg-[#0f131a]/85 px-4 py-2 text-xs font-semibold text-white shadow-lg">
            {gestureHint === 'touch' ? tGestures('touchHint') : wheelHintText}
          </p>
        </div>
      )}

      {/* Honest Notice for Unmapped or Approximate Segments */}
      {(data.segments.length === 0 || data.unmappedCodes.length > 0 || data.hasApproximateSegment) && (
        <div
          role="status"
          className="absolute bottom-4 start-3 z-[400] flex max-w-[calc(100%-120px)] items-start gap-2 rounded-2xl bg-white/95 px-3.5 py-2 text-[11px] font-medium text-[#334155] shadow-md backdrop-blur-xs"
          style={{ border: '1px solid #e6ebf1' }}
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0476af]" aria-hidden="true" />
          <span>
            {data.segments.length === 0 || data.unmappedCodes.length > 0
              ? t('mapUnavailableForRoute', { codes: data.unmappedCodes.join(', ') })
              : t('mapApproximateNote')}
          </span>
        </div>
      )}
    </div>
  );
}
