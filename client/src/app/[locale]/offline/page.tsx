import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Bookmark, Home, WifiOff } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { RetryButton } from '@/components/pwa/RetryButton';

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pwa' });
  return {
    title: `${t('offlineTitle')} — Manzil منزل`,
    robots: { index: false, follow: false }
  };
}

export default async function OfflinePage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pwa');

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-[600px] items-center justify-center px-4 py-12 sm:px-6">
      <div className="card-clean w-full space-y-6 p-6 text-center sm:p-10">
        <span className="mx-auto inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/80">
          <WifiOff className="h-8 w-8" aria-hidden="true" />
        </span>

        <div className="space-y-2">
          <h1 className="font-heading text-2xl font-bold text-[#0f131a] sm:text-3xl">
            {t('offlineTitle')}
          </h1>
          <p className="mx-auto max-w-md text-sm leading-relaxed text-[#5a6272] sm:text-base">
            {t('offlineSubtitle')}
          </p>
        </div>

        <div className="flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <RetryButton label={t('retry')} />

          <Link
            href="/saved"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-[#0476af]/30 bg-sky-50/70 px-5 py-2.5 text-sm font-semibold text-[#0476af] transition-colors hover:border-[#0476af] hover:bg-[#0476af] hover:text-white sm:w-auto"
          >
            <Bookmark className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('goSaved')}</span>
          </Link>

          <Link
            href="/"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-[#e0e5eb] bg-white px-5 py-2.5 text-sm font-semibold text-[#0f131a] transition-colors hover:border-[#0476af]/50 hover:text-[#0476af] sm:w-auto"
          >
            <Home className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('goHome')}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
