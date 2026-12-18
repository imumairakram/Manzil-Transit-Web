import React from 'react';
import type { Metadata } from 'next';
import Image from 'next/image';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Bus,
  CheckCircle2,
  Compass,
  Globe,
  Lock,
  MapPin,
  Navigation,
  Route,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket
} from 'lucide-react';
import { Link } from '@/i18n/routing';
import { getCategories, getRoutesSummary, getStopsSummary } from '@/lib/api';
import { networkStatsFallback, siteConfig } from '@/lib/site';

export const revalidate = 60;

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const t = await getTranslations({ locale, namespace: 'static' });
  return {
    title: `${t('aboutTitle')} — Manzil منزل`,
    description: t('aboutBody'),
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/about` : `${siteUrl}/about`,
      languages: { en: `${siteUrl}/about`, ur: `${siteUrl}/ur/about` }
    }
  };
}

export default async function AboutPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const lang = locale === 'ur' ? 'ur' : 'en';

  const [t, tHome, catRes, routeRes, stopRes] = await Promise.all([
    getTranslations('static'),
    getTranslations('home'),
    getCategories(lang),
    getRoutesSummary(),
    getStopsSummary(lang)
  ]);

  const categories = (catRes?.categories ?? []).filter((c) => (c.routeCount || 0) > 0);
  const routesFromCats =
    catRes && categories.length > 0
      ? categories.reduce((sum, c) => sum + (c.routeCount || 0), 0)
      : null;
  const totalRoutes = routeRes?.total ?? routesFromCats ?? networkStatsFallback.activeRoutes;
  const totalStops = stopRes?.count ?? networkStatsFallback.mappedStops;
  const totalFleets = categories.length || networkStatsFallback.busServices;

  const intentCards = [
    {
      title: tHome('intentPlanTitle'),
      desc: tHome('intentPlanDesc'),
      action: tHome('intentPlanAction'),
      tag: tHome('intentPlanTag'),
      href: '/plan',
      Icon: Navigation,
      iconBg: 'bg-sky-50 text-[#0476af]',
      wash: 'radial-gradient(240px 180px at 100% 0%, rgba(14, 165, 233, 0.14), transparent 70%)'
    },
    {
      title: tHome('intentRoutesTitle'),
      desc: tHome('intentRoutesDesc'),
      action: tHome('intentRoutesAction'),
      tag: tHome('intentRoutesTag'),
      href: '/routes',
      Icon: Bus,
      iconBg: 'bg-indigo-50 text-indigo-600',
      wash: 'radial-gradient(240px 180px at 100% 0%, rgba(99, 102, 241, 0.14), transparent 70%)'
    },
    {
      title: tHome('intentPinkTitle'),
      desc: tHome('intentPinkDesc'),
      action: tHome('intentPinkAction'),
      tag: tHome('intentPinkTag'),
      href: '/routes?womenOnly=true',
      Icon: ShieldCheck,
      iconBg: 'bg-pink-50 text-pink-600',
      wash: 'radial-gradient(240px 180px at 100% 0%, rgba(236, 72, 153, 0.14), transparent 70%)'
    },
    {
      title: tHome('intentAreasTitle'),
      desc: tHome('intentAreasDesc'),
      action: tHome('intentAreasAction'),
      tag: tHome('intentAreasTag'),
      href: '/areas',
      Icon: MapPin,
      iconBg: 'bg-emerald-50 text-emerald-600',
      wash: 'radial-gradient(240px 180px at 100% 0%, rgba(16, 185, 129, 0.14), transparent 70%)'
    },
    {
      title: tHome('intentFaresTitle'),
      desc: tHome('intentFaresDesc'),
      action: tHome('intentFaresAction'),
      tag: tHome('intentFaresTag'),
      href: '/fares',
      Icon: Ticket,
      iconBg: 'bg-amber-50 text-amber-600',
      wash: 'radial-gradient(240px 180px at 100% 0%, rgba(245, 158, 11, 0.16), transparent 70%)'
    }
  ];

  const flowSteps = [
    {
      num: '01',
      title: t('aboutStep1Title'),
      desc: t('aboutStep1Desc'),
      Icon: Search,
      accentBg: 'bg-sky-50 text-[#0476af]'
    },
    {
      num: '02',
      title: t('aboutStep2Title'),
      desc: t('aboutStep2Desc'),
      Icon: Route,
      accentBg: 'bg-indigo-50 text-indigo-600'
    },
    {
      num: '03',
      title: t('aboutStep3Title'),
      desc: t('aboutStep3Desc'),
      Icon: Bookmark,
      accentBg: 'bg-emerald-50 text-emerald-600'
    }
  ];

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-5 sm:px-6 md:space-y-16 md:py-8 lg:px-8">
      {/* =====================================================================
          SECTION 1: MOBILE-ONLY COMPACT TITLE + DESKTOP DARK ABOUT HERO
         ===================================================================== */}
      {/* Clean Mobile-Only Header */}
      <div className="space-y-1 px-1 md:hidden">
        <p className="font-mono-eyebrow inline-flex items-center gap-1.5 text-[11px] text-[#0476af]">
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          <span>{t('aboutEyebrow')}</span>
        </p>
        <h2 className="font-jakarta text-2xl font-bold tracking-tight text-[#0f131a]">
          {t('aboutTitle')}
        </h2>
      </div>

      {/* Desktop & Tablet Dark Atmospheric Editorial About Hero */}
      <section
        className="relative hidden overflow-hidden rounded-[32px] border border-white/10 px-12 py-16 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.45)] md:block lg:px-16"
        style={{
          background:
            'radial-gradient(640px 440px at 92% 14%, rgba(4, 118, 175, 0.52), rgba(4, 118, 175, 0.14) 50%, transparent 74%), radial-gradient(460px 320px at 12% 95%, rgba(217, 119, 6, 0.18), transparent 65%), #0a0d12'
        }}
      >
        {/* Subtle Giant Outlined Watermark (Original Top-Right Position) */}
        <div
          aria-hidden="true"
          dir="ltr"
          className="font-heading text-stroke-dark pointer-events-none absolute end-10 top-8 hidden select-none pe-4 text-[92px] font-black italic leading-none opacity-45 lg:block xl:text-[110px]"
        >
          Manzil
        </div>

        <div className="relative z-10 flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          {/* Left Copy & CTAs */}
          <div className="min-w-0 flex-1 space-y-5">
            <p className="font-mono-eyebrow inline-flex items-center gap-2 text-[#38bdf8]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('aboutEyebrow')}</span>
            </p>

            <h1 className="font-jakarta text-3xl font-bold leading-[1.12] tracking-tight sm:text-4xl lg:text-[40px] xl:text-[44px]">
              <span className="block text-white">{t('aboutHeroLine1')}</span>
              <span className="block text-[#7dd3fc]">{t('aboutHeroLine2')}</span>
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
              {t('aboutBody')}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/plan"
                className="inline-flex min-h-[48px] items-center gap-2.5 rounded-full bg-[#0476af] py-2 pe-2.5 ps-5 text-sm font-semibold text-white shadow-lg shadow-[#0476af]/30 transition-all hover:bg-[#0588c9]"
              >
                <span>{tHome('heroCtaPrimary')}</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#0476af]">
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                </span>
              </Link>

              <Link
                href="/routes"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/20"
              >
                <Compass className="h-4 w-4 text-[#7dd3fc]" aria-hidden="true" />
                <span>{tHome('heroCtaSecondary')}</span>
              </Link>
            </div>
          </div>

          {/* Right 2x2 Metrics Grid (Positioned cleanly below the Manzil watermark) */}
          <div className="grid w-full shrink-0 grid-cols-2 gap-3 lg:mt-24 lg:w-[320px] xl:w-[340px]">
            <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4 backdrop-blur-sm">
              <div className="font-heading text-2xl font-bold text-[#7dd3fc] sm:text-3xl">
                {totalRoutes}
              </div>
              <div className="mt-0.5 text-xs text-white/70">{tHome('statsRoutes')}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4 backdrop-blur-sm">
              <div className="font-heading text-2xl font-bold text-[#7dd3fc] sm:text-3xl">
                {totalStops}
              </div>
              <div className="mt-0.5 text-xs text-white/70">{tHome('statsStops')}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4 backdrop-blur-sm">
              <div className="font-heading text-2xl font-bold text-[#7dd3fc] sm:text-3xl">
                {totalFleets}
              </div>
              <div className="mt-0.5 text-xs text-white/70">{tHome('statsCategories')}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4 backdrop-blur-sm">
              <div className="font-heading text-2xl font-bold text-white sm:text-3xl">100%</div>
              <div className="mt-0.5 text-xs text-white/70">{t('aboutStatFree')}</div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: ASYMMETRIC MISSION & PRINCIPLES BENTO GRID
         ===================================================================== */}
      <section className="space-y-8">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono-eyebrow text-[#0476af]">{t('aboutMissionEyebrow')}</p>
          <h2 className="font-heading text-3xl font-bold tracking-tight text-[#0f131a] sm:text-4xl">
            {t('aboutMissionTitle')}
          </h2>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left Wide Editorial Story Card */}
          <div
            className="card-clean flex flex-col justify-between space-y-6 p-7 sm:p-9 lg:col-span-7"
            style={{
              backgroundImage:
                'radial-gradient(360px 240px at 100% 0%, rgba(4, 118, 175, 0.11), transparent 72%)'
            }}
          >
            <div className="space-y-4">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-50 text-[#0476af]">
                <Globe className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="font-heading text-2xl font-bold text-[#0f131a] sm:text-3xl">
                {t('aboutStoryTitle')}
              </h3>
              <p className="text-sm leading-relaxed text-[#5a6272] sm:text-base">
                {t('aboutStoryBody')}
              </p>
            </div>

            {/* 4 Clean Principle Pills */}
            <div className="grid grid-cols-2 gap-2.5 border-t border-[#e0e5eb]/80 pt-5 sm:gap-3">
              {[
                t('aboutBadgeNoLogin'),
                t('aboutBadgeBilingual'),
                t('aboutBadgeLocal'),
                t('aboutBadgeOpen')
              ].map((badge) => (
                <div
                  key={badge}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#e0e5eb] bg-[#f8fafc] px-3.5 py-2.5 text-xs font-semibold text-[#0f131a]"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0476af]" aria-hidden="true" />
                  <span className="truncate">{badge}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right Stacked Pillar Cards */}
          <div className="grid gap-5 lg:col-span-5">
            {/* Dark Charcoal Privacy Card */}
            <div
              className="relative overflow-hidden rounded-[24px] border border-white/10 p-6 text-white shadow-sm sm:p-7"
              style={{
                background:
                  'radial-gradient(320px 220px at 96% 8%, rgba(4, 118, 175, 0.42), transparent 72%), #0b0f17'
              }}
            >
              <div className="space-y-3">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-[#7dd3fc]">
                  <Lock className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="font-heading text-xl font-bold text-white">
                  {t('aboutPrivacyCardTitle')}
                </h3>
                <p className="text-sm leading-relaxed text-white/75">
                  {t('aboutPrivacyCardBody')}
                </p>
              </div>
            </div>

            {/* Soft Emerald Community Accuracy Card */}
            <div
              className="card-clean p-6 sm:p-7"
              style={{
                backgroundImage:
                  'radial-gradient(280px 180px at 100% 0%, rgba(16, 185, 129, 0.14), transparent 72%)'
              }}
            >
              <div className="space-y-3">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="font-heading text-xl font-bold text-[#0f131a]">
                  {t('aboutCommunityCardTitle')}
                </h3>
                <p className="text-sm leading-relaxed text-[#5a6272]">
                  {t('aboutCommunityCardBody')}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: 3-STEP CONNECTED HORIZONTAL TIMELINE
         ===================================================================== */}
      <section className="space-y-8">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono-eyebrow text-[#0476af]">{t('aboutFlowEyebrow')}</p>
          <h2 className="font-heading text-3xl font-bold tracking-tight text-[#0f131a] sm:text-4xl">
            {t('aboutFlowTitle')}
          </h2>
        </div>

        <div className="relative grid gap-6 md:grid-cols-3">
          {/* Connecting horizontal dashed line on desktop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-16 top-10 hidden h-px border-t-2 border-dashed border-[#cbd5e1] md:block"
          />

          {flowSteps.map((step) => {
            const Icon = step.Icon;
            return (
              <div key={step.num} className="card-clean relative space-y-4 p-6">
                <div className="flex items-center justify-between">
                  <span
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl ${step.accentBg} shadow-xs`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span
                    dir="ltr"
                    className="font-heading text-stroke-light text-4xl font-black italic leading-none select-none"
                  >
                    {step.num}
                  </span>
                </div>

                <div className="space-y-2">
                  <h3 className="font-heading text-xl font-bold text-[#0f131a]">{step.title}</h3>
                  <p className="text-sm leading-relaxed text-[#5a6272]">{step.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: 5 PASTEL-WASH PLATFORM FEATURE CARDS
         ===================================================================== */}
      <section className="space-y-8">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono-eyebrow text-[#0476af]">{t('aboutExploreEyebrow')}</p>
          <h2 className="font-heading text-3xl font-bold tracking-tight text-[#0f131a] sm:text-4xl">
            {t('aboutExploreTitle')}
          </h2>
          <p className="text-sm text-[#5a6272] sm:text-base">{t('aboutExploreSubtitle')}</p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {intentCards.map((card) => {
            const Icon = card.Icon;
            return (
              <Link
                key={card.title}
                href={card.href}
                style={{ backgroundImage: card.wash }}
                className="card-clean group flex flex-col justify-between p-6"
              >
                <div className="space-y-4">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${card.iconBg}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-2">
                    <h3 className="font-heading text-xl font-bold text-[#0f131a]">{card.title}</h3>
                    <p className="text-sm leading-relaxed text-[#5a6272]">{card.desc}</p>
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-[#e0e5eb]/80 pt-4">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0476af] transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5">
                    <span>{card.action}</span>
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                  </span>
                  <span className="font-mono-eyebrow text-[10px] text-[#5a6272]">{card.tag}</span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          SECTION 5: OPEN COMMUNITY CONTRIBUTION CTA
         ===================================================================== */}
      <section>
        <div
          className="relative overflow-hidden rounded-[32px] border border-white/10 px-7 py-10 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.45)] sm:px-12 sm:py-14"
          style={{
            background:
              'radial-gradient(620px 440px at 94% 12%, rgba(4, 118, 175, 0.48), rgba(4, 118, 175, 0.14) 48%, transparent 74%), #0a0d12'
          }}
        >
          <div className="relative z-10 flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-xl space-y-3">
              <p className="font-mono-eyebrow text-[#38bdf8]">{t('aboutContribEyebrow')}</p>
              <h2 className="font-heading text-2xl font-bold leading-tight text-white sm:text-3xl lg:text-4xl">
                {t('aboutContribTitle')}
              </h2>
              <p className="text-sm leading-relaxed text-white/75 sm:text-base">
                {t('aboutContribBody')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href={siteConfig.reportIssueUrl}
                className="inline-flex min-h-[48px] items-center gap-2.5 rounded-full bg-[#0476af] py-2 pe-2.5 ps-5 text-sm font-semibold text-white shadow-lg shadow-[#0476af]/30 transition-all hover:bg-[#0588c9]"
              >
                <span>{t('aboutContribCta')}</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#0476af]">
                  <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
                </span>
              </a>

              <Link
                href="/contact"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/20"
              >
                <span>{t('aboutContribContact')}</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 6: FOUNDER SPOTLIGHT (Above Footer)
         ===================================================================== */}
      <section className="space-y-6">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono-eyebrow text-[#0476af]">{t('aboutFounderEyebrow')}</p>
          <h2 className="font-heading text-3xl font-bold tracking-tight text-[#0f131a] sm:text-4xl">
            {t('aboutFounderSectionTitle')}
          </h2>
        </div>

        <div
          className="card-clean overflow-hidden p-6 sm:p-8 lg:p-10"
          style={{
            backgroundImage:
              'radial-gradient(440px 260px at 100% 0%, rgba(4, 118, 175, 0.10), transparent 72%)'
          }}
        >
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            {/* Left Studio Portrait Card (CloudLabWeb Leadership Style) */}
            <div className="lg:col-span-4">
              <div className="group relative aspect-[4/4.4] overflow-hidden rounded-[24px] border border-[#e0e5eb] bg-gradient-to-b from-slate-100 via-slate-50 to-slate-200 shadow-md">
                <Image
                  src="/assets/founder-umair.jpg"
                  alt={t('aboutFounderName')}
                  fill
                  sizes="(max-width: 1024px) 100vw, 380px"
                  className="object-cover object-top transition-transform duration-500 group-hover:scale-105"
                />
                {/* Top-left Founder Pill */}
                <span className="absolute start-4 top-4 z-10 rounded-full border border-white/60 bg-white/85 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#0476af] shadow-xs backdrop-blur-md">
                  FOUNDER
                </span>

                {/* CloudLabWeb Signature Dark Bottom Scrim */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#0a0d12]/90 via-[#0a0d12]/45 to-transparent"
                />
                <div className="absolute inset-x-0 bottom-0 z-10 space-y-0.5 p-5 text-white">
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/80">
                    {t('aboutFounderLocation')}
                  </p>
                  <p className="font-heading text-xl font-bold text-white">
                    {t('aboutFounderName')}
                  </p>
                </div>
              </div>
            </div>

            {/* Right Founder Details & Story */}
            <div className="space-y-5 lg:col-span-8">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3.5 py-1 text-xs font-semibold text-[#0476af]">
                  {t('aboutFounderRole')}
                </span>
                <h3 className="font-heading text-2xl font-bold text-[#0f131a] sm:text-3xl">
                  {t('aboutFounderName')}
                </h3>
              </div>

              <blockquote className="border-s-4 border-[#0476af] ps-4 font-heading text-lg font-semibold leading-relaxed text-[#0f131a] sm:text-xl">
                {t('aboutFounderQuote')}
              </blockquote>

              <p className="text-sm leading-relaxed text-[#5a6272] sm:text-base">
                {t('aboutFounderBio')}
              </p>

              {/* Tags + Social / Contact Links */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#e0e5eb] pt-5">
                <div className="flex flex-wrap items-center gap-2">
                  {[t('aboutFounderTag1'), t('aboutFounderTag2'), t('aboutFounderTag3')].map(
                    (tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-[#e0e5eb] bg-[#f8fafc] px-3 py-1 text-xs font-semibold text-[#5a6272]"
                      >
                        {tag}
                      </span>
                    )
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href="https://linkedin.com/in/imumairakram"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="LinkedIn"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e0e5eb] bg-white text-[#0f131a] transition-colors hover:border-[#0476af] hover:text-[#0476af]"
                  >
                    <svg
                      className="h-4 w-4"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
                      <rect width="4" height="12" x="2" y="9" />
                      <circle cx="4" cy="4" r="2" />
                    </svg>
                  </a>
                  <Link
                    href="/contact"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#0476af] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#03608f]"
                  >
                    <span>{t('aboutContribContact')}</span>
                    <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>

        <p className="px-2 pt-2 text-center text-xs text-[#5a6272]">{t('aboutDataSource')}</p>
      </section>
    </div>
  );
}
