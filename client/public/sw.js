/* RaaH Karachi Transit — Custom Zero-Dependency Service Worker */
const CACHE_VERSION = 'v2';
const SHELL_CACHE = `raah-shell-${CACHE_VERSION}`;
const STATIC_CACHE = `raah-static-${CACHE_VERSION}`;
const PAGES_CACHE = `raah-pages-${CACHE_VERSION}`;
const API_CACHE = `raah-api-${CACHE_VERSION}`;
const ACTIVE_CACHES = new Set([SHELL_CACHE, STATIC_CACHE, PAGES_CACHE, API_CACHE]);

const PRECACHE_URLS = [
  '/',
  '/ur',
  '/offline',
  '/ur/offline',
  '/saved',
  '/ur/saved',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
];

const LAST_UPDATED_META_KEY = '/__raah_meta__/last-updated';

const MAP_TILE_HOSTS = [
  'tile.openstreetmap.org',
  'openstreetmap.org',
  'maps.googleapis.com',
  'maps.gstatic.com',
  'basemaps.cartocdn.com',
  'arcgisonline.com'
];

// Only GET transit directory endpoints are cached (never POST, /api/waitlist, /api/contact, /parse-query).
const TRANSIT_API_RE = /^\/api\/v1\/(routes|stops|categories)(\/[^/?#]+)?$/;

function isMapTileHost(hostname) {
  return MAP_TILE_HOSTS.some((h) => hostname === h || hostname.endsWith(`.${h}`));
}

function isStaticAsset(url) {
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith('/_next/static/')) return true;
  if (url.pathname.startsWith('/icons/')) return true;
  if (url.pathname === '/manifest.webmanifest' || url.pathname === '/icon.svg' || url.pathname === '/apple-icon.png') {
    return true;
  }
  // Cache small static images, never large video files
  if (url.pathname.startsWith('/assets/') && !/\.(mp4|webm)$/i.test(url.pathname)) {
    return true;
  }
  return false;
}

function isNeverCachePath(pathname) {
  return (
    pathname.startsWith('/api/waitlist') ||
    pathname.startsWith('/api/contact') ||
    pathname.startsWith('/api/v1/parse-query')
  );
}

async function saveLastUpdatedTimestamp(iso) {
  try {
    const cache = await caches.open(API_CACHE);
    await cache.put(
      LAST_UPDATED_META_KEY,
      new Response(JSON.stringify({ updatedAt: iso }), {
        headers: { 'Content-Type': 'application/json' }
      })
    );
  } catch {
    // Ignore storage quota issues
  }
  try {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: false });
    for (const client of clients) {
      client.postMessage({ type: 'CACHE_UPDATED', updatedAt: iso });
    }
  } catch {
    // Ignore messaging errors
  }
}

async function readLastUpdatedTimestamp() {
  try {
    const cache = await caches.open(API_CACHE);
    const meta = await cache.match(LAST_UPDATED_META_KEY);
    if (!meta) return null;
    const json = await meta.json();
    return json && typeof json.updatedAt === 'string' ? json.updatedAt : null;
  } catch {
    return null;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(async (cache) => {
      await Promise.allSettled(
        PRECACHE_URLS.map(async (url) => {
          const res = await fetch(url, { cache: 'reload' });
          if (res.ok) {
            await cache.put(url, res);
          }
        })
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                (key.startsWith('raah-') || key.startsWith('manzil-')) &&
                !ACTIVE_CACHES.has(key)
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (event.data?.type === 'GET_CACHE_INFO') {
    event.waitUntil(
      readLastUpdatedTimestamp().then((updatedAt) => {
        if (event.source && event.source.postMessage) {
          event.source.postMessage({ type: 'CACHE_INFO', updatedAt, version: CACHE_VERSION });
        }
      })
    );
  }
});

async function networkFirstApi(request) {
  const cache = await caches.open(API_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok && response.status === 200) {
      const nowIso = new Date().toISOString();
      await cache.put(request, response.clone());
      await saveLastUpdatedTimestamp(nowIso);
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    return new Response(
      JSON.stringify({ error: { code: 'OFFLINE', message: 'Offline and no cached data available.' } }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }
}

async function networkFirstPage(request, url) {
  const pagesCache = await caches.open(PAGES_CACHE);
  const shellCache = await caches.open(SHELL_CACHE);

  try {
    const response = await fetch(request);
    if (response && response.ok && response.status === 200) {
      await pagesCache.put(request, response.clone());
      await saveLastUpdatedTimestamp(new Date().toISOString());
    }
    return response;
  } catch {
    const cachedExact = (await pagesCache.match(request)) || (await shellCache.match(request));
    if (cachedExact) return cachedExact;

    // Fallback by pathname (e.g. /en/saved or /ur/saved visited without query)
    const cachedPath =
      (await pagesCache.match(url.pathname)) || (await shellCache.match(url.pathname));
    if (cachedPath) return cachedPath;

    // Locale-aware offline fallback page (localePrefix: 'as-needed' -> English at /offline, Urdu at /ur/offline)
    const isUrdu = url.pathname === '/ur' || url.pathname.startsWith('/ur/');
    const fallbackUrl = isUrdu ? '/ur/offline' : '/offline';
    const offlinePage = (await shellCache.match(fallbackUrl)) || (await pagesCache.match(fallbackUrl));
    if (offlinePage) return offlinePage;

    return new Response('You are offline.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}

async function networkFirstStatic(request, isLocalHost) {
  const cache = await caches.open(STATIC_CACHE);
  try {
    const response = isLocalHost
      ? await fetch(request, { cache: 'no-store' })
      : await fetch(request);
    if (response && response.ok && response.status === 200) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw new Error('Offline and static asset not cached.');
  }
}

async function cacheFirstStatic(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response && response.ok && response.status === 200) {
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (isMapTileHost(url.hostname)) return;
  if (isNeverCachePath(url.pathname)) return;

  // Transit GET APIs (same-origin OR external Express API origin): network-first with cache fallback
  if (TRANSIT_API_RE.test(url.pathname)) {
    event.respondWith(networkFirstApi(request));
    return;
  }

  // Only handle same-origin pages & static assets below
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstPage(request, url));
    return;
  }

  if (isStaticAsset(url)) {
    if (url.pathname.startsWith('/_next/static/')) {
      const isLocalHost = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
      event.respondWith(networkFirstStatic(request, isLocalHost));
    } else {
      event.respondWith(cacheFirstStatic(request));
    }
  }
});
