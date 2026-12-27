'use client';

import React, { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Bookmark,
  Bus,
  Globe,
  Info,
  Mail,
  MapPin,
  Menu,
  Navigation,
  Ticket,
  X
} from 'lucide-react';
import { Link, usePathname } from '@/i18n/routing';
import { getSavedItems, subscribeSaved } from '@/lib/saved';

function HomeOutlineIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M3.5 10.5L12 3.5l8.5 7V19a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 19v-8.5Z" />
      <path d="M12 14.5v3" />
    </svg>
  );
}

function HomeFilledIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2.75a1.5 1.5 0 0 0-.96.35L3.3 9.54A2.25 2.25 0 0 0 2.5 11.27V19A3 3 0 0 0 5.5 22h13a3 3 0 0 0 3-3v-7.73c0-.66-.29-1.29-.8-1.73l-7.74-6.44A1.5 1.5 0 0 0 12 2.75Zm0 10.75a.9.9 0 0 1 .9.9v3.1a.9.9 0 1 1-1.8 0v-3.1a.9.9 0 0 1 .9-.9Z" />
    </svg>
  );
}

function BusFilledIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M7 2.75A3.25 3.25 0 0 0 3.75 6v9.75c0 1.38.86 2.56 2.08 3.03V20.5a1 1 0 0 0 2 0V19h8.34v1.5a1 1 0 1 0 2 0v-1.72a3.25 3.25 0 0 0 2.08-3.03V6A3.25 3.25 0 0 0 17 2.75H7ZM6 7a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7Zm2 9.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5Zm8 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5Z" />
    </svg>
  );
}

function MapPinFilledIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2.5c-4.14 0-7.5 3.26-7.5 7.28 0 4.86 5.26 9.86 6.83 11.24.38.34.96.34 1.34 0 1.57-1.38 6.83-6.38 6.83-11.24 0-4.02-3.36-7.28-7.5-7.28Zm0 10.1a2.75 2.75 0 1 1 0-5.5 2.75 2.75 0 0 1 0 5.5Z" />
    </svg>
  );
}

const MORE_PATHS = ['/saved', '/fares', '/about', '/contact', '/privacy', '/disclaimer'];

export function BottomNav() {
  const t = useTranslations('nav');
  const locale = useLocale();
  const pathname = usePathname();
  const targetLocale = locale === 'en' ? 'ur' : 'en';

  const [savedCount, setSavedCount] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    const sync = () => setSavedCount(getSavedItems().length);
    const timer = setTimeout(sync, 0);
    const unsub = subscribeSaved(sync);
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!moreOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [moreOpen]);

  const isHomeActive = pathname === '/';
  const isRoutesActive = pathname === '/routes' || pathname.startsWith('/routes/');
  const isPlanActive = pathname === '/plan' || pathname.startsWith('/plan/');
  const isAreasActive = pathname === '/areas' || pathname.startsWith('/areas/');
  const isMoreRouteActive = MORE_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
  const isMoreActive = moreOpen || isMoreRouteActive;

  const moreLinks = [
    { href: '/saved', label: t('saved'), icon: Bookmark },
    { href: '/fares', label: t('fares'), icon: Ticket },
    { href: '/about', label: t('about'), icon: Info },
    { href: '/contact', label: t('contact'), icon: Mail }
  ] as const;

  const tabBaseClass =
    'group relative flex min-h-[54px] flex-col items-center justify-center gap-1 px-1 py-1.5 transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 motion-reduce:transition-none motion-reduce:active:scale-100';

  const labelClass = (active: boolean) =>
    `max-w-full truncate text-[11px] leading-none transition-colors duration-250 ease-out motion-reduce:transition-none ${
      active ? 'font-bold text-[#0476af]' : 'font-medium text-[#4b5563]'
    }`;

  return (
    <>
      {/* Slide-up "More" Menu Sheet (Mobile only) */}
      {moreOpen && (
        <div className="fixed inset-0 z-[55] flex items-end md:hidden">
          <div
            aria-hidden="true"
            onClick={() => setMoreOpen(false)}
            className="fixed inset-0 bg-[#0a0d12]/45 backdrop-blur-xs transition-opacity duration-200"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('more')}
            className="relative z-10 w-full rounded-t-[28px] border-t border-[#e6ebf1] bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-18px_48px_-16px_rgba(15,19,26,0.28)]"
          >
            <div
              aria-hidden="true"
              className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#dbe3ec]"
            />

            <div className="mb-3 flex items-center justify-between border-b border-[#e8edf3] pb-3">
              <span className="font-heading text-base font-bold text-[#0f131a]">
                {t('more')}
              </span>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setMoreOpen(false)}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#e0e5eb] bg-[#f8fafc] text-[#0f131a] transition-colors hover:border-[#0476af]/40"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-1">
              {moreLinks.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMoreOpen(false)}
                    className={`flex min-h-[48px] items-center justify-between rounded-2xl px-4 py-2.5 text-sm font-semibold transition-colors ${
                      active
                        ? 'bg-[#e8f5fd] text-[#0476af]'
                        : 'text-[#0f131a] hover:bg-[#f8fafc]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-3">
                      <Icon
                        className={`h-4.5 w-4.5 ${
                          active ? 'text-[#0476af]' : 'text-[#5a6272]'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{item.label}</span>
                    </span>
                    {item.href === '/saved' && savedCount > 0 && (
                      <span className="rounded-full bg-[#0476af] px-2 py-0.5 text-[11px] font-bold text-white">
                        {savedCount > 99 ? '99+' : savedCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>

            <div className="mt-3 border-t border-[#e8edf3] pt-3">
              <Link
                href={pathname}
                locale={targetLocale}
                onClick={() => setMoreOpen(false)}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-4 text-sm font-semibold text-[#0f131a] transition-colors hover:border-[#0476af]/40 hover:text-[#0476af]"
              >
                <Globe className="h-4 w-4 text-[#0476af]" aria-hidden="true" />
                <span>{t('switchLang')}</span>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Edge-to-edge Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed inset-x-0 bottom-0 z-[29] border-t border-[#e6ebf1] bg-white pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1 shadow-[0_-8px_28px_-16px_rgba(15,19,26,0.14)] md:hidden"
      >
        <div className="mx-auto grid max-w-[480px] grid-cols-5 items-end px-1">
          {/* 1. Home */}
          <Link
            href="/"
            aria-current={isHomeActive ? 'page' : undefined}
            onClick={() => setMoreOpen(false)}
            className={tabBaseClass}
          >
            <span
              className={`inline-flex h-6 w-6 items-center justify-center transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isHomeActive
                  ? '-translate-y-0.5 scale-110 text-[#0476af]'
                  : 'text-[#4b5563] group-hover:text-[#0476af]'
              }`}
            >
              {isHomeActive ? (
                <HomeFilledIcon className="h-[22px] w-[22px]" />
              ) : (
                <HomeOutlineIcon className="h-[22px] w-[22px]" />
              )}
            </span>
            <span className={labelClass(isHomeActive)}>{t('home')}</span>
          </Link>

          {/* 2. Routes */}
          <Link
            href="/routes"
            aria-current={isRoutesActive ? 'page' : undefined}
            onClick={() => setMoreOpen(false)}
            className={tabBaseClass}
          >
            <span
              className={`inline-flex h-6 w-6 items-center justify-center transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isRoutesActive
                  ? '-translate-y-0.5 scale-110 text-[#0476af]'
                  : 'text-[#4b5563] group-hover:text-[#0476af]'
              }`}
            >
              {isRoutesActive ? (
                <BusFilledIcon className="h-[22px] w-[22px]" />
              ) : (
                <Bus className="h-[22px] w-[22px] stroke-[1.75]" aria-hidden="true" />
              )}
            </span>
            <span className={labelClass(isRoutesActive)}>{t('routes')}</span>
          </Link>

          {/* 3. Plan Trip (Centered & raised above the bar like reference) */}
          <div className="flex items-start justify-center pb-1">
            <Link
              href="/plan"
              aria-label={t('plan')}
              aria-current={isPlanActive ? 'page' : undefined}
              onClick={() => setMoreOpen(false)}
              className={`group -mt-7 flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-full border-[5px] border-white bg-[#0476af] text-white transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 motion-reduce:transition-none motion-reduce:active:scale-100 ${
                isPlanActive
                  ? 'scale-105 shadow-[0_10px_24px_-6px_rgba(4,118,175,0.68)]'
                  : 'shadow-[0_8px_20px_-6px_rgba(4,118,175,0.52)] hover:bg-[#03608f] hover:scale-[1.03]'
              }`}
            >
              <Navigation
                className={`h-[23px] w-[23px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                  isPlanActive
                    ? 'rotate-12 scale-105 fill-white/95 stroke-white stroke-[1.75]'
                    : 'stroke-[2] group-hover:rotate-6'
                }`}
                aria-hidden="true"
              />
            </Link>
          </div>

          {/* 4. Areas */}
          <Link
            href="/areas"
            aria-current={isAreasActive ? 'page' : undefined}
            onClick={() => setMoreOpen(false)}
            className={tabBaseClass}
          >
            <span
              className={`inline-flex h-6 w-6 items-center justify-center transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isAreasActive
                  ? '-translate-y-0.5 scale-110 text-[#0476af]'
                  : 'text-[#4b5563] group-hover:text-[#0476af]'
              }`}
            >
              {isAreasActive ? (
                <MapPinFilledIcon className="h-[22px] w-[22px]" />
              ) : (
                <MapPin className="h-[22px] w-[22px] stroke-[1.75]" aria-hidden="true" />
              )}
            </span>
            <span className={labelClass(isAreasActive)}>{t('areas')}</span>
          </Link>

          {/* 5. More (3 horizontal lines) */}
          <button
            type="button"
            aria-expanded={moreOpen}
            aria-label={t('more')}
            onClick={() => setMoreOpen((prev) => !prev)}
            className={`${tabBaseClass} cursor-pointer`}
          >
            <span
              className={`relative inline-flex h-6 w-6 items-center justify-center transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isMoreActive
                  ? '-translate-y-0.5 scale-110 text-[#0476af]'
                  : 'text-[#4b5563] group-hover:text-[#0476af]'
              }`}
            >
              <Menu
                className={`h-[22px] w-[22px] transition-transform duration-300 motion-reduce:transition-none ${
                  isMoreActive ? 'stroke-[2.4]' : 'stroke-[1.75]'
                } ${moreOpen ? 'rotate-90' : ''}`}
                aria-hidden="true"
              />
              {savedCount > 0 && !moreOpen && (
                <span
                  aria-hidden="true"
                  className="absolute -end-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#0476af] ring-2 ring-white"
                />
              )}
            </span>
            <span className={labelClass(isMoreActive)}>{t('more')}</span>
          </button>
        </div>
      </nav>
    </>
  );
}
