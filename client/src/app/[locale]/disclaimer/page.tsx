import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  Compass,
  Info,
  Mail,
  Map,
  Route,
  Scale,
  ShieldCheck,
  Ticket
} from 'lucide-react';
import { Link } from '@/i18n/routing';
import { siteConfig } from '@/lib/site';

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const t = await getTranslations({ locale, namespace: 'static' });
  return {
    title: `${t('disclaimerTitle')} — Manzil منزل`,
    description: t('disclaimerBody'),
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/disclaimer` : `${siteUrl}/disclaimer`,
      languages: { en: `${siteUrl}/disclaimer`, ur: `${siteUrl}/ur/disclaimer` }
    }
  };
}

export default async function DisclaimerPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [tStatic, t] = await Promise.all([
    getTranslations('static'),
    getTranslations('legal')
  ]);

  const summaryCards = [
    {
      title: t('disclaimerSum1Title'),
      desc: t('disclaimerSum1Desc'),
      Icon: Compass,
      iconBg: 'bg-sky-50 text-[#0476af]',
      wash: 'radial-gradient(240px 160px at 100% 0%, rgba(4, 118, 175, 0.12), transparent 72%)'
    },
    {
      title: t('disclaimerSum2Title'),
      desc: t('disclaimerSum2Desc'),
      Icon: Ticket,
      iconBg: 'bg-amber-50 text-amber-600',
      wash: 'radial-gradient(240px 160px at 100% 0%, rgba(217, 119, 6, 0.13), transparent 72%)'
    },
    {
      title: t('disclaimerSum3Title'),
      desc: t('disclaimerSum3Desc'),
      Icon: AlertTriangle,
      iconBg: 'bg-emerald-50 text-emerald-600',
      wash: 'radial-gradient(240px 160px at 100% 0%, rgba(16, 185, 129, 0.12), transparent 72%)'
    }
  ];

  const clauses = [
    {
      id: 'informational-purpose',
      num: '01',
      title: t('disc1Title'),
      body: t('disc1Body'),
      Icon: Info,
      iconBg: 'bg-sky-50 text-[#0476af]'
    },
    {
      id: 'no-official-affiliation',
      num: '02',
      title: t('disc2Title'),
      body: t('disc2Body'),
      Icon: Building2,
      iconBg: 'bg-indigo-50 text-indigo-600'
    },
    {
      id: 'routes-and-diversions',
      num: '03',
      title: t('disc3Title'),
      body: t('disc3Body'),
      Icon: Route,
      iconBg: 'bg-amber-50 text-amber-600'
    },
    {
      id: 'estimated-fares',
      num: '04',
      title: t('disc4Title'),
      body: t('disc4Body'),
      Icon: Ticket,
      iconBg: 'bg-emerald-50 text-emerald-600'
    },
    {
      id: 'interactive-map-data',
      num: '05',
      title: t('disc5Title'),
      body: t('disc5Body'),
      Icon: Map,
      iconBg: 'bg-sky-50 text-[#0476af]'
    },
    {
      id: 'liability-and-corrections',
      num: '06',
      title: t('disc6Title'),
      body: t('disc6Body'),
      Icon: Scale,
      iconBg: 'bg-slate-100 text-slate-700'
    }
  ];

  return (
    <div className="mx-auto max-w-[1280px] space-y-8 px-4 py-5 sm:px-6 md:space-y-12 md:py-8 lg:px-8">
      {/* =====================================================================
          SECTION 1: MOBILE-ONLY COMPACT TITLE + DESKTOP DARK HERO BANNER
         ===================================================================== */}
      <div className="space-y-2 px-1 md:hidden">
        <p className="font-mono-eyebrow inline-flex items-center gap-1.5 text-[11px] text-[#0476af]">
          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
          <span>{t('disclaimerEyebrow')}</span>
        </p>
        <h2 className="font-jakarta text-2xl font-bold tracking-tight text-[#0f131a]">
          {tStatic('disclaimerTitle')}
        </h2>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-3 py-1 text-[11px] font-semibold text-[#5a6272]">
          <Calendar className="h-3 w-3 text-[#0476af]" aria-hidden="true" />
          <span>{t('lastUpdated')}</span>
        </span>
      </div>

      <section
        className="relative hidden overflow-hidden rounded-[32px] border border-white/10 px-12 py-14 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.45)] md:block lg:px-16"
        style={{
          background:
            'radial-gradient(640px 440px at 92% 14%, rgba(4, 118, 175, 0.50), rgba(4, 118, 175, 0.14) 50%, transparent 74%), radial-gradient(460px 320px at 12% 95%, rgba(217, 119, 6, 0.22), transparent 65%), #0a0d12'
        }}
      >
        <div
          aria-hidden="true"
          dir="ltr"
          className="font-heading text-stroke-dark pointer-events-none absolute end-10 top-8 hidden select-none pe-4 text-[78px] font-black italic leading-none opacity-40 lg:block xl:text-[96px]"
        >
          Disclaimer
        </div>

        <div className="relative z-10 max-w-2xl space-y-4">
          <p className="font-mono-eyebrow inline-flex items-center gap-2 text-[#38bdf8]">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('disclaimerEyebrow')}</span>
          </p>

          <h1 className="font-jakarta text-3xl font-bold leading-[1.12] tracking-tight sm:text-4xl lg:text-[42px]">
            <span className="block text-white">{t('disclaimerHeroLine1')}</span>
            <span className="block text-[#7dd3fc]">{t('disclaimerHeroLine2')}</span>
          </h1>

          <p className="max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
            {t('disclaimerHeroSub')}
          </p>

          <div className="pt-1">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md">
              <Calendar className="h-3.5 w-3.5 text-[#7dd3fc]" aria-hidden="true" />
              <span>{t('lastUpdated')}</span>
            </span>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: AT-A-GLANCE SUMMARY STRIP (3-CARD BENTO)
         ===================================================================== */}
      <section className="grid gap-4 md:grid-cols-3">
        {summaryCards.map(({ title, desc, Icon, iconBg, wash }) => (
          <div
            key={title}
            style={{ backgroundImage: wash }}
            className="card-clean flex flex-col gap-3 p-5 sm:p-6"
          >
            <span
              className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${iconBg}`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="font-heading text-base font-bold text-[#0f131a] sm:text-lg">
              {title}
            </h3>
            <p className="text-sm leading-relaxed text-[#5a6272]">{desc}</p>
          </div>
        ))}
      </section>

      {/* =====================================================================
          SECTION 3: 2-COLUMN EDITORIAL LEGAL READER (STICKY TOC + CLAUSES)
         ===================================================================== */}
      <section className="grid gap-8 lg:grid-cols-12 lg:items-start">
        {/* Left Sticky Table of Contents & Quick Help (Desktop) */}
        <aside className="hidden space-y-5 lg:sticky lg:top-24 lg:col-span-4 lg:block">
          <div className="card-clean p-6">
            <p className="font-mono-eyebrow text-[11px] font-bold tracking-[0.14em] text-[#0476af]">
              {t('tocTitle')}
            </p>
            <nav aria-label={t('tocTitle')} className="mt-4 space-y-1">
              {clauses.map((clause) => (
                <a
                  key={clause.id}
                  href={`#${clause.id}`}
                  className="group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-[#5a6272] transition-colors hover:bg-sky-50/70 hover:text-[#0476af]"
                >
                  <span className="font-mono text-xs font-bold text-[#0476af]/70 group-hover:text-[#0476af]">
                    {clause.num}
                  </span>
                  <span className="truncate">{clause.title}</span>
                </a>
              ))}
            </nav>
          </div>

          {/* Dark Compact Help Card */}
          <div
            className="relative overflow-hidden rounded-[24px] border border-white/10 p-6 text-white shadow-sm"
            style={{
              background:
                'radial-gradient(280px 200px at 96% 8%, rgba(4, 118, 175, 0.45), transparent 72%), #0b0f17'
            }}
          >
            <div className="space-y-3">
              <h3 className="font-heading text-lg font-bold text-white">{t('needHelpTitle')}</h3>
              <p className="text-xs leading-relaxed text-white/75">{t('needHelpDesc')}</p>
              {siteConfig.contactEmail && (
                <a
                  href={siteConfig.contactGmailUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7dd3fc] hover:underline"
                >
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{siteConfig.contactEmail}</span>
                </a>
              )}
              <div>
                <Link
                  href="/contact"
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#0476af] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0588c9]"
                >
                  <span>{t('contactCta')}</span>
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </aside>

        {/* Right Structured Numbered Clauses */}
        <div className="space-y-4 lg:col-span-8">
          {clauses.map(({ id, num, title, body, Icon, iconBg }) => (
            <article
              key={id}
              id={id}
              className="card-clean scroll-mt-28 p-5 sm:p-7"
            >
              <div className="flex items-start gap-4">
                <span
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconBg}`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#f8fafc] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0476af] ring-1 ring-[#e0e5eb]">
                      {num}
                    </span>
                    <h2 className="font-heading text-lg font-bold text-[#0f131a] sm:text-xl">
                      {title}
                    </h2>
                  </div>
                  <p className="text-sm leading-relaxed text-[#5a6272] sm:text-[15px]">{body}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: CROSS-LINK BANNER TO PRIVACY POLICY & CONTACT
         ===================================================================== */}
      <section className="flex flex-col items-start justify-between gap-4 rounded-[24px] border border-[#e0e5eb] bg-[#f8fafc] p-5 sm:flex-row sm:items-center sm:p-7">
        <div className="flex items-start gap-3.5 sm:items-center">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-[#0476af]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="space-y-0.5">
            <h3 className="font-heading text-base font-bold text-[#0f131a] sm:text-lg">
              {t('disclaimerCrossTitle')}
            </h3>
            <p className="text-xs leading-relaxed text-[#5a6272] sm:text-sm">
              {t('disclaimerCrossDesc')}
            </p>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto sm:shrink-0">
          <Link
            href="/privacy"
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full bg-[#0476af] px-5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#03608f] sm:flex-initial sm:text-sm"
          >
            <span>{t('disclaimerCrossCta')}</span>
            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
          </Link>
          <Link
            href="/contact"
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full border border-[#e0e5eb] bg-white px-5 py-2 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af] hover:text-[#0476af] sm:flex-initial sm:text-sm"
          >
            <span>{t('contactCta')}</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
