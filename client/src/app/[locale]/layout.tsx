import React from 'react';
import type { Metadata, Viewport } from 'next';
import {
  Plus_Jakarta_Sans,
  Manrope,
  JetBrains_Mono,
  Noto_Sans_Arabic
} from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { Header } from '@/components/layout/Header';
import { BottomNav } from '@/components/layout/BottomNav';
import { Footer } from '@/components/layout/Footer';
import { ScrollToTop } from '@/components/layout/ScrollToTop';
import { PagePreloader } from '@/components/layout/PagePreloader';
import { OfflineBanner } from '@/components/pwa/OfflineBanner';
import '../globals.css';

export const viewport: Viewport = {
  themeColor: '#0476af'
};

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const safeLocale = routing.locales.includes(locale as 'en' | 'ur') ? locale : 'en';
  const t = await getTranslations({ locale: safeLocale, namespace: 'home' });
  const title = `Manzil منزل — ${t('heroTitle')}`;
  const description = t('heroSubtitle');

  return {
    title,
    description,
    manifest: '/manifest.webmanifest',
    openGraph: {
      title,
      description,
      siteName: 'Manzil منزل',
      locale: safeLocale === 'ur' ? 'ur_PK' : 'en_PK',
      type: 'website'
    },
    appleWebApp: {
      capable: true,
      title: 'Manzil',
      statusBarStyle: 'default'
    }
  };
}

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
  variable: '--font-jakarta'
});

const manrope = Manrope({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-manrope'
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
  variable: '--font-mono'
});

const notoSansArabic = Noto_Sans_Arabic({
  subsets: ['arabic'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
  variable: '--font-urdu'
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as 'en' | 'ur')) {
    notFound();
  }

  setRequestLocale(locale);
  const [messages, tBrand] = await Promise.all([
    getMessages(),
    getTranslations({ locale, namespace: 'brand' })
  ]);
  const isUrdu = locale === 'ur';

  return (
    <html
      lang={locale}
      dir={isUrdu ? 'rtl' : 'ltr'}
      className={`${plusJakarta.variable} ${manrope.variable} ${jetbrainsMono.variable} ${notoSansArabic.variable}`}
      suppressHydrationWarning
    >
      <body
        className="flex min-h-screen flex-col overflow-x-clip antialiased"
        style={{
          fontFamily: isUrdu
            ? 'var(--font-urdu), var(--font-manrope), system-ui, sans-serif'
            : 'var(--font-manrope), var(--font-jakarta), var(--font-urdu), system-ui, sans-serif'
        }}
        suppressHydrationWarning
      >
        <PagePreloader label={tBrand('preloaderLabel')} />
        <NextIntlClientProvider messages={messages}>
          <ScrollToTop />
          <OfflineBanner />
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-[var(--color-primary)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
          >
            {messages?.static?.skipToContent || 'Skip to main content'}
          </a>
          <Header />
          <main id="main-content" className="flex-1">
            {children}
          </main>
          <Footer />
          <BottomNav />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
