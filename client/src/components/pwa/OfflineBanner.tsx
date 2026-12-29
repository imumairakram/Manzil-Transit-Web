'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { WifiOff } from 'lucide-react';

const LAST_UPDATED_STORAGE_KEY = 'raah_pwa_last_updated';

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

function getOnlineSnapshot() {
  return navigator.onLine;
}

function getServerOnlineSnapshot() {
  return true;
}

function formatLastUpdated(iso: string, locale: string): string {
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-PK', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(date);
  } catch {
    return '';
  }
}

export function OfflineBanner() {
  const t = useTranslations('pwa');
  const locale = useLocale();
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getServerOnlineSnapshot
  );

  const [lastUpdatedIso, setLastUpdatedIso] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    const handleMessage = (event: MessageEvent) => {
      const data = event.data;
      if (
        (data?.type === 'CACHE_UPDATED' || data?.type === 'CACHE_INFO') &&
        typeof data.updatedAt === 'string'
      ) {
        setLastUpdatedIso(data.updatedAt);
        try {
          window.localStorage.setItem(LAST_UPDATED_STORAGE_KEY, data.updatedAt);
        } catch {
          // ignore storage quota errors
        }
      }
    };

    navigator.serviceWorker.addEventListener('message', handleMessage);

    const requestCacheInfo = (worker?: ServiceWorker | null) => {
      Promise.resolve().then(() => {
        try {
          const stored = window.localStorage.getItem(LAST_UPDATED_STORAGE_KEY);
          if (stored) setLastUpdatedIso(stored);
        } catch {
          // ignore storage errors
        }
      });
      worker?.postMessage({ type: 'GET_CACHE_INFO' });
    };

    if (process.env.NODE_ENV === 'production') {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((registration) => {
          registration.update().catch(() => undefined);
          const worker =
            navigator.serviceWorker.controller ||
            registration.active ||
            registration.waiting ||
            registration.installing;
          requestCacheInfo(worker);
        })
        .catch(() => {
          // Keep app working normally if SW registration fails
        });
    } else {
      // Prevent stale service workers from earlier `npm start` runs from serving old JS/CSS during `next dev`.
      const hadController = Boolean(navigator.serviceWorker.controller);
      navigator.serviceWorker
        .getRegistrations()
        .then(async (registrations) => {
          if (registrations.length === 0) return;
          await Promise.allSettled(registrations.map((r) => r.unregister()));
          if (typeof window !== 'undefined' && 'caches' in window) {
            const keys = await window.caches.keys();
            await Promise.allSettled(
              keys
                .filter((k) => k.startsWith('raah-') || k.startsWith('manzil-'))
                .map((k) => window.caches.delete(k))
            );
          }
          if (hadController) {
            try {
              const reloadKey = 'raah_dev_sw_cleared';
              if (!window.sessionStorage.getItem(reloadKey)) {
                window.sessionStorage.setItem(reloadKey, '1');
                window.location.reload();
              }
            } catch {
              // Ignore sessionStorage errors
            }
          }
        })
        .catch(() => undefined);
    }

    return () => {
      navigator.serviceWorker.removeEventListener('message', handleMessage);
    };
  }, []);

  if (isOnline) return null;

  const formattedTime = lastUpdatedIso ? formatLastUpdated(lastUpdatedIso, locale) : '';

  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-[60] border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-950 shadow-2xs"
    >
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-center">
        <span className="inline-flex items-center gap-1.5 font-bold text-amber-900">
          <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t('offlineBanner')}</span>
        </span>
        {formattedTime && (
          <span className="text-amber-800/90">
            · {t('lastUpdated', { time: formattedTime })}
          </span>
        )}
      </div>
    </div>
  );
}
