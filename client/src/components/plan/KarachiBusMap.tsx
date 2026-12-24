'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowRight, ChevronRight, Info, RotateCcw, X } from 'lucide-react';
import { Link } from '@/i18n/routing';
import mapDataset from '@/data/karachi-bus-map.json';
import {
  attachCooperativeGestures,
  type MapGestureHintKind
} from '@/lib/leafletCooperativeGestures';
import { LiveLocation, type UserLocationFix } from '@/components/plan/LiveLocation';
import 'leaflet/dist/leaflet.css';

interface MapPoint {
  name: string;
  nameUr: string | null;
  slug: string;
  coord: [number, number];
}

type MapCategory = 'red_bus' | 'ev_bus' | 'pink_bus' | 'brt' | 'double_decker';

interface MapRouteItem {
  id: string;
  code: string;
  slug: string;
  category: MapCategory;
  categoryName: string;
  origin: string;
  destination: string;
  stopCount: number;
  fare: { min: number; max: number; currency: string };
  womenOnly: boolean;
  points: MapPoint[];
  path?: [number, number][];
}

type FleetFilter = 'all' | MapCategory;

const KARACHI_CENTER: [number, number] = [24.902, 67.075];
const KARACHI_ZOOM = 12;
const GOOGLE_MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';

// Minimal Google Maps types for official JS API mode (no extra package required)
interface GoogleMapsWindow extends Window {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  google?: { maps?: any };
}

const ROUTE_PALETTE: Record<MapCategory, string[]> = {
  red_bus: ['#dc2626', '#b91c1c', '#ea580c', '#c2410c', '#991b1b', '#e11d48', '#d97706'],
  ev_bus: ['#059669', '#16a34a', '#0d9488', '#15803d', '#047857'],
  pink_bus: ['#db2777', '#ec4899', '#be185d', '#a21caf', '#c026d3'],
  brt: ['#0284c7', '#f97316'],
  double_decker: ['#7c3aed']
};

const FLEET_META: {
  key: Exclude<FleetFilter, 'all'>;
  groupKey: 'red' | 'ev' | 'pink' | 'brt' | 'double_decker';
  dotColor: string;
  activeBg: string;
}[] = [
  {
    key: 'red_bus',
    groupKey: 'red',
    dotColor: '#dc2626',
    activeBg: 'border-red-600 bg-red-50 text-red-900'
  },
  {
    key: 'ev_bus',
    groupKey: 'ev',
    dotColor: '#059669',
    activeBg: 'border-emerald-600 bg-emerald-50 text-emerald-900'
  },
  {
    key: 'pink_bus',
    groupKey: 'pink',
    dotColor: '#db2777',
    activeBg: 'border-pink-600 bg-pink-50 text-pink-900'
  },
  {
    key: 'brt',
    groupKey: 'brt',
    dotColor: '#0284c7',
    activeBg: 'border-sky-600 bg-sky-50 text-sky-900'
  },
  {
    key: 'double_decker',
    groupKey: 'double_decker',
    dotColor: '#7c3aed',
    activeBg: 'border-violet-600 bg-violet-50 text-violet-900'
  }
];

const CORE_ROUTES = (mapDataset.routes || []) as unknown as MapRouteItem[];

function getRouteLatLngs(route: MapRouteItem): [number, number][] {
  return route.path && route.path.length >= 2
    ? route.path
    : route.points.map((p) => p.coord);
}

function getRouteColor(route: MapRouteItem, idxInCategory: number): string {
  if (route.category === 'brt') {
    return route.code.toLowerCase().includes('orange') ? '#f97316' : '#16a34a';
  }
  const list = ROUTE_PALETTE[route.category] || ['#0476af'];
  return list[idxInCategory % list.length];
}

function minDistToPathDeg(pt: [number, number], path: [number, number][]): number {
  let minD = Infinity;
  for (const p of path) {
    const d = Math.hypot(pt[0] - p[0], pt[1] - p[1]);
    if (d < minD) minD = d;
  }
  return minD;
}

// Balanced zero-overlap badge placement:
// Prefers 1st stop (START), then last stop (END), then open corridor spots if both ends are crowded.
function pickBalancedBadgeCoord(
  latlngs: [number, number][],
  placed: [number, number][]
): [number, number] {
  const n = latlngs.length;
  const fractions = [0, 1, 0.9, 0.1, 0.78, 0.22, 0.65, 0.35, 0.5];
  const candidates = fractions.map((f) => {
    const idx = Math.min(n - 1, Math.max(0, Math.round((n - 1) * f)));
    return latlngs[idx];
  });

  const collides = (a: [number, number], b: [number, number]) =>
    Math.abs(a[0] - b[0]) < 0.017 && Math.abs(a[1] - b[1]) < 0.05;

  for (const cand of candidates) {
    if (!placed.some((p) => collides(cand, p))) {
      placed.push(cand);
      return cand;
    }
  }

  // Fallback: pick candidate furthest from any already-placed badge
  let best = candidates[0];
  let bestDist = -1;
  for (const cand of candidates) {
    const minD = Math.min(
      ...placed.map((p) => Math.hypot((cand[0] - p[0]) * 2.8, cand[1] - p[1]))
    );
    if (minD > bestDist) {
      bestDist = minD;
      best = cand;
    }
  }
  placed.push(best);
  return best;
}

function loadGoogleMapsScript(apiKey: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const win = window as GoogleMapsWindow;
    if (win.google?.maps) {
      resolve();
      return;
    }
    const existing = document.getElementById('google-maps-js-sdk') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Google Maps failed to load')), {
        once: true
      });
      return;
    }
    const script = document.createElement('script');
    script.id = 'google-maps-js-sdk';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Google Maps failed to load'));
    document.head.appendChild(script);
  });
}

export function KarachiBusMap() {
  const t = useTranslations('planner');
  const tGroups = useTranslations('groups');
  const tRoutes = useTranslations('routes');
  const tGestures = useTranslations('mapGestures');
  const locale = useLocale();
  const isUrdu = locale === 'ur';

  // Default to red_bus so the map stays crisp on phones at initial load
  const [activeFleet, setActiveFleet] = useState<FleetFilter>('red_bus');
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [fleetsAtEnd, setFleetsAtEnd] = useState(false);
  const [gestureHint, setGestureHint] = useState<MapGestureHintKind>(null);
  const [userLocation, setUserLocation] = useState<UserLocationFix | null>(null);
  const [engine, setEngine] = useState<'google' | 'leaflet'>(
    GOOGLE_MAPS_KEY ? 'google' : 'leaflet'
  );
  const wheelHintText =
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)
      ? tGestures('wheelHintMac')
      : tGestures('wheelHint');

  const mapElRef = useRef<HTMLDivElement>(null);
  const fleetScrollRef = useRef<HTMLDivElement>(null);

  // Leaflet refs
  const mapInstanceRef = useRef<import('leaflet').Map | null>(null);
  const layersGroupRef = useRef<import('leaflet').LayerGroup | null>(null);
  const userLocLayerRef = useRef<import('leaflet').LayerGroup | null>(null);
  const leafletRef = useRef<typeof import('leaflet') | null>(null);
  const hasCenteredOnUserRef = useRef(false);

  // Google Maps refs
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gMapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gOverlaysRef = useRef<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gUserOverlaysRef = useRef<any[]>([]);

  const handleLocationChange = useCallback((fix: UserLocationFix | null) => {
    if (!fix) {
      hasCenteredOnUserRef.current = false;
    }
    setUserLocation(fix);
  }, []);

  const [mapReady, setMapReady] = useState(false);

  const countsByFleet = useMemo(() => {
    const counts: Record<FleetFilter, number> = {
      all: CORE_ROUTES.length,
      red_bus: 0,
      ev_bus: 0,
      pink_bus: 0,
      brt: 0,
      double_decker: 0
    };
    for (const r of CORE_ROUTES) {
      if (counts[r.category] !== undefined) counts[r.category]++;
    }
    return counts;
  }, []);

  const visibleRoutes = useMemo(() => {
    if (activeFleet === 'all') return CORE_ROUTES;
    return CORE_ROUTES.filter((r) => r.category === activeFleet);
  }, [activeFleet]);

  const selectedRoute = useMemo(
    () => visibleRoutes.find((r) => r.id === selectedRouteId) || null,
    [visibleRoutes, selectedRouteId]
  );

  function handleSelectFleet(fleet: FleetFilter) {
    setActiveFleet(fleet);
    setSelectedRouteId(null);
    if (fleet === 'all') {
      if (engine === 'google' && gMapRef.current) {
        gMapRef.current.setCenter({ lat: KARACHI_CENTER[0], lng: KARACHI_CENTER[1] });
        gMapRef.current.setZoom(KARACHI_ZOOM);
      } else if (mapInstanceRef.current) {
        mapInstanceRef.current.setView(KARACHI_CENTER, KARACHI_ZOOM, { animate: true });
      }
    }
  }

  function handleSelectRouteFromDropdown(routeId: string) {
    if (!routeId) {
      setSelectedRouteId(null);
      return;
    }
    setSelectedRouteId(routeId);
    const target = visibleRoutes.find((r) => r.id === routeId);
    if (!target) return;
    const allPts = getRouteLatLngs(target);
    if (allPts.length < 2) return;
    if (engine === 'google' && gMapRef.current) {
      const win = window as GoogleMapsWindow;
      const gm = win.google?.maps;
      if (gm) {
        const rb = new gm.LatLngBounds();
        allPts.forEach(([lat, lng]) => rb.extend({ lat, lng }));
        gMapRef.current.fitBounds(rb, 55);
      }
    } else if (leafletRef.current && mapInstanceRef.current) {
      mapInstanceRef.current.fitBounds(leafletRef.current.latLngBounds(allPts), {
        padding: [55, 55],
        maxZoom: 14
      });
    }
  }

  // Initialize Official Google Maps JS API (when NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is set)
  // OR crisp white Esri Light Gray Canvas (Leaflet) fallback
  useEffect(() => {
    let cancelled = false;
    const container = mapElRef.current;
    if (!container) return;

    setMapReady(false);

    if (engine === 'google' && GOOGLE_MAPS_KEY) {
      (async () => {
        try {
          await loadGoogleMapsScript(GOOGLE_MAPS_KEY);
          const win = window as GoogleMapsWindow;
          if (cancelled || !mapElRef.current || !win.google?.maps) return;

          const gm = win.google.maps;
          const map = new gm.Map(mapElRef.current, {
            center: { lat: KARACHI_CENTER[0], lng: KARACHI_CENTER[1] },
            zoom: KARACHI_ZOOM,
            minZoom: 10,
            maxZoom: 18,
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: false,
            gestureHandling: 'cooperative',
            zoomControl: true,
            zoomControlOptions: { position: gm.ControlPosition.TOP_LEFT }
          });

          map.addListener('click', () => setSelectedRouteId(null));
          gMapRef.current = map;
          setMapReady(true);
        } catch {
          if (!cancelled) setEngine('leaflet');
        }
      })();

      return () => {
        cancelled = true;
        for (const ov of gOverlaysRef.current) {
          ov.setMap?.(null);
        }
        gOverlaysRef.current = [];
        for (const ov of gUserOverlaysRef.current) {
          ov.setMap?.(null);
        }
        gUserOverlaysRef.current = [];
        gMapRef.current = null;
      };
    }

    // Clean White Canvas Basemap (Esri World Light Gray Base + Crisp Labels Reference)
    let detachGestures: (() => void) | null = null;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !mapElRef.current) return;

      leafletRef.current = L;

      const map = L.map(mapElRef.current, {
        center: KARACHI_CENTER,
        zoom: KARACHI_ZOOM,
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

      const group = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
      layersGroupRef.current = group;

      map.on('click', () => setSelectedRouteId(null));
      setMapReady(true);
    })();

    return () => {
      cancelled = true;
      detachGestures?.();
      detachGestures = null;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        layersGroupRef.current = null;
        userLocLayerRef.current = null;
      }
    };
  }, [engine]);

  // Draw polylines, route badges, and stop markers on active engine (Google Maps OR Leaflet)
  useEffect(() => {
    if (!mapReady) return;

    // 1. Official Google Maps JS API rendering
    if (engine === 'google' && gMapRef.current) {
      const win = window as GoogleMapsWindow;
      const gm = win.google?.maps;
      const map = gMapRef.current;
      if (!gm) return;

      for (const ov of gOverlaysRef.current) {
        ov.setMap?.(null);
      }
      gOverlaysRef.current = [];

      const catCounter: Record<string, number> = {};
      const allBounds = new gm.LatLngBounds();
      const placedBadgeCoords: [number, number][] = [];

      for (const route of visibleRoutes) {
        const idx = catCounter[route.category] || 0;
        catCounter[route.category] = idx + 1;
        const color = getRouteColor(route, idx);
        const latlngs = getRouteLatLngs(route);
        if (latlngs.length < 2) continue;

        const gAllPath = latlngs.map(([lat, lng]) => ({ lat, lng }));
        const isSelected = selectedRouteId === route.id;
        const isDimmed = Boolean(selectedRouteId) && !isSelected;

        const poly = new gm.Polyline({
          path: gAllPath,
          strokeColor: color,
          strokeOpacity: isDimmed ? 0.18 : 0.92,
          strokeWeight: isSelected ? 6 : 4.2,
          zIndex: isSelected ? 500 : 10,
          map
        });

        poly.addListener('click', () => {
          setSelectedRouteId(route.id);
          const rb = new gm.LatLngBounds();
          gAllPath.forEach((p) => rb.extend(p));
          map.fitBounds(rb, 55);
        });
        gOverlaysRef.current.push(poly);

        // Balanced zero-overlap pill placement: prefers 1st stop, falls back to last stop if crowded
        const badgePos = pickBalancedBadgeCoord(latlngs, placedBadgeCoords);
        const badgeLabel =
          route.category === 'pink_bus' ? `Pink ${route.code}` : route.code;

        const marker = new gm.Marker({
          position: { lat: badgePos[0], lng: badgePos[1] },
          map,
          label: {
            text: badgeLabel,
            color: '#ffffff',
            fontSize: '10px',
            fontWeight: '700'
          },
          icon: {
            path: gm.SymbolPath.CIRCLE,
            scale: 13,
            fillColor: color,
            fillOpacity: isDimmed ? 0.28 : 0.96,
            strokeColor: '#ffffff',
            strokeWeight: 1.5
          },
          zIndex: isSelected ? 600 : 100
        });

        marker.addListener('click', () => {
          setSelectedRouteId(route.id);
          const rb = new gm.LatLngBounds();
          gAllPath.forEach((p) => rb.extend(p));
          map.fitBounds(rb, 55);
        });
        gOverlaysRef.current.push(marker);

        if (isSelected) {
          const endpoints = [
            { coord: gAllPath[0], title: route.origin, scale: 7 },
            { coord: gAllPath[gAllPath.length - 1], title: route.destination, scale: 7 }
          ];
          for (const ep of endpoints) {
            const epMarker = new gm.Marker({
              position: ep.coord,
              title: ep.title,
              map,
              icon: {
                path: gm.SymbolPath.CIRCLE,
                scale: ep.scale,
                fillColor: color,
                fillOpacity: 1,
                strokeColor: '#ffffff',
                strokeWeight: 2
              },
              zIndex: 700
            });
            gOverlaysRef.current.push(epMarker);
          }

          for (const pt of route.points) {
            if (minDistToPathDeg(pt.coord, latlngs) > 0.011) continue;
            const stopMarker = new gm.Marker({
              position: { lat: pt.coord[0], lng: pt.coord[1] },
              title: isUrdu && pt.nameUr ? pt.nameUr : pt.name,
              map,
              icon: {
                path: gm.SymbolPath.CIRCLE,
                scale: 4.5,
                fillColor: color,
                fillOpacity: 1,
                strokeColor: '#ffffff',
                strokeWeight: 1.8
              },
              zIndex: 650
            });
            gOverlaysRef.current.push(stopMarker);
          }
        }

        if (!selectedRouteId) {
          gAllPath.forEach((p) => allBounds.extend(p));
        }
      }

      if (!selectedRouteId && activeFleet !== 'all' && !allBounds.isEmpty()) {
        map.fitBounds(allBounds, 45);
      }
      return;
    }

    // 2. Leaflet White-Canvas rendering
    const L = leafletRef.current;
    const map = mapInstanceRef.current;
    const group = layersGroupRef.current;
    if (!L || !map || !group) return;

    group.clearLayers();

    const catCounter: Record<string, number> = {};
    const boundsPoints: [number, number][] = [];
    const placedBadgeCoords: [number, number][] = [];

    for (const route of visibleRoutes) {
      const idx = catCounter[route.category] || 0;
      catCounter[route.category] = idx + 1;
      const color = getRouteColor(route, idx);
      const latlngs = getRouteLatLngs(route);
      if (latlngs.length < 2) continue;
      const routeBounds = L.latLngBounds(latlngs);

      const isSelected = selectedRouteId === route.id;
      const isDimmed = Boolean(selectedRouteId) && !isSelected;

      const polyline = L.polyline(latlngs, {
        color,
        weight: isSelected ? 6 : 4.2,
        opacity: isDimmed ? 0.16 : 0.9,
        lineCap: 'round',
        lineJoin: 'round'
      });

      polyline.on('mouseover', () => {
        if (!isSelected) {
          polyline.setStyle({ weight: 6.5, opacity: 1 });
          polyline.bringToFront();
        }
      });

      polyline.on('mouseout', () => {
        if (!isSelected) {
          polyline.setStyle({ weight: 4.2, opacity: isDimmed ? 0.16 : 0.9 });
        }
      });

      polyline.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        setSelectedRouteId(route.id);
        map.fitBounds(routeBounds, { padding: [55, 55], maxZoom: 14 });
      });

      polyline.bindTooltip(
        `<div style="font-weight:700;font-size:12px;">${route.code} · ${route.categoryName}</div><div style="font-size:11px;color:#5a6272;">${route.origin} → ${route.destination}</div>`,
        { sticky: true, direction: 'top', offset: [0, -6] }
      );

      polyline.addTo(group);
      if (isSelected) polyline.bringToFront();

      // Balanced zero-overlap placement: prefers 1st stop, moves to last stop if crowded
      const badgeCoord = pickBalancedBadgeCoord(latlngs, placedBadgeCoords);

      const badgeLabel =
        route.category === 'pink_bus' ? `Pink ${route.code}` : route.code;

      const iconHtml = `
        <div style="
          display:inline-flex;
          align-items:center;
          gap:4px;
          padding:2px 8px;
          border-radius:9999px;
          background:${color};
          color:#ffffff;
          font-size:10px;
          font-weight:700;
          letter-spacing:0.02em;
          white-space:nowrap;
          border:1.5px solid #ffffff;
          box-shadow:0 4px 12px rgba(15,19,26,0.32);
          opacity:${isDimmed ? '0.28' : '0.96'};
          transform:translate(-50%,-50%);
        ">${badgeLabel}</div>
      `;

      const badgeMarker = L.marker(badgeCoord, {
        icon: L.divIcon({
          className: 'bus-route-badge-marker',
          html: iconHtml,
          iconSize: [0, 0],
          iconAnchor: [0, 0]
        }),
        zIndexOffset: isSelected ? 600 : 100
      });

      badgeMarker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        setSelectedRouteId(route.id);
        map.fitBounds(routeBounds, { padding: [55, 55], maxZoom: 14 });
      });

      badgeMarker.addTo(group);

      if (isSelected) {
        const startDot = L.circleMarker(latlngs[0], {
          radius: 7,
          color: '#ffffff',
          weight: 2.5,
          fillColor: color,
          fillOpacity: 1
        });
        startDot.bindTooltip(route.origin, { direction: 'top', offset: [0, -6] });
        startDot.addTo(group);

        const endDot = L.circleMarker(latlngs[latlngs.length - 1], {
          radius: 7,
          color: '#ffffff',
          weight: 2.5,
          fillColor: color,
          fillOpacity: 1
        });
        endDot.bindTooltip(route.destination, { direction: 'top', offset: [0, -6] });
        endDot.addTo(group);

        for (const pt of route.points) {
          if (minDistToPathDeg(pt.coord, latlngs) > 0.011) continue;
          const stopDot = L.circleMarker(pt.coord, {
            radius: 4.5,
            color: '#ffffff',
            weight: 2,
            fillColor: color,
            fillOpacity: 1
          });
          const label = isUrdu && pt.nameUr ? pt.nameUr : pt.name;
          stopDot.bindTooltip(label, { direction: 'top', offset: [0, -6] });
          stopDot.addTo(group);
        }
      }

      if (!selectedRouteId) {
        boundsPoints.push(...latlngs);
      }
    }

    if (!selectedRouteId && activeFleet !== 'all' && boundsPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [45, 45], maxZoom: 13 });
    }
  }, [mapReady, engine, visibleRoutes, selectedRouteId, activeFleet, isUrdu]);

  // Draw live user location blue dot & accuracy circle on both map engines.
  // Centers ONLY on the first fix so the user can pan/zoom freely afterwards.
  useEffect(() => {
    // Clear existing user location overlays first
    for (const ov of gUserOverlaysRef.current) {
      ov.setMap?.(null);
    }
    gUserOverlaysRef.current = [];
    userLocLayerRef.current?.clearLayers();

    if (!mapReady || !userLocation) return;

    const { lat, lng, accuracy } = userLocation;

    if (engine === 'google' && gMapRef.current) {
      const win = window as GoogleMapsWindow;
      const gm = win.google?.maps;
      const map = gMapRef.current;
      if (!gm) return;

      const circle = new gm.Circle({
        center: { lat, lng },
        radius: Math.max(0, accuracy),
        strokeColor: '#0476af',
        strokeOpacity: 0.55,
        strokeWeight: 1.5,
        fillColor: '#38bdf8',
        fillOpacity: 0.18,
        clickable: false,
        zIndex: 850,
        map
      });

      const dot = new gm.Marker({
        position: { lat, lng },
        clickable: false,
        zIndex: 900,
        icon: {
          path: gm.SymbolPath.CIRCLE,
          scale: 8,
          fillColor: '#2563eb',
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 3
        },
        map
      });

      gUserOverlaysRef.current.push(circle, dot);

      if (!hasCenteredOnUserRef.current) {
        hasCenteredOnUserRef.current = true;
        map.panTo({ lat, lng });
        if ((map.getZoom?.() ?? 0) < 15) {
          map.setZoom(15);
        }
      }
      return;
    }

    const L = leafletRef.current;
    const map = mapInstanceRef.current;
    if (!L || !map) return;

    // Ensure the live-location blue dot renders ABOVE route badge markers (markerPane z-index: 600)
    // while keeping the accuracy circle subtle beneath route badges (overlayPane z-index: 400).
    let dotPane = map.getPane('userLocationDotPane');
    if (!dotPane) {
      dotPane = map.createPane('userLocationDotPane');
      dotPane.style.zIndex = '650';
      dotPane.style.pointerEvents = 'none';
    }

    if (!userLocLayerRef.current) {
      userLocLayerRef.current = L.layerGroup().addTo(map);
    }

    const circle = L.circle([lat, lng], {
      radius: Math.max(0, accuracy),
      color: '#0476af',
      weight: 1.5,
      opacity: 0.55,
      fillColor: '#38bdf8',
      fillOpacity: 0.18,
      interactive: false
    }).addTo(userLocLayerRef.current);

    L.circleMarker([lat, lng], {
      pane: 'userLocationDotPane',
      radius: 8,
      color: '#ffffff',
      weight: 3,
      fillColor: '#2563eb',
      fillOpacity: 1,
      interactive: false
    }).addTo(userLocLayerRef.current);

    circle.bringToFront();

    if (!hasCenteredOnUserRef.current) {
      hasCenteredOnUserRef.current = true;
      map.setView([lat, lng], Math.max(map.getZoom(), 15), { animate: true });
    }
  }, [mapReady, engine, userLocation]);

  function handleFleetScroll() {
    const el = fleetScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 4) {
      setFleetsAtEnd(false);
      return;
    }
    setFleetsAtEnd(Math.abs(el.scrollLeft) >= maxScroll - 8);
  }

  function handleAdvanceFleets() {
    const el = fleetScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 4) return;
    const atEnd = Math.abs(el.scrollLeft) >= maxScroll - 8;

    if (atEnd) {
      el.scrollTo({ left: 0, behavior: 'smooth' });
      return;
    }

    const step = Math.max(180, Math.round(el.clientWidth * 0.65));
    const direction = isUrdu ? -1 : 1;
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  }

  function handleResetMap() {
    setSelectedRouteId(null);
    setActiveFleet('red_bus');
    if (engine === 'google' && gMapRef.current) {
      gMapRef.current.setCenter({ lat: KARACHI_CENTER[0], lng: KARACHI_CENTER[1] });
      gMapRef.current.setZoom(KARACHI_ZOOM);
    } else if (mapInstanceRef.current) {
      mapInstanceRef.current.setView(KARACHI_CENTER, KARACHI_ZOOM, { animate: true });
    }
  }

  return (
    <section className="space-y-3 pt-0 sm:space-y-4 sm:pt-2">
      {/* Interactive Fleet Filter Pills (Mobile scroll row + pinned arrow button; wrap on tablet/desktop) */}
      <div className="relative -mx-3 sm:mx-0">
        <div
          ref={fleetScrollRef}
          onScroll={handleFleetScroll}
          className="no-scrollbar flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 pe-12 ps-3 sm:flex-wrap sm:gap-2.5 sm:overflow-visible sm:px-0 sm:pb-0"
        >
          <button
            type="button"
            onClick={() => handleSelectFleet('all')}
            className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all sm:gap-2 sm:px-4 sm:text-sm ${
              activeFleet === 'all'
                ? 'border-[#0476af] bg-[#0476af] text-white shadow-xs'
                : 'border-[#e0e5eb] bg-white text-[#0f131a] hover:border-[#0476af]/40 hover:text-[#0476af]'
            }`}
          >
            <span>{t('mapAllFleets')}</span>
            <span className={activeFleet === 'all' ? 'text-white/80' : 'text-[#5a6272]'}>
              ({countsByFleet.all})
            </span>
          </button>

          {FLEET_META.map((fleet) => {
            const isActive = activeFleet === fleet.key;
            return (
              <button
                key={fleet.key}
                type="button"
                onClick={() => handleSelectFleet(fleet.key)}
                className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all sm:gap-2 sm:px-4 sm:text-sm ${
                  isActive
                    ? `${fleet.activeBg} font-semibold shadow-xs`
                    : 'border-[#e0e5eb] bg-white text-[#0f131a] hover:border-[#0476af]/40'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: fleet.dotColor }}
                  aria-hidden="true"
                />
                <span>{tGroups(fleet.groupKey)}</span>
                <span className="text-[11px] opacity-75 sm:text-xs">
                  ({countsByFleet[fleet.key]})
                </span>
              </button>
            );
          })}
        </div>

        {/* Mobile-only right-side arrow button to scroll fleet filters without swiping */}
        <div className="pointer-events-none absolute inset-y-0 end-0 flex items-center bg-gradient-to-l from-white via-white/95 to-transparent pe-2 ps-5 pb-1 rtl:bg-gradient-to-r sm:hidden">
          <button
            type="button"
            onClick={handleAdvanceFleets}
            aria-label={fleetsAtEnd ? 'Scroll fleets back to start' : 'Show more fleets'}
            className="pointer-events-auto inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#dbe3ec] bg-white text-[#0476af] shadow-sm transition-colors hover:border-[#0476af] hover:bg-sky-50 active:scale-95"
          >
            <ChevronRight
              className={`h-4 w-4 transition-transform duration-200 rtl:rotate-180 ${
                fleetsAtEnd ? 'rotate-180 rtl:rotate-0' : ''
              }`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {/* Compact mobile-friendly route selector */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={t('mapSelectRoute')}
          value={selectedRouteId || ''}
          onChange={(e) => handleSelectRouteFromDropdown(e.target.value)}
          className="min-h-[40px] w-full rounded-full border border-[#e0e5eb] bg-white px-4 py-1.5 text-xs font-medium text-[#0f131a] shadow-2xs focus:border-[#0476af] focus:outline-none sm:w-auto sm:min-w-[260px] sm:text-sm"
        >
          <option value="">
            {t('mapSelectRoute')} ({visibleRoutes.length})
          </option>
          {visibleRoutes.map((r) => (
            <option key={r.id} value={r.id}>
              {r.code} — {r.origin} → {r.destination}
            </option>
          ))}
        </select>
      </div>

      {/* Interactive Map Container — isolate z-0 traps internal Leaflet/overlay z-indexes below Header/Drawer */}
      <div className="karachi-map-container relative isolate z-0 overflow-hidden rounded-[18px] border border-[#e0e5eb] bg-[#f8fafc] shadow-sm sm:rounded-[24px]">
        <div
          ref={mapElRef}
          className="h-[66dvh] min-h-[440px] max-h-[600px] w-full sm:h-[560px] sm:max-h-none sm:min-h-0"
          style={{ zIndex: 1 }}
        />

        {/* Floating Top-Right Reset Map Button (Brand Primary Blue #0476af) */}
        <button
          type="button"
          onClick={handleResetMap}
          className="absolute end-3 top-3 z-[400] inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#0476af] px-3 py-2 text-xs font-semibold text-white shadow-lg shadow-[#0476af]/30 transition-all hover:bg-[#03608f] sm:end-4 sm:top-4 sm:min-h-0 sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm"
        >
          <RotateCcw className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
          <span>{t('mapReset')}</span>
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

        {/* Floating Bottom Sheet (Selected Route) OR Hint Pill */}
        {selectedRoute ? (
          <div className="absolute inset-x-2.5 bottom-2.5 z-[400] rounded-2xl border border-white/15 bg-[#0f172a]/95 p-3.5 text-white shadow-2xl backdrop-blur-md sm:inset-x-auto sm:bottom-4 sm:start-4 sm:max-w-sm sm:p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#0476af] px-2.5 py-0.5 text-xs font-bold text-white">
                    <bdi dir="ltr">{selectedRoute.code}</bdi>
                  </span>
                  <span className="truncate text-xs font-medium text-white/75">
                    {selectedRoute.categoryName}
                  </span>
                </div>
                <p className="font-heading text-sm font-bold leading-snug text-white sm:text-base">
                  {selectedRoute.origin} → {selectedRoute.destination}
                </p>
                <p className="text-xs text-white/70">
                  {tRoutes('stopsCount', { count: selectedRoute.stopCount })} · PKR{' '}
                  {selectedRoute.fare.min === selectedRoute.fare.max
                    ? selectedRoute.fare.min
                    : `${selectedRoute.fare.min}–${selectedRoute.fare.max}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRouteId(null)}
                aria-label={t('mapClearSelection')}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/80 transition-colors hover:bg-white/20 hover:text-white sm:h-8 sm:w-8"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <Link
                href={`/routes/${selectedRoute.slug}`}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-[#0476af] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0588c9] sm:min-h-0 sm:px-3.5"
              >
                <span className="truncate">{t('mapViewRoute')}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 rtl:rotate-180" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={() => setSelectedRouteId(null)}
                className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white/90 transition-colors hover:bg-white/20 sm:min-h-0"
              >
                <span className="truncate">{t('mapClearSelection')}</span>
              </button>
            </div>
          </div>
        ) : (
          <div
            tabIndex={0}
            aria-label={t('mapHint')}
            className="group absolute bottom-4 start-4 z-[400] hidden h-9 cursor-default items-center overflow-hidden rounded-full border border-transparent bg-transparent px-1.5 text-xs font-medium text-white transition-all duration-300 hover:border-white/15 hover:bg-[#0f172a]/92 hover:px-3.5 hover:shadow-lg hover:backdrop-blur-md focus:border-white/15 focus:bg-[#0f172a]/92 focus:px-3.5 focus:shadow-lg focus:backdrop-blur-md sm:inline-flex"
          >
            <Info
              className="h-5 w-5 shrink-0 text-[#0476af] drop-shadow-[0_1px_2px_rgba(255,255,255,0.95)] transition-colors duration-300 group-hover:h-4 group-hover:w-4 group-hover:text-[#7dd3fc] group-hover:drop-shadow-none group-focus:h-4 group-focus:w-4 group-focus:text-[#7dd3fc] group-focus:drop-shadow-none"
              aria-hidden="true"
            />
            <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-300 group-hover:max-w-[340px] group-hover:ps-2 group-hover:opacity-100 group-focus:max-w-[340px] group-focus:ps-2 group-focus:opacity-100">
              {t('mapHint')}
            </span>
          </div>
        )}
      </div>

      {/* Opt-in Live Location & 3 Nearest Unique Stops Panel */}
      <LiveLocation routes={CORE_ROUTES} onLocationChange={handleLocationChange} />
    </section>
  );
}
