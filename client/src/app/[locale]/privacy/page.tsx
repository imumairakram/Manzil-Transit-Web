import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Cookie,
  Database,
  Globe,
  HardDrive,
  Lock,
  Mail,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  UserX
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
    title: `${t('privacyTitle')} — Manzil منزل`,
    description: t('privacyBody'),
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/privacy` : `${siteUrl}/privacy`,
      languages: { en: `${siteUrl}/privacy`, ur: `${siteUrl}/ur/privacy` }
    }
  };
}

export default async function PrivacyPage({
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
      title: t('privacySum1Title'),
      desc: t('privacySum1Desc'),
      Icon: UserX,
      iconBg: 'bg-sky-50 text-[#0476af]',
      wash: 'radial-gradient(240px 160px at 100% 0%, rgba(4, 118, 175, 0.12), transparent 72%)'
    },
    {
      title: t('privacySum2Title'),
      desc: t('privacySum2Desc'),
      Icon: Cookie,
      iconBg: 'bg-emerald-50 text-emerald-600',
      wash: 'radial-gradient(240px 160px at 100% 0%, rgba(16, 185, 129, 0.13), transparent 72%)'
    },
    {
      title: t('privacySum3Title'),
      desc: t('privacySum3Desc'),
      Icon: HardDrive,
      iconBg: 'bg-indigo-50 text-indigo-600',
      wash: 'radial-gradient(240px 160px at 100% 0%, rgba(99, 102, 241, 0.12), transparent 72%)'
    }
  ];

  const storageRows = [
    { key: t('privRow1Key'), type: t('privRow1Type'), purpose: t('privRow1Purpose') },
    { key: t('privRow2Key'), type: t('privRow2Type'), purpose: t('privRow2Purpose') },
    { key: t('privRow3Key'), type: t('privRow3Type'), purpose: t('privRow3Purpose') }
  ];

  const neverCollected = [
    t('privNever1'),
    t('privNever2'),
    t('privNever3'),
    t('privNever4')
  ];

  const tocItems = [
    { id: 'privacy-commitment', num: '01', title: t('priv1Title') },
    { id: 'local-browser-data', num: '02', title: t('priv2Title') },
    { id: 'never-collected', num: '03', title: t('priv3Title') },
    { id: 'android-launch-alert', num: '04', title: t('privWaitlistTitle') },
    { id: 'community-route-reports', num: '05', title: t('privReportsTitle') },
    { id: 'voluntary-contact', num: '06', title: t('priv4Title') },
    { id: 'maps-and-hosting', num: '07', title: t('priv5Title') },
    { id: 'your-control', num: '08', title: t('priv6Title') }
  ];

  return (
    <div className="mx-auto max-w-[1280px] space-y-8 px-4 py-5 sm:px-6 md:space-y-12 md:py-8 lg:px-8">
      {/* =====================================================================
          SECTION 1: MOBILE-ONLY COMPACT TITLE + DESKTOP DARK HERO BANNER
         ===================================================================== */}
      <div className="space-y-2 px-1 md:hidden">
        <p className="font-mono-eyebrow inline-flex items-center gap-1.5 text-[11px] text-[#0476af]">
          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
          <span>{t('privacyEyebrow')}</span>
        </p>
        <h2 className="font-jakarta text-2xl font-bold tracking-tight text-[#0f131a]">
          {tStatic('privacyTitle')}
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
            'radial-gradient(640px 440px at 92% 14%, rgba(4, 118, 175, 0.52), rgba(4, 118, 175, 0.14) 50%, transparent 74%), radial-gradient(460px 320px at 12% 95%, rgba(16, 185, 129, 0.18), transparent 65%), #0a0d12'
        }}
      >
        <div
          aria-hidden="true"
          dir="ltr"
          className="font-heading text-stroke-dark pointer-events-none absolute end-10 top-8 hidden select-none pe-4 text-[88px] font-black italic leading-none opacity-40 lg:block xl:text-[106px]"
        >
          Privacy
        </div>

        <div className="relative z-10 max-w-2xl space-y-4">
          <p className="font-mono-eyebrow inline-flex items-center gap-2 text-[#38bdf8]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('privacyEyebrow')}</span>
          </p>

          <h1 className="font-jakarta text-3xl font-bold leading-[1.12] tracking-tight sm:text-4xl lg:text-[42px]">
            <span className="block text-white">{t('privacyHeroLine1')}</span>
            <span className="block text-[#7dd3fc]">{t('privacyHeroLine2')}</span>
          </h1>

          <p className="max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
            {t('privacyHeroSub')}
          </p>

          <div className="pt-1">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md">
              <Calendar className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span>{t('lastUpdated')}</span>
            </span>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: AT-A-GLANCE PRIVACY SUMMARY (3-CARD BENTO)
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
          SECTION 3: 2-COLUMN EDITORIAL PRIVACY READER (STICKY TOC + CLAUSES)
         ===================================================================== */}
      <section className="grid gap-8 lg:grid-cols-12 lg:items-start">
        {/* Left Sticky Table of Contents & Quick Contact (Desktop) */}
        <aside className="hidden space-y-5 lg:sticky lg:top-24 lg:col-span-4 lg:block">
          <div className="card-clean p-6">
            <p className="font-mono-eyebrow text-[11px] font-bold tracking-[0.14em] text-[#0476af]">
              {t('tocTitle')}
            </p>
            <nav aria-label={t('tocTitle')} className="mt-4 space-y-1">
              {tocItems.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className="group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-[#5a6272] transition-colors hover:bg-sky-50/70 hover:text-[#0476af]"
                >
                  <span className="font-mono text-xs font-bold text-[#0476af]/70 group-hover:text-[#0476af]">
                    {item.num}
                  </span>
                  <span className="truncate">{item.title}</span>
                </a>
              ))}
            </nav>
          </div>

          {/* Dark Compact Help Card */}
          <div
            className="relative overflow-hidden rounded-[24px] border border-white/10 p-6 text-white shadow-sm"
            style={{
              background:
                'radial-gradient(280px 200px at 96% 8%, rgba(16, 185, 129, 0.35), transparent 72%), #0b0f17'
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

        {/* Right Structured Policy Clauses */}
        <div className="space-y-4 lg:col-span-8">
          {/* 01. Privacy-First Commitment */}
          <article id="privacy-commitment" className="card-clean scroll-mt-28 p-5 sm:p-7">
            <div className="flex items-start gap-4">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#0476af]">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-[#f8fafc] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0476af] ring-1 ring-[#e0e5eb]">
                    01
                  </span>
                  <h2 className="font-heading text-lg font-bold text-[#0f131a] sm:text-xl">
                    {t('priv1Title')}
                  </h2>
                </div>
                <p className="text-sm leading-relaxed text-[#5a6272] sm:text-[15px]">
                  {t('priv1Body')}
                </p>
              </div>
            </div>
          </article>

          {/* 02. Local Browser Storage Transparency Table */}
          <article id="local-browser-data" className="card-clean scroll-mt-28 p-5 sm:p-7">
            <div className="flex items-start gap-4">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Database className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 space-y-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#f8fafc] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0476af] ring-1 ring-[#e0e5eb]">
                      02
                    </span>
                    <h2 className="font-heading text-lg font-bold text-[#0f131a] sm:text-xl">
                      {t('priv2Title')}
                    </h2>
                  </div>
                  <p className="text-sm leading-relaxed text-[#5a6272] sm:text-[15px]">
                    {t('priv2Body')}
                  </p>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-[#e0e5eb]">
                  <table className="w-full min-w-[460px] text-start text-xs sm:text-sm">
                    <thead className="border-b border-[#e0e5eb] bg-[#f8fafc] text-[11px] font-bold uppercase tracking-wider text-[#5a6272]">
                      <tr>
                        <th className="px-4 py-3 text-start">{t('privTableColKey')}</th>
                        <th className="px-4 py-3 text-start">{t('privTableColType')}</th>
                        <th className="px-4 py-3 text-start">{t('privTableColPurpose')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e8edf3] bg-white">
                      {storageRows.map((row) => (
                        <tr key={row.key}>
                          <td className="px-4 py-3 font-semibold text-[#0f131a]">{row.key}</td>
                          <td className="px-4 py-3">
                            <span className="inline-flex whitespace-nowrap rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#0476af]">
                              {row.type}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-[#5a6272]">{row.purpose}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </article>

          {/* 03. What We Never Collect */}
          <article id="never-collected" className="card-clean scroll-mt-28 p-5 sm:p-7">
            <div className="flex items-start gap-4">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 space-y-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#f8fafc] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0476af] ring-1 ring-[#e0e5eb]">
                      03
                    </span>
                    <h2 className="font-heading text-lg font-bold text-[#0f131a] sm:text-xl">
                      {t('priv3Title')}
                    </h2>
                  </div>
                  <p className="text-sm leading-relaxed text-[#5a6272] sm:text-[15px]">
                    {t('priv3Body')}
                  </p>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {neverCollected.map((item) => (
                    <div
                      key={item}
                      className="flex items-start gap-2.5 rounded-xl border border-[#e0e5eb] bg-[#f8fafc] px-3.5 py-3 text-xs font-semibold text-[#0f131a] sm:text-sm"
                    >
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </article>

          {/* 04. Android App Launch Alert ("Notify me" Form) */}
          <article id="android-launch-alert" className="card-clean scroll-mt-28 p-5 sm:p-7">
            <div className="flex items-start gap-4">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#0476af]">
                <Smartphone className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 space-y-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#f8fafc] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0476af] ring-1 ring-[#e0e5eb]">
                      04
                    </span>
                    <h2 className="font-heading text-lg font-bold text-[#0f131a] sm:text-xl">
                      {t('privWaitlistTitle')}
                    </h2>
                  </div>
                  <p className="text-sm leading-relaxed text-[#5a6272] sm:text-[15px]">
                    {t('privWaitlistIntro')}
                  </p>
                </div>

                <dl className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#e0e5eb] bg-[#f8fafc] p-4">
                    <dt className="text-xs font-bold uppercase tracking-wider text-[#0476af]">
                      {t('privWaitlistCollectedLabel')}
                    </dt>
                    <dd className="mt-1.5 text-sm leading-relaxed text-[#0f131a]">
                      {t('privWaitlistCollectedBody')}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-[#e0e5eb] bg-[#f8fafc] p-4">
                    <dt className="text-xs font-bold uppercase tracking-wider text-[#0476af]">
                      {t('privWaitlistWhyLabel')}
                    </dt>
                    <dd className="mt-1.5 text-sm leading-relaxed text-[#0f131a]">
                      {t('privWaitlistWhyBody')}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-[#e0e5eb] bg-[#f8fafc] p-4">
                    <dt className="text-xs font-bold uppercase tracking-wider text-[#0476af]">
                      {t('privWaitlistStorageLabel')}
                    </dt>
                    <dd className="mt-1.5 text-sm leading-relaxed text-[#0f131a]">
                      {t('privWaitlistStorageBody')}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-[#e0e5eb] bg-[#f8fafc] p-4">
                    <dt className="text-xs font-bold uppercase tracking-wider text-[#0476af]">
                      {t('privWaitlistRemovalLabel')}
                    </dt>
                    <dd className="mt-1.5 text-sm leading-relaxed text-[#0f131a]">
                      {t.rich('privWaitlistRemovalBody', {
                        email: () => (
                          <a
                            href={`mailto:${siteConfig.contactEmail}`}
                            dir="ltr"
                            className="inline-block font-semibold text-[#0476af] underline underline-offset-4 hover:text-[#03608f]"
                          >
                            {siteConfig.contactEmail}
                          </a>
                        )
                      })}
                    </dd>
                  </div>
                </dl>

                {/* TODO(waitlist-retention): Add the exact data retention period sentence for launch_subscribers once finalized. Do not invent retention promises. */}
              </div>
            </div>
          </article>

          {/* 05. Community-Verified Route Reports */}
          <article id="community-route-reports" className="card-clean scroll-mt-28 p-5 sm:p-7">
            <div className="flex items-start gap-4">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 space-y-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#f8fafc] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0476af] ring-1 ring-[#e0e5eb]">
                      05
                    </span>
                    <h2 className="font-heading text-lg font-bold text-[#0f131a] sm:text-xl">
                      {t('privReportsTitle')}
                    </h2>
                  </div>
                  <p className="text-sm leading-relaxed text-[#5a6272] sm:text-[15px]">
                    {t('privReportsIntro')}
                  </p>
                </div>

                <dl className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#e0e5eb] bg-[#f8fafc] p-4">
                    <dt className="text-xs font-bold uppercase tracking-wider text-[#0476af]">
                      {t('privReportsCollectedLabel')}
                    </dt>
                    <dd className="mt-1.5 text-sm leading-relaxed text-[#0f131a]">
                      {t('privReportsCollectedBody')}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-[#e0e5eb] bg-[#f8fafc] p-4">
                    <dt className="text-xs font-bold uppercase tracking-wider text-[#0476af]">
                      {t('privReportsWhyLabel')}
                    </dt>
                    <dd className="mt-1.5 text-sm leading-relaxed text-[#0f131a]">
                      {t('privReportsWhyBody')}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-[#e0e5eb] bg-[#f8fafc] p-4">
                    <dt className="text-xs font-bold uppercase tracking-wider text-[#0476af]">
                      {t('privReportsStorageLabel')}
                    </dt>
                    <dd className="mt-1.5 text-sm leading-relaxed text-[#0f131a]">
                      {t('privReportsStorageBody')}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-[#e0e5eb] bg-[#f8fafc] p-4">
                    <dt className="text-xs font-bold uppercase tracking-wider text-[#0476af]">
                      {t('privReportsNotesLabel')}
                    </dt>
                    <dd className="mt-1.5 text-sm leading-relaxed text-[#0f131a]">
                      {t('privReportsNotesBody')}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </article>

          {/* 06. Voluntary Contact & App Launch Notifications */}
          <article id="voluntary-contact" className="card-clean scroll-mt-28 p-5 sm:p-7">
            <div className="flex items-start gap-4">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Mail className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-[#f8fafc] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0476af] ring-1 ring-[#e0e5eb]">
                    06
                  </span>
                  <h2 className="font-heading text-lg font-bold text-[#0f131a] sm:text-xl">
                    {t('priv4Title')}
                  </h2>
                </div>
                <p className="text-sm leading-relaxed text-[#5a6272] sm:text-[15px]">
                  {t('priv4Body')}
                </p>
              </div>
            </div>
          </article>

          {/* 07. Map Tiles, Hosting & Standard Server Logs */}
          <article id="maps-and-hosting" className="card-clean scroll-mt-28 p-5 sm:p-7">
            <div className="flex items-start gap-4">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#0476af]">
                <Globe className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-[#f8fafc] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0476af] ring-1 ring-[#e0e5eb]">
                    07
                  </span>
                  <h2 className="font-heading text-lg font-bold text-[#0f131a] sm:text-xl">
                    {t('priv5Title')}
                  </h2>
                </div>
                <p className="text-sm leading-relaxed text-[#5a6272] sm:text-[15px]">
                  {t('priv5Body')}
                </p>
                <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#0476af]">
                    {t('privLocationTitle')}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#0f131a]">
                    {t('privLocationBody')}
                  </p>
                </div>
                <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#0476af]">
                    {t('privVoiceTitle')}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#0f131a]">
                    {t('privVoiceBody')}
                  </p>
                </div>
              </div>
            </div>
          </article>

          {/* 08. Your Control & Policy Updates */}
          <article id="your-control" className="card-clean scroll-mt-28 p-5 sm:p-7">
            <div className="flex items-start gap-4">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-[#f8fafc] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0476af] ring-1 ring-[#e0e5eb]">
                    08
                  </span>
                  <h2 className="font-heading text-lg font-bold text-[#0f131a] sm:text-xl">
                    {t('priv6Title')}
                  </h2>
                </div>
                <p className="text-sm leading-relaxed text-[#5a6272] sm:text-[15px]">
                  {t('priv6Body')}
                </p>
              </div>
            </div>
          </article>
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: CROSS-LINK BANNER TO ROUTE DISCLAIMER & CONTACT
         ===================================================================== */}
      <section className="flex flex-col items-start justify-between gap-4 rounded-[24px] border border-[#e0e5eb] bg-[#f8fafc] p-5 sm:flex-row sm:items-center sm:p-7">
        <div className="flex items-start gap-3.5 sm:items-center">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="space-y-0.5">
            <h3 className="font-heading text-base font-bold text-[#0f131a] sm:text-lg">
              {t('privacyCrossTitle')}
            </h3>
            <p className="text-xs leading-relaxed text-[#5a6272] sm:text-sm">
              {t('privacyCrossDesc')}
            </p>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto sm:shrink-0">
          <Link
            href="/disclaimer"
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full bg-[#0476af] px-5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#03608f] sm:flex-initial sm:text-sm"
          >
            <span>{t('privacyCrossCta')}</span>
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
