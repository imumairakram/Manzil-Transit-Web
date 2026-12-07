'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { Search, Bus, X, Bookmark } from 'lucide-react';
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

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2 font-bold text-[var(--color-primary)]"
        >
          <Bus className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span className="text-lg tracking-tight">Manzil منزل</span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex min-h-[44px] items-center rounded-[12px] px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-teal-50 text-[var(--color-primary)]'
                    : 'text-[var(--color-muted)] hover:bg-slate-100 hover:text-[var(--color-text)]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/saved"
            aria-label={t('saved')}
            className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[12px] border border-[var(--color-border)] text-[var(--color-text)] hover:bg-slate-100"
          >
            <Bookmark className="h-5 w-5" aria-hidden="true" />
            {savedCount > 0 && (
              <span className="absolute end-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-[var(--color-primary)]" />
            )}
          </Link>
          <button
            type="button"
            aria-label={t('searchLabel')}
            onClick={() => setSearchOpen((prev) => !prev)}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[12px] border border-[var(--color-border)] text-[var(--color-text)] hover:bg-slate-100"
          >
            <Search className="h-5 w-5" aria-hidden="true" />
          </button>
          <Link
            href={pathname}
            locale={targetLocale}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-sm font-semibold text-[var(--color-primary)] hover:bg-teal-50"
          >
            {t('switchLang')}
          </Link>
        </div>
      </div>

      {searchOpen && (
        <div className="border-t border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3">
          <div className="mx-auto flex max-w-3xl items-center gap-2">
            <GlobalSearch
              placeholder={tHome('searchPlaceholder')}
              onNavigate={() => setSearchOpen(false)}
            />
            <button
              type="button"
              aria-label={tPlanner('closeSearch')}
              onClick={() => setSearchOpen(false)}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[12px] border border-[var(--color-border)] hover:bg-slate-100"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
