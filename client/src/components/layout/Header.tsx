'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { Bus, Bookmark, ArrowRight, Globe } from 'lucide-react';
import { Link, usePathname } from '@/i18n/routing';
import { getSavedItems, subscribeSaved } from '@/lib/saved';

export function Header() {
  const t = useTranslations('nav');
  const locale = useLocale();
  const pathname = usePathname();
  const targetLocale = locale === 'en' ? 'ur' : 'en';
  const [savedCount, setSavedCount] = useState(0);
  const [scrollZone, setScrollZone] = useState<'top' | 'hero' | 'page'>('top');

  useEffect(() => {
    const sync = () => setSavedCount(getSavedItems().length);
    const timer = setTimeout(sync, 0);
    const unsub = subscribeSaved(sync);
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, []);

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
    { href: '/', label: t('home') },
    { href: '/plan', label: t('plan') },
    { href: '/routes', label: t('routes') },
    { href: '/areas', label: t('areas') },
    { href: '/fares', label: t('fares') },
    { href: '/about', label: t('about') },
    { href: '/contact', label: t('contact') }
  ];

  // Prevents scrolled text/elements from peeking through the 12px top gap above the floating pill
  const topCapClass =
    scrollZone === 'top'
      ? 'bg-transparent'
      : scrollZone === 'hero'
        ? 'bg-[#091826]/95 backdrop-blur-md'
        : 'bg-white/95 backdrop-blur-md';

  return (
    <header
      className={`sticky top-0 z-40 px-3 pt-3 sm:px-6 ${
        isHome ? '-mb-[76px]' : 'mb-3'
      }`}
    >
      {/* Seamless top-edge mask so scrolled content never peeks above the floating pill */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-x-0 top-0 z-30 h-3 transition-colors duration-200 ${topCapClass}`}
      />

      <div className="glass-nav relative z-40 mx-auto flex h-[64px] max-w-[1440px] items-center justify-between gap-3 rounded-full px-3 sm:px-5">
        {/* Brand Logo */}
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2.5 font-heading font-bold text-[#0f131a]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0476af] text-white shadow-sm">
            <Bus className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <span className="text-base tracking-tight sm:text-lg">
            Manzil <span className="text-[#0476af]">منزل</span>
          </span>
        </Link>

        {/* Center Navigation Links */}
        <nav aria-label="Primary" className="hidden items-center gap-0.5 lg:flex">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex min-h-[40px] items-center rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#0476af]/10 text-[#0476af] font-semibold'
                    : 'text-[#0f131a]/80 hover:bg-[#0f131a]/5 hover:text-[#0f131a]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Controls: Saved + Language Switcher + Primary Pill CTA */}
        <div className="flex items-center gap-1.5 sm:gap-2">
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
            className="hidden items-center gap-2 rounded-full bg-[#0476af] py-2 pe-2.5 ps-4 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#03608f] sm:inline-flex"
          >
            <span>{t('plan')}</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20">
              <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}
