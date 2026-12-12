import React from 'react';
import {
  Plus_Jakarta_Sans,
  Manrope,
  JetBrains_Mono,
  Noto_Nastaliq_Urdu,
  Noto_Naskh_Arabic
} from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { MobileNav } from '@/components/layout/MobileNav';
import '../globals.css';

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

const notoNastaliq = Noto_Nastaliq_Urdu({
  subsets: ['arabic'],
  weight: ['400', '700'],
  display: 'swap',
  variable: '--font-urdu'
});

const notoNaskh = Noto_Naskh_Arabic({
  subsets: ['arabic'],
  weight: ['400', '600'],
  display: 'swap',
  variable: '--font-arabic'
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
  const messages = await getMessages();
  const isUrdu = locale === 'ur';

  return (
    <html
      lang={locale}
      dir={isUrdu ? 'rtl' : 'ltr'}
      className={`${plusJakarta.variable} ${manrope.variable} ${jetbrainsMono.variable} ${notoNastaliq.variable} ${notoNaskh.variable}`}
      suppressHydrationWarning
    >
      <body
        className="flex min-h-screen flex-col antialiased"
        style={{
          fontFamily: isUrdu
            ? 'var(--font-urdu), var(--font-arabic), sans-serif'
            : 'var(--font-manrope), var(--font-jakarta), system-ui, sans-serif'
        }}
        suppressHydrationWarning
      >
        <NextIntlClientProvider messages={messages}>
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
          <MobileNav />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
