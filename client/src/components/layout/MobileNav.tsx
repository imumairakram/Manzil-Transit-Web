'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Home, Navigation, Bus, Map, Bookmark } from 'lucide-react';
import { Link, usePathname } from '@/i18n/routing';
import { getSavedItems, subscribeSaved } from '@/lib/saved';

export function MobileNav() {
  const t = useTranslations('nav');
  const pathname = usePathname();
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

  const tabs = [
    { href: '/', label: t('home'), icon: Home },
    { href: '/plan', label: t('plan'), icon: Navigation },
    { href: '/routes', label: t('routes'), icon: Bus },
    { href: '/map', label: t('mapShort'), icon: Map },
    { href: '/saved', label: t('saved'), icon: Bookmark }
  ];

  return (
    <nav
      aria-label="Mobile"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--color-border)] bg-[var(--color-surface)] md:hidden"
    >
      <div className="grid grid-cols-5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`relative flex min-h-[56px] flex-col items-center justify-center gap-1 text-xs font-medium ${
                active ? 'text-[var(--color-primary)]' : 'text-[var(--color-muted)]'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              {tab.href === '/saved' && savedCount > 0 && (
                <span className="absolute end-6 top-2 h-2 w-2 rounded-full bg-[var(--color-primary)]" />
              )}
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
