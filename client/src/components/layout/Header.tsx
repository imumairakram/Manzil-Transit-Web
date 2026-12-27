'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import {
  ArrowRight,
  Bookmark,
  Bus,
  Globe,
  Home,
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

export function Header() {
  const t = useTranslations('nav');
  const locale = useLocale();
  const pathname = usePathname();
  const targetLocale = locale === 'en' ? 'ur' : 'en';
  const [savedCount, setSavedCount] = useState(0);
  const [scrollZone, setScrollZone] = useState<'top' | 'hero' | 'page'>('top');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const sync = () => setSavedCount(getSavedItems().length);
    const timer = setTimeout(sync, 0);
    const unsub = subscribeSaved(sync);
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, []);

  // Auto-close mobile drawer whenever route changes
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  // Close drawer on Escape & lock body scroll when open
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  const isHome = pathname === '/';

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      if (y <= 8) {
        setScrollZone('top');
      } else if (isHome && y < 480) {
        setScrollZone('hero');
      } else {
        setScrollZone('page');
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isHome]);

  const navItems = [
    { href: '/', label: t('home'), icon: Home },
    { href: '/plan', label: t('plan'), icon: Navigation },
    { href: '/routes', label: t('routes'), icon: Bus },
    { href: '/areas', label: t('areas'), icon: MapPin },
    { href: '/about', label: t('about'), icon: Info },
    { href: '/contact', label: t('contact'), icon: Mail }
  ];

  const drawerExtraItems = [
    { href: '/fares', label: t('fares'), icon: Ticket },
    { href: '/saved', label: t('saved'), icon: Bookmark }
  ];

  // Prevents scrolled text/elements from peeking through the 12px top gap above the floating pill
  const topCapClass =
    scrollZone === 'top' ? 'bg-[#f7f9fc]' : 'bg-[#f7f9fc]/95 backdrop-blur-md';

  return (
    <header
      className="sticky top-0 z-40 md:px-6 md:pb-3 md:pt-3"
      style={scrollZone === 'top' ? { backgroundColor: '#f7f9fc' } : undefined}
    >
      {/* Seamless top-edge mask for tablet/desktop floating pill */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-x-0 top-0 z-30 hidden h-3 transition-colors duration-200 md:block ${topCapClass}`}
      />

      <div className="relative z-40 mx-auto flex h-[56px] max-w-[1440px] items-center justify-between gap-2 border-b border-[#e6ebf1] bg-white/95 px-4 shadow-[0_6px_24px_-18px_rgba(15,19,26,0.16)] backdrop-blur-md md:h-[64px] md:gap-3 md:rounded-full md:border md:border-[#e0e5eb] md:bg-white/78 md:px-5 md:shadow-[0_20px_50px_-20px_rgba(15,19,26,0.18)] md:backdrop-blur-lg">
        {/* Brand Logo */}
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2 font-heading font-bold text-[#0f131a] md:gap-2.5"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0476af] text-white shadow-sm md:h-9 md:w-9">
            <Bus className="h-4 w-4 md:h-4.5 md:w-4.5" aria-hidden="true" />
          </span>
          <span className="text-[15px] tracking-tight md:text-lg">
            Manzil <span className="text-[#0476af]">منزل</span>
          </span>
        </Link>

        {/* Desktop Center Navigation Links */}
        <nav aria-label="Primary" className="hidden items-center gap-0.5 lg:flex">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex min-h-[40px] items-center rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#0476af]/10 font-semibold text-[#0476af]'
                    : 'text-[#0f131a]/80 hover:bg-[#0f131a]/5 hover:text-[#0f131a]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Desktop Right Controls */}
        <div className="hidden items-center gap-2 lg:flex">
          <Link
            href="/saved"
            aria-label={t('saved')}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e0e5eb] bg-white/80 text-[#0f131a] transition-colors hover:border-[#0476af]/40 hover:text-[#0476af]"
          >
            <Bookmark className="h-4 w-4" aria-hidden="true" />
            {savedCount > 0 && (
              <span className="absolute end-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-[#0476af] ring-2 ring-white" />
            )}
          </Link>

          <Link
            href={pathname}
            locale={targetLocale}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[#e0e5eb] bg-white/80 px-3.5 text-sm font-semibold text-[#0f131a] transition-colors hover:border-[#0476af]/40 hover:text-[#0476af]"
          >
            <Globe className="h-4 w-4 text-[#0476af]" aria-hidden="true" />
            <span>{t('switchLang')}</span>
          </Link>

          <Link
            href="/plan"
            className="inline-flex items-center gap-2 rounded-full bg-[#0476af] py-2 pe-2.5 ps-4 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#03608f]"
          >
            <span>{t('plan')}</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20">
              <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
            </span>
          </Link>
        </div>

        {/* Mobile Right Controls (Navigation lives in BottomNav on < md) */}
        <div className="flex items-center gap-2 md:hidden">
          <Link
            href="/saved"
            aria-label={t('saved')}
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#e0e5eb] bg-[#f8fafc] text-[#0f131a] transition-colors active:scale-95 hover:border-[#0476af]/40 hover:text-[#0476af]"
          >
            <Bookmark className="h-4 w-4" aria-hidden="true" />
            {savedCount > 0 && (
              <span className="absolute end-1 top-1 h-2 w-2 rounded-full bg-[#0476af] ring-2 ring-white" />
            )}
          </Link>

          <Link
            href={pathname}
            locale={targetLocale}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-3 text-xs font-semibold text-[#0f131a] transition-colors active:scale-95 hover:border-[#0476af]/40 hover:text-[#0476af]"
          >
            <Globe className="h-3.5 w-3.5 text-[#0476af]" aria-hidden="true" />
            <span>{t('switchLang')}</span>
          </Link>
        </div>

        {/* Tablet Only (768px–1023px): Clean 3-Line Hamburger Button */}
        <button
          type="button"
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileMenuOpen}
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className="hidden h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#e0e5eb] bg-white/90 text-[#0f131a] transition-colors hover:border-[#0476af]/40 hover:text-[#0476af] md:inline-flex lg:hidden"
        >
          {mobileMenuOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Mobile / Tablet Hamburger Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          {/* Backdrop */}
          <div
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-[#0a0d12]/55 backdrop-blur-xs"
          />

          {/* Floating Drawer Panel */}
          <nav
            aria-label="Mobile navigation"
            className="relative z-10 mx-3 mt-3 max-h-[calc(100dvh-24px)] overflow-y-auto rounded-[28px] border border-[#e0e5eb] bg-white p-5 shadow-2xl sm:mx-6"
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-[#e8edf3] pb-4">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex items-center gap-2.5 font-heading text-base font-bold text-[#0f131a]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0476af] text-white">
                  <Bus className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>
                  Manzil <span className="text-[#0476af]">منزل</span>
                </span>
              </Link>

              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#e0e5eb] bg-[#f8fafc] text-[#0f131a]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Primary Navigation Links */}
            <div className="mt-4 space-y-1">
              {[...navItems, ...drawerExtraItems].map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex min-h-[46px] items-center justify-between rounded-2xl px-4 py-2.5 text-sm font-semibold transition-colors ${
                      active
                        ? 'bg-[#0476af]/10 text-[#0476af]'
                        : 'text-[#0f131a] hover:bg-[#f8fafc]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-3">
                      <Icon
                        className={`h-4 w-4 ${active ? 'text-[#0476af]' : 'text-[#5a6272]'}`}
                        aria-hidden="true"
                      />
                      <span>{item.label}</span>
                    </span>
                    {item.href === '/saved' && savedCount > 0 && (
                      <span className="rounded-full bg-[#0476af] px-2 py-0.5 text-[11px] font-bold text-white">
                        {savedCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>

            {/* Drawer Footer: Language Switcher + Primary CTA */}
            <div className="mt-5 flex flex-col gap-2.5 border-t border-[#e8edf3] pt-4 sm:flex-row">
              <Link
                href={pathname}
                locale={targetLocale}
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-4 text-sm font-semibold text-[#0f131a] transition-colors hover:border-[#0476af]/40 hover:text-[#0476af]"
              >
                <Globe className="h-4 w-4 text-[#0476af]" aria-hidden="true" />
                <span>{t('switchLang')}</span>
              </Link>

              <Link
                href="/plan"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-[#0476af] px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#03608f]"
              >
                <span>{t('plan')}</span>
                <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
