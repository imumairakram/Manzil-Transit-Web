import React from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';
import { siteConfig } from '@/lib/site';

export function Footer() {
  const t = useTranslations('footer');
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-[var(--color-border)] bg-[var(--color-surface)] pb-20 md:pb-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-[var(--color-muted)] md:flex-row md:items-center md:justify-between">
        <div className="space-y-1">
          <p className="font-medium text-[var(--color-text)]">{t('disclaimer')}</p>
          <div className="flex flex-wrap gap-4 text-xs">
            <Link href="/privacy" className="hover:underline">
              {t('privacy')}
            </Link>
            <Link href="/disclaimer" className="hover:underline">
              {t('disclaimerLink')}
            </Link>
            <a href={siteConfig.reportIssueUrl} className="hover:underline">
              {t('reportIssue')}
            </a>
          </div>
        </div>
        <p>{t('copyright', { year })}</p>
      </div>
    </footer>
  );
}
