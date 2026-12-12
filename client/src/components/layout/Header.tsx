'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { Search, Bus, X, Bookmark, ArrowRight, Globe, MapPin } from 'lucide-react';
import { Link, usePathname } from '@/i18n/routing';
import { GlobalSearch } from '@/components/search/GlobalSearch';
import { getSavedItems, subscribeSaved } from '@/lib/saved';

export function Header() {
  const t = useTranslations('nav');
  const tHome = useTranslations('home');
  const tPlanner = useTranslations('planner');
  const locale = useLocale();
  const pathname = usePathname();
  const targetLocale = locale === 'en' ? 'ur' : 'en';
  const [searchOpen, setSearchOpen] = useState(false);
  const [savedCount, setSavedCount] = useState(0);

  useEffect(() => {
    const sync = () => setSavedCount(getSavedItems().length);
    const timer = setTimeout(sync, 0);
    const unsub = subscribeSaved(sync);
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, []);

  const navItems = [
    { href: '/', label: t('home') },
    { href: '/plan', label: t('plan') },
    { href: '/routes', label: t('routes') },
    { href: '/areas', label: t('areas') },
    { href: '/fares', label: t('fares') },
    { href: '/about', label: t('about') },
    { href: '/contact', label: t('contact') }
  ];

  const isHome = pathname === '/';

  return (
    <>
      {/* Top Dark Utility Bar (CloudLabWeb Style) */}
      <div className="relative z-50 bg-[#0b0e14] text-white/80 border-b border-white/10">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-2 text-xs sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-medium text-white">
              <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
              <span>PK · Karachi</span>
            </span>
            <span className="hidden text-white/30 sm:inline">|</span>
            <span className="hidden items-center gap-1.5 text-white/70 sm:inline-flex">
              <MapPin className="h-3.5 w-3.5 text-[#7dd3fc]" aria-hidden="true" />
              <span>Peoples Bus · EV · Pink Bus · BRT</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/fares"
              className="hidden text-white/70 transition-colors hover:text-white md:inline"
            >
              {t('fares')}
            </Link>
            <span className="hidden text-white/30 md:inline">|</span>
            <Link
              href={pathname}
              locale={targetLocale}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 font-semibold text-white transition-colors hover:bg-white/15"
            >
              <Globe className="h-3 w-3 text-[#7dd3fc]" aria-hidden="true" />
              <span>{t('switchLang')}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Floating Frosted Glass Pill Navbar */}
      <header
        className={`sticky top-3 z-40 px-3 sm:px-6 ${
          isHome ? '-mb-[82px]' : 'mb-2 mt-3'
        }`}
      >
        <div className="glass-nav mx-auto flex h-[64px] max-w-[1440px] items-center justify-between gap-3 rounded-full px-3 sm:px-5">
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

          {/* Right Controls + Primary Pill CTA */}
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

            <button
              type="button"
              aria-label={t('searchLabel')}
              onClick={() => setSearchOpen((prev) => !prev)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e0e5eb] bg-white/80 text-[#0f131a] transition-colors hover:border-[#0476af]/40 hover:text-[#0476af]"
            >
              {searchOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Search className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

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

        {/* Expandable Frosted Search Bar */}
        {searchOpen && (
          <div className="glass-nav mx-auto mt-2 max-w-3xl rounded-3xl p-3">
            <div className="flex items-center gap-2">
              <GlobalSearch
                placeholder={tHome('searchPlaceholder')}
                onNavigate={() => setSearchOpen(false)}
              />
              <button
                type="button"
                aria-label={tPlanner('closeSearch')}
                onClick={() => setSearchOpen(false)}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e0e5eb] bg-white text-[#0f131a] hover:bg-slate-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </header>
    </>
  );
}
