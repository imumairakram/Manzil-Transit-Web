'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Home, Navigation, Bus, Bookmark } from 'lucide-react';
import { Link, usePathname } from '@/i18n/routing';

export function MobileNav() {
  const t = useTranslations('nav');
  const pathname = usePathname();

  const tabs = [
    { href: '/', label: t('home'), icon: Home },
    { href: '/plan', label: t('plan'), icon: Navigation },
    { href: '/routes', label: t('routes'), icon: Bus },
    { href: '/saved', label: t('saved'), icon: Bookmark }
  ];

  return (
    <nav
      aria-label="Mobile"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--color-border)] bg-[var(--color-surface)] md:hidden"
    >
      <div className="grid grid-cols-4">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-1 text-xs font-medium ${
                active ? 'text-[var(--color-primary)]' : 'text-[var(--color-muted)]'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
