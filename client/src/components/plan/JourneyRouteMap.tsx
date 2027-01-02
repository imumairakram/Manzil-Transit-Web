'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AlertCircle, ArrowLeft, Minus, Plus, RotateCcw } from 'lucide-react';
import type { JourneyMapData } from '@/lib/journeyMapData';
import 'leaflet/dist/leaflet.css';

interface JourneyRouteMapProps {
  data: JourneyMapData;
  routeCountLabel: string;
  mobileEdgeToEdge?: boolean;
  onBack?: () => void;
  backLabel?: string;
}

const MIN_ZOOM = 10;
const MAX_ZOOM = 18;
const DOUBLE_TAP_WINDOW_MS = 300;
const DOUBLE_TAP_DIST_PX = 34;
const DOUBLE_TAP_ZOOM_THRESHOLD_PX = 8;
const TWO_FINGER_TAP_MS = 260;
const TWO_FINGER_MOVE_PX = 14;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function JourneyRouteMap({
  data,
  routeCountLabel,
  mobileEdgeToEdge = false,
  onBack,
  backLabel
}: JourneyRouteMapProps) {
  const t = useTranslations('planner');
  const locale = useLocale();
  const isUrdu = locale === 'ur';

  const [zoomLimits, setZoomLimits] = useState({ canZoomIn: true, canZoomOut: true });

  const mapElRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<import('leaflet').Map | null>(null);
  const boundsRef = useRef<import('leaflet').LatLngBounds | null>(null);

  const getFitPadding = (): {
    padding?: [number, number];
    paddingTopLeft?: [number, number];
    paddingBottomRight?: [number, number];
    maxZoom: number;
  } => {
    const el = mapElRef.current;
    if (mobileEdgeToEdge && el && el.clientWidth < 1024) {
      const root = el.closest('.journey-split-root') as HTMLElement | null;
      const rawInset = root
        ? getComputedStyle(root).getPropertyValue('--journey-sheet-inset').trim()
        : '';
      const parsedInset = Number.parseFloat(rawInset);
      const bottomInset = Number.isFinite(parsedInset)
        ? Math.min(parsedInset, el.clientHeight * 0.72)
        : Math.round(el.clientHeight * 0.56);
      return {
        paddingTopLeft: [58, 56],
        paddingBottomRight: [58, Math.max(58, Math.round(bottomInset) + 24)],
        maxZoom: 14
      };
    }
    return { padding: [68, 56], maxZoom: 14 };
  };

  useEffect(() => {
    let cancelled = false;
    let detachListeners: (() => void) | null = null;
    const container = mapElRef.current;
    if (!container) return;

    const allPoints: [number, number][] = [
      ...data.segments.flatMap((s) => [
        ...s.path,
        ...s.unverifiedLinks.flatMap((link) => [link.from, link.to])
      ]),
      ...data.walkLinks.flatMap((w) => [w.from, w.to]),
      ...data.pins.map((p) => p.coord)
    ];

    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !mapElRef.current) return;

      const el = mapElRef.current;
      // Enable single-finger panning directly on the map
      el.style.touchAction = 'none';

      const defaultCenter: [number, number] = [24.8607, 67.0011];
      const map = L.map(el, {
        center: defaultCenter,
        zoom: 12,
        zoomSnap: 0.25,
        zoomDelta: 1,
        minZoom: MIN_ZOOM,
        maxZoom: MAX_ZOOM,
        zoomControl: false,
        dragging: true,
        touchZoom: true,
        doubleClickZoom: false,
        scrollWheelZoom: true
      });

      const syncZoomLimits = () => {
        const z = map.getZoom();
        setZoomLimits({
          canZoomIn: z < MAX_ZOOM,
          canZoomOut: z > MIN_ZOOM
        });
      };

      map.on('zoomend', syncZoomLimits);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
        maxZoom: MAX_ZOOM
      }).addTo(map);

      if (allPoints.length >= 2) {
        const bounds = L.latLngBounds(allPoints);
        boundsRef.current = bounds;

        for (const seg of data.segments) {
          const safeCode = escapeHtml(seg.routeCode);
          const unverifiedText = escapeHtml(t('mapUnverifiedLinkLabel'));

          if (!seg.isUnverifiedDirect && seg.path.length >= 2) {
            const isDashedUnverified = Boolean(seg.isUnverifiedPath);
            // Crisp white halo under each road line
            L.polyline(seg.path, {
              color: '#ffffff',
              weight: isDashedUnverified ? 8 : 9,
              opacity: isDashedUnverified ? 0.85 : 0.92,
              dashArray: isDashedUnverified ? '10, 8' : undefined,
              lineCap: 'round',
              lineJoin: 'round'
            }).addTo(map);

            // Primary route polyline: dashed when path is unreliable, solid when verified
            const primaryLine = L.polyline(seg.path, {
              color: seg.color,
              weight: isDashedUnverified ? 4.5 : 5,
              opacity: isDashedUnverified ? 0.88 : 0.96,
              dashArray: isDashedUnverified ? '10, 8' : undefined,
              lineCap: 'round',
              lineJoin: 'round'
            });
            if (isDashedUnverified) {
              primaryLine.bindTooltip(
                escapeHtml(t('mapUnverifiedPathTooltip', { code: seg.routeCode })),
                { sticky: true }
              );
            }
            primaryLine.addTo(map);

            // Intermediate stops along the route (white circle with colored border + tooltip)
            for (const stop of seg.stops) {
              const baseLabel = isUrdu && stop.nameUr ? stop.nameUr : stop.name;
              const isApproxOrUnverified = Boolean(stop.approximate || stop.unverified);
              const stopLabel = stop.approximate
                ? `${baseLabel} (${t('mapApproximateStopLabel')})`
                : stop.unverified
                  ? `${baseLabel} (${t('mapUnverifiedLinkLabel')})`
                  : baseLabel;
              L.circleMarker(stop.coord, {
                radius: 4.5,
                color: isApproxOrUnverified ? '#64748b' : seg.color,
                weight: 2.5,
                dashArray: isApproxOrUnverified ? '2, 2' : undefined,
                fillColor: '#ffffff',
                fillOpacity: 1
              })
                .bindTooltip(escapeHtml(stopLabel), {
                  direction: 'top',
                  offset: [0, -6]
                })
                .addTo(map);
            }

            // Route code pill positioned near segment midpoint
            const midIdx = Math.floor(seg.path.length / 2);
            const midCoord = seg.path[midIdx];
            if (midCoord) {
              const badgeHtml = isDashedUnverified
                ? `<div dir="ltr" style="width:max-content;display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:9999px;background:#ffffff;color:#334155;font-size:10px;font-weight:700;white-space:nowrap;border:1.5px dashed ${seg.color};box-shadow:0 4px 12px rgba(15,19,26,0.22);transform:translate(-50%,-50%);"><span style="color:${seg.color};font-weight:800;">${safeCode}</span><span>${unverifiedText}</span></div>`
                : `<div dir="ltr" style="width:max-content;display:inline-flex;align-items:center;justify-content:center;padding:3px 10px;border-radius:9999px;background:${seg.color};color:#fff;font-size:11px;font-weight:800;white-space:nowrap;border:2px solid #fff;box-shadow:0 4px 12px rgba(15,19,26,0.28);transform:translate(-50%,-50%);">${safeCode}</div>`;
              const badgeIcon = L.divIcon({
                className: 'bus-route-badge-marker',
                html: badgeHtml,
                iconSize: [0, 0],
                iconAnchor: [0, 0]
              });
              L.marker(midCoord, { icon: badgeIcon, interactive: false }).addTo(map);
            }
          }

          // Dashed "unverified" connector(s) when road path doesn't reach a trusted endpoint
          // (or when the entire segment is an unverified stop-to-stop fallback).
          for (const link of seg.unverifiedLinks) {
            const linkPts: [number, number][] = [link.from, link.to];

            L.polyline(linkPts, {
              color: '#ffffff',
              weight: 7,
              opacity: 0.85,
              dashArray: '8, 8',
              lineCap: 'round'
            }).addTo(map);

            L.polyline(linkPts, {
              color: link.color,
              weight: 3.5,
              opacity: 0.85,
              dashArray: '8, 8',
              lineCap: 'round'
            })
              .bindTooltip(unverifiedText, { sticky: true })
              .addTo(map);

            const linkMid: [number, number] = [
              (link.from[0] + link.to[0]) / 2,
              (link.from[1] + link.to[1]) / 2
            ];
            const pillHtml = seg.isUnverifiedDirect
              ? `<div dir="ltr" style="width:max-content;display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:9999px;background:#ffffff;color:#334155;font-size:10px;font-weight:700;white-space:nowrap;border:1.5px dashed ${link.color};box-shadow:0 3px 10px rgba(15,19,26,0.18);transform:translate(-50%,-50%);"><span style="color:${link.color};font-weight:800;">${safeCode}</span><span>${unverifiedText}</span></div>`
              : `<div style="width:max-content;display:inline-flex;align-items:center;padding:2px 8px;border-radius:9999px;background:#ffffff;color:#475569;font-size:10px;font-weight:700;white-space:nowrap;border:1.5px dashed ${link.color};box-shadow:0 3px 10px rgba(15,19,26,0.16);transform:translate(-50%,-50%);">${unverifiedText}</div>`;
            const unverifiedBadge = L.divIcon({
              className: 'bus-route-badge-marker',
              html: pillHtml,
              iconSize: [0, 0],
              iconAnchor: [0, 0]
            });
            L.marker(linkMid, { icon: unverifiedBadge, interactive: false }).addTo(map);
          }
        }

        // Dotted amber walking transfer connectors (strictly <= 300 m between trusted stops)
        for (const walk of data.walkLinks) {
          const walkPts: [number, number][] = [walk.from, walk.to];
          const walkLabel = walk.walkDistance
            ? t('mapWalkLinkLabel', { distance: walk.walkDistance })
            : `${walk.fromName} → ${walk.toName}`;
          L.polyline(walkPts, {
            color: '#ffffff',
            weight: 6,
            opacity: 0.9,
            dashArray: '4, 7',
            lineCap: 'round'
          }).addTo(map);
          L.polyline(walkPts, {
            color: '#d97706',
            weight: 3.5,
            opacity: 0.95,
            dashArray: '4, 7',
            lineCap: 'round'
          })
            .bindTooltip(escapeHtml(walkLabel), { sticky: true })
            .addTo(map);
        }

        // Compute longitude bounds of endpoint pins so labels extend inward and never clip at edges
        const startPin = data.pins.find((p) => p.kind === 'start');
        const endPin = data.pins.find((p) => p.kind === 'end');
        const startIsWest =
          startPin && endPin ? startPin.coord[1] <= endPin.coord[1] : true;

        // Start, Transfer, and Destination Pins with full-width max-content pills
        const approxPinTag = t('mapApproximateStopLabel');
        for (const pin of data.pins) {
          const label = isUrdu && pin.nameUr ? pin.nameUr : pin.name;
          const safeLabel = escapeHtml(label);
          const pinTooltip = pin.approximate ? escapeHtml(`${label} (${approxPinTag})`) : null;

          if (pin.kind === 'start') {
            const startMarker = L.circleMarker(pin.coord, {
              radius: 7,
              color: '#ffffff',
              weight: 3,
              fillColor: '#0f131a',
              fillOpacity: 1
            });
            if (pinTooltip) {
              startMarker.bindTooltip(pinTooltip, { direction: 'top', offset: [0, -10] });
            }
            startMarker.addTo(map);

            const xShift = startIsWest ? '-16%' : '-84%';
            const labelIcon = L.divIcon({
              className: 'bus-route-badge-marker',
              html: `<div style="width:max-content;padding:4px 10px;border-radius:9999px;background:#0f131a;color:#fff;font-size:11px;font-weight:700;line-height:1.2;white-space:nowrap;box-shadow:0 4px 12px rgba(15,19,26,0.26);transform:translate(${xShift},calc(-100% - 12px));">${safeLabel}</div>`,
              iconSize: [0, 0],
              iconAnchor: [0, 0]
            });
            L.marker(pin.coord, { icon: labelIcon, interactive: false }).addTo(map);
          } else if (pin.kind === 'transfer') {
            const safeChange = escapeHtml(t('changeLabel', { stop: label }));
            const transferMarker = L.circleMarker(pin.coord, {
              radius: 9,
              color: '#0476af',
              weight: 3,
              fillColor: '#ffffff',
              fillOpacity: 1
            });
            if (pinTooltip) {
              transferMarker.bindTooltip(pinTooltip, { direction: 'top', offset: [0, -12] });
            }
            transferMarker.addTo(map);

            const transferIcon = L.divIcon({
              className: 'bus-route-badge-marker',
              html: `<div style="width:max-content;padding:4px 10px;border-radius:9999px;background:#ffffff;color:#0f131a;border:1px solid #cbd5e1;font-size:11px;font-weight:700;line-height:1.2;white-space:nowrap;box-shadow:0 4px 12px rgba(15,19,26,0.18);transform:translate(-50%,calc(-100% - 14px));">${safeChange}</div>`,
              iconSize: [0, 0],
              iconAnchor: [0, 0]
            });
            L.marker(pin.coord, { icon: transferIcon, interactive: false }).addTo(map);
          } else {
            const endMarker = L.circleMarker(pin.coord, {
              radius: 8,
              color: '#ffffff',
              weight: 3,
              fillColor: '#0476af',
              fillOpacity: 1
            });
            if (pinTooltip) {
              endMarker.bindTooltip(pinTooltip, { direction: 'top', offset: [0, -10] });
            }
            endMarker.addTo(map);

            const xShift = startIsWest ? '-84%' : '-16%';
            const endIcon = L.divIcon({
              className: 'bus-route-badge-marker',
              html: `<div style="width:max-content;padding:4px 10px;border-radius:9999px;background:#0476af;color:#fff;font-size:11px;font-weight:700;line-height:1.2;white-space:nowrap;box-shadow:0 4px 12px rgba(4,118,175,0.32);transform:translate(${xShift},calc(-100% - 13px));">${safeLabel}</div>`,
              iconSize: [0, 0],
              iconAnchor: [0, 0]
            });
            L.marker(pin.coord, { icon: endIcon, interactive: false }).addTo(map);
          }
        }

        // Ensure final layout dimensions are measured before fitting bounds on refresh
        map.invalidateSize({ animate: false });

        if (mobileEdgeToEdge && el.clientWidth < 1024) {
          const root = el.closest('.journey-split-root') as HTMLElement | null;
          const rawInset = root
            ? getComputedStyle(root).getPropertyValue('--journey-sheet-inset').trim()
            : '';
          const parsedInset = Number.parseFloat(rawInset);
          const bottomInset = Number.isFinite(parsedInset)
            ? Math.min(parsedInset, el.clientHeight * 0.72)
            : Math.round(el.clientHeight * 0.56);
          map.fitBounds(bounds, {
            paddingTopLeft: [58, 56],
            paddingBottomRight: [58, Math.max(58, Math.round(bottomInset) + 24)],
            maxZoom: 14
          });
        } else {
          map.fitBounds(bounds, { padding: [68, 56], maxZoom: 14 });
        }
      } else {
        boundsRef.current = null;
      }

      syncZoomLimits();

      // Custom gestures:
      // - 1-finger drag pans freely (Leaflet dragging always enabled)
      // - Scroll wheel zooms in/out around cursor (Leaflet scrollWheelZoom: true)
      // - Double-tap zooms in (+2) up to zoom 16, or back out (-2) when zoomed in
      // - Double-tap + hold & drag vertically zooms smoothly in (down) / out (up)
      // - Two-finger single tap zooms out (-1)
      // - Mouse double-click zooms in (Shift+double-click zooms out)
      let lastTapTs = 0;
      let lastTapX = 0;
      let lastTapY = 0;
      let lastTouchEndTs = 0;
      let touchStartX = 0;
      let touchStartY = 0;
      let touchMoved = false;

      let doubleTapActive = false;
      let doubleTapDragged = false;
      let doubleTapStartY = 0;
      let doubleTapStartZoom = 12;
      let doubleTapAnchor: import('leaflet').LatLng | null = null;

      let twoFingerStartTs = 0;
      let twoFingerMoved = false;
      let twoFingerMidStart: [number, number] = [0, 0];

      const getLocalPoint = (clientX: number, clientY: number): [number, number] => {
        const rect = el.getBoundingClientRect();
        return [clientX - rect.left, clientY - rect.top];
      };

      const applySmartDoubleTapZoom = (anchor: import('leaflet').LatLng) => {
        const z = map.getZoom();
        const target =
          z >= Math.min(MAX_ZOOM, 16)
            ? Math.max(MIN_ZOOM, z - 2)
            : Math.min(MAX_ZOOM, z + 2);
        if (target !== z) {
          map.setZoomAround(anchor, target, { animate: true });
        }
      };

      const handleTouchStart = (e: TouchEvent) => {
        const now = performance.now();
        if (e.touches.length === 2) {
          doubleTapActive = false;
          map.dragging.enable();
          twoFingerStartTs = now;
          twoFingerMoved = false;
          twoFingerMidStart = [
            (e.touches[0].clientX + e.touches[1].clientX) / 2,
            (e.touches[0].clientY + e.touches[1].clientY) / 2
          ];
          return;
        }

        if (e.touches.length === 1) {
          const touch = e.touches[0];
          touchStartX = touch.clientX;
          touchStartY = touch.clientY;
          touchMoved = false;

          const dt = now - lastTapTs;
          const dist = Math.hypot(touch.clientX - lastTapX, touch.clientY - lastTapY);

          if (dt > 0 && dt < DOUBLE_TAP_WINDOW_MS && dist < DOUBLE_TAP_DIST_PX) {
            doubleTapActive = true;
            doubleTapDragged = false;
            doubleTapStartY = touch.clientY;
            doubleTapStartZoom = map.getZoom();
            doubleTapAnchor = map.containerPointToLatLng(
              getLocalPoint(touch.clientX, touch.clientY)
            );
            map.dragging.disable();
          } else {
            doubleTapActive = false;
            map.dragging.enable();
          }
        }
      };

      const handleTouchMove = (e: TouchEvent) => {
        if (e.touches.length === 2 && twoFingerStartTs > 0) {
          const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
          const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
          if (Math.hypot(midX - twoFingerMidStart[0], midY - twoFingerMidStart[1]) > TWO_FINGER_MOVE_PX) {
            twoFingerMoved = true;
          }
          return;
        }

        if (e.touches.length !== 1) return;
        const touch = e.touches[0];

        if (doubleTapActive && doubleTapAnchor) {
          const dy = touch.clientY - doubleTapStartY;
          if (Math.abs(dy) >= DOUBLE_TAP_ZOOM_THRESHOLD_PX) {
            doubleTapDragged = true;
            e.preventDefault();
            const nextZoom = Math.max(
              MIN_ZOOM,
              Math.min(MAX_ZOOM, Math.round(doubleTapStartZoom + dy / 70))
            );
            if (nextZoom !== map.getZoom()) {
              map.setZoomAround(doubleTapAnchor, nextZoom, { animate: false });
            }
          }
          return;
        }

        if (Math.hypot(touch.clientX - touchStartX, touch.clientY - touchStartY) > 10) {
          touchMoved = true;
        }
      };

      const handleTouchEnd = (e: TouchEvent) => {
        const now = performance.now();
        lastTouchEndTs = now;

        if (twoFingerStartTs > 0 && e.touches.length < 2) {
          if (!twoFingerMoved && now - twoFingerStartTs < TWO_FINGER_TAP_MS) {
            const z = map.getZoom();
            if (z > MIN_ZOOM) {
              map.zoomOut(1, { animate: true });
            }
          }
          twoFingerStartTs = 0;
        }

        if (doubleTapActive) {
          const anchor = doubleTapAnchor;
          const wasDragged = doubleTapDragged;
          doubleTapActive = false;
          doubleTapDragged = false;
          doubleTapAnchor = null;
          lastTapTs = 0;
          map.dragging.enable();

          if (!wasDragged && anchor) {
            applySmartDoubleTapZoom(anchor);
          }
          return;
        }

        if (e.touches.length === 0 && !touchMoved) {
          lastTapTs = now;
          lastTapX = touchStartX;
          lastTapY = touchStartY;
        } else if (touchMoved) {
          lastTapTs = 0;
        }
      };

      const handleDblClick = (e: MouseEvent) => {
        if (performance.now() - lastTouchEndTs < 500) return;
        e.preventDefault();
        const anchor = map.containerPointToLatLng(getLocalPoint(e.clientX, e.clientY));
        if (e.shiftKey) {
          const target = Math.max(MIN_ZOOM, map.getZoom() - 1);
          if (target !== map.getZoom()) {
            map.setZoomAround(anchor, target, { animate: true });
          }
        } else {
          applySmartDoubleTapZoom(anchor);
        }
      };

      el.addEventListener('touchstart', handleTouchStart, { capture: true, passive: true });
      el.addEventListener('touchmove', handleTouchMove, { passive: false });
      el.addEventListener('touchend', handleTouchEnd, { passive: true });
      el.addEventListener('touchcancel', handleTouchEnd, { passive: true });
      el.addEventListener('dblclick', handleDblClick);

      detachListeners = () => {
        el.removeEventListener('touchstart', handleTouchStart, { capture: true });
        el.removeEventListener('touchmove', handleTouchMove);
        el.removeEventListener('touchend', handleTouchEnd);
        el.removeEventListener('touchcancel', handleTouchEnd);
        el.removeEventListener('dblclick', handleDblClick);
      };

      mapInstanceRef.current = map;
    })();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        mapInstanceRef.current?.invalidateSize();
      });
      resizeObserver.observe(container);
    }

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      detachListeners?.();
      detachListeners = null;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        boundsRef.current = null;
      }
    };
  }, [data, isUrdu, mobileEdgeToEdge, t]);

  function handleZoomIn() {
    const map = mapInstanceRef.current;
    if (map && map.getZoom() < MAX_ZOOM) {
      map.zoomIn(1, { animate: true });
    }
  }

  function handleZoomOut() {
    const map = mapInstanceRef.current;
    if (map && map.getZoom() > MIN_ZOOM) {
      map.zoomOut(1, { animate: true });
    }
  }

  function handleReset() {
    if (mapInstanceRef.current && boundsRef.current) {
      mapInstanceRef.current.fitBounds(boundsRef.current, getFitPadding());
    }
  }

  return (
    <div
      className={
        mobileEdgeToEdge
          ? 'karachi-map-container journey-edge-map relative isolate z-0 h-full w-full overflow-hidden rounded-none border-0 bg-[#eef3f8] lg:h-[calc(100vh-112px)] lg:min-h-[500px] lg:max-h-none lg:rounded-[24px] lg:border lg:border-[#e6ebf1] lg:shadow-[0_16px_40px_-24px_rgba(15,19,26,0.22)]'
          : 'karachi-map-container relative isolate z-0 h-[280px] w-full overflow-hidden rounded-[24px] border border-[#e6ebf1] bg-[#eef3f8] shadow-[0_16px_40px_-24px_rgba(15,19,26,0.22)] sm:h-[360px] lg:h-[calc(100vh-112px)] lg:min-h-[500px]'
      }
    >
      <div ref={mapElRef} className="h-full w-full" />

      {/* Mobile-only floating circular Back button */}
      {mobileEdgeToEdge && onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel || t('backToSearch')}
          title={backLabel || t('backToSearch')}
          className="absolute start-3 top-3 z-[1001] inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/95 text-[#0f131a] shadow-md backdrop-blur-xs transition-colors hover:text-[#0476af] lg:hidden"
          style={{ border: '1px solid #e6ebf1' }}
        >
          <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
        </button>
      )}

      {/* Unified right-side vertical control rail: route count pill -> zoom +/- -> reset */}
      <div className="pointer-events-none absolute end-3 top-3 z-[1001] flex flex-col items-end gap-2">
        <div
          className="rounded-full bg-white/95 px-3.5 py-1.5 text-xs font-bold text-[#0f131a] shadow-md backdrop-blur-xs"
          style={{ border: '1px solid #e6ebf1' }}
        >
          {routeCountLabel}
        </div>

        <div
          className="pointer-events-auto flex flex-col overflow-hidden rounded-2xl bg-white/95 shadow-md backdrop-blur-xs"
          style={{ border: '1px solid #e6ebf1' }}
        >
          <button
            type="button"
            onClick={handleZoomIn}
            disabled={!zoomLimits.canZoomIn}
            aria-label="Zoom in"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center border-b border-[#e6ebf1] text-[#0f131a] transition-colors hover:bg-slate-50 hover:text-[#0476af] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={!zoomLimits.canZoomOut}
            aria-label="Zoom out"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center text-[#0f131a] transition-colors hover:bg-slate-50 hover:text-[#0476af] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {data.segments.length > 0 && (
          <button
            type="button"
            onClick={handleReset}
            aria-label={t('mapResetView')}
            title={t('mapResetView')}
            className="pointer-events-auto inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-white/95 text-[#0f131a] shadow-md backdrop-blur-xs transition-colors hover:bg-slate-50 hover:text-[#0476af]"
            style={{ border: '1px solid #e6ebf1' }}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Show notice when a route has no mapped coordinates, an unverified transfer, or a dashed unverified link */}
      {(data.segments.length === 0 || data.unmappedCodes.length > 0) ? (
        <div
          role="status"
          className={
            mobileEdgeToEdge
              ? 'journey-map-floating-bottom absolute start-3 z-[1001] flex max-w-[calc(100%-24px)] items-start gap-2 rounded-2xl bg-white/95 px-3.5 py-2 text-[11px] font-medium text-[#334155] shadow-md backdrop-blur-xs lg:bottom-4'
              : 'absolute bottom-4 start-3 z-[1001] flex max-w-[calc(100%-24px)] items-start gap-2 rounded-2xl bg-white/95 px-3.5 py-2 text-[11px] font-medium text-[#334155] shadow-md backdrop-blur-xs'
          }
          style={{ border: '1px solid #e6ebf1' }}
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0476af]" aria-hidden="true" />
          <span>{t('mapUnavailableForRoute', { codes: data.unmappedCodes.join(', ') })}</span>
        </div>
      ) : data.unverifiedTransferNames.length > 0 ? (
        <div
          role="status"
          className={
            mobileEdgeToEdge
              ? 'journey-map-floating-bottom absolute start-3 z-[1001] flex max-w-[calc(100%-24px)] items-start gap-2 rounded-2xl bg-white/95 px-3.5 py-2 text-[11px] font-medium text-[#334155] shadow-md backdrop-blur-xs lg:bottom-4'
              : 'absolute bottom-4 start-3 z-[1001] flex max-w-[calc(100%-24px)] items-start gap-2 rounded-2xl bg-white/95 px-3.5 py-2 text-[11px] font-medium text-[#334155] shadow-md backdrop-blur-xs'
          }
          style={{ border: '1px solid #e6ebf1' }}
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#d97706]" aria-hidden="true" />
          <span>
            {t('mapUnverifiedTransferNote', {
              stops: data.unverifiedTransferNames.join(', ')
            })}
          </span>
        </div>
      ) : data.unverifiedStopNames && data.unverifiedStopNames.length > 0 ? (
        <div
          role="status"
          className={
            mobileEdgeToEdge
              ? 'journey-map-floating-bottom absolute start-3 z-[1001] flex max-w-[calc(100%-24px)] items-start gap-2 rounded-2xl bg-white/95 px-3.5 py-2 text-[11px] font-medium text-[#334155] shadow-md backdrop-blur-xs lg:bottom-4'
              : 'absolute bottom-4 start-3 z-[1001] flex max-w-[calc(100%-24px)] items-start gap-2 rounded-2xl bg-white/95 px-3.5 py-2 text-[11px] font-medium text-[#334155] shadow-md backdrop-blur-xs'
          }
          style={{ border: '1px solid #e6ebf1' }}
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#d97706]" aria-hidden="true" />
          <span>
            {t('mapUnverifiedStopNote', {
              stops: data.unverifiedStopNames.join(', ')
            })}
          </span>
        </div>
      ) : data.hasUnverifiedPath ? (
        <div
          role="status"
          className={
            mobileEdgeToEdge
              ? 'journey-map-floating-bottom absolute start-3 z-[1001] flex max-w-[calc(100%-24px)] items-start gap-2 rounded-2xl bg-white/95 px-3.5 py-2 text-[11px] font-medium text-[#334155] shadow-md backdrop-blur-xs lg:bottom-4'
              : 'absolute bottom-4 start-3 z-[1001] flex max-w-[calc(100%-24px)] items-start gap-2 rounded-2xl bg-white/95 px-3.5 py-2 text-[11px] font-medium text-[#334155] shadow-md backdrop-blur-xs'
          }
          style={{ border: '1px solid #e6ebf1' }}
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#d97706]" aria-hidden="true" />
          <span>{t('mapUnverifiedPathNote')}</span>
        </div>
      ) : data.hasUnverifiedLink ? (
        <div
          role="status"
          className={
            mobileEdgeToEdge
              ? 'journey-map-floating-bottom absolute start-3 z-[1001] flex max-w-[calc(100%-24px)] items-start gap-2 rounded-2xl bg-white/95 px-3.5 py-2 text-[11px] font-medium text-[#334155] shadow-md backdrop-blur-xs lg:bottom-4'
              : 'absolute bottom-4 start-3 z-[1001] flex max-w-[calc(100%-24px)] items-start gap-2 rounded-2xl bg-white/95 px-3.5 py-2 text-[11px] font-medium text-[#334155] shadow-md backdrop-blur-xs'
          }
          style={{ border: '1px solid #e6ebf1' }}
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#d97706]" aria-hidden="true" />
          <span>{t('mapUnverifiedLinkNote')}</span>
        </div>
      ) : null}
    </div>
  );
}
