import React from 'react';
import { useTranslations } from 'next-intl';

export function Footer() {
  const t = useTranslations('footer');
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-[var(--color-border)] bg-[var(--color-surface)] pb-20 md:pb-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-sm text-[var(--color-muted)] md:flex-row md:items-center md:justify-between">
        <p className="font-medium text-[var(--color-text)]">{t('disclaimer')}</p>
        <p>{t('copyright', { year })}</p>
      </div>
    </footer>
  );
}
