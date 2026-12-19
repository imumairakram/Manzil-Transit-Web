import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  ArrowRight,
  ArrowUpRight,
  Clock,
  Mail,
  MapPin,
  MessageCircle,
  Send
} from 'lucide-react';
import { Link } from '@/i18n/routing';
import { siteConfig } from '@/lib/site';
import { ContactFaq, ContactForm } from '@/components/contact/ContactInteractive';

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const t = await getTranslations({ locale, namespace: 'static' });
  return {
    title: `${t('contactTitle')} — Manzil منزل`,
    description: t('contactBody'),
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/contact` : `${siteUrl}/contact`,
      languages: { en: `${siteUrl}/contact`, ur: `${siteUrl}/ur/contact` }
    }
  };
}

export default async function ContactPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, tHome] = await Promise.all([getTranslations('static'), getTranslations('home')]);

  const hasEmail = Boolean(siteConfig.contactEmail?.trim());
  const hasWhatsapp = Boolean(siteConfig.whatsappUrl?.trim() && siteConfig.whatsappNumber?.trim());
  const hasLinkedin = Boolean(siteConfig.social.linkedin?.trim());

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-5 sm:px-6 md:space-y-14 md:py-8 lg:px-8">
      {/* =====================================================================
          SECTION 1: MOBILE-ONLY COMPACT TITLE + DESKTOP DARK CONTACT HERO BANNER
         ===================================================================== */}
      {/* Clean Mobile-Only Header */}
      <div className="space-y-1 px-1 md:hidden">
        <p className="font-mono-eyebrow inline-flex items-center gap-1.5 text-[11px] text-[#0476af]">
          <Send className="h-3 w-3" aria-hidden="true" />
          <span>{t('contactEyebrow')}</span>
        </p>
        <h2 className="font-jakarta text-2xl font-bold tracking-tight text-[#0f131a]">
          {t('contactTitle')}
        </h2>
      </div>

      {/* Desktop & Tablet Dark Atmospheric Contact Hero Banner */}
      <section
        className="relative hidden overflow-hidden rounded-[32px] border border-white/10 px-12 py-16 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.45)] md:block lg:px-16"
        style={{
          background:
            'radial-gradient(640px 440px at 92% 14%, rgba(4, 118, 175, 0.52), rgba(4, 118, 175, 0.14) 50%, transparent 74%), radial-gradient(460px 320px at 12% 95%, rgba(16, 185, 129, 0.16), transparent 65%), #0a0d12'
        }}
      >
        <div
          aria-hidden="true"
          dir="ltr"
          className="font-heading text-stroke-dark pointer-events-none absolute end-10 top-8 hidden select-none pe-4 text-[88px] font-black italic leading-none opacity-45 lg:block xl:text-[104px]"
        >
          Contact
        </div>

        <div className="relative z-10 max-w-2xl space-y-5">
          <p className="font-mono-eyebrow inline-flex items-center gap-2 text-[#38bdf8]">
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('contactEyebrow')}</span>
          </p>

          <h1 className="font-jakarta text-3xl font-bold leading-[1.1] tracking-tight sm:text-4xl lg:text-5xl">
            <span className="block text-white">{t('contactHeroLine1')}</span>
            <span className="block text-[#7dd3fc]">{t('contactHeroLine2')}</span>
          </h1>

          <p className="max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
            {t('contactBody')}
          </p>

          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-medium text-white/90 backdrop-blur-md">
            <Clock className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            <span>{t('contactResponseBadge')}</span>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: 2-COLUMN INTERACTIVE FORM + DIRECT CHANNELS
         ===================================================================== */}
      <section className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Interactive Topic-Aware Contact Form */}
        <div className="lg:col-span-7">
          <ContactForm />
        </div>

        {/* Right: Direct Channels & Karachi Hub Card */}
        <div className="space-y-5 lg:col-span-5">
          {/* LinkedIn Direct Card */}
          {hasLinkedin && (
            <a
              href={siteConfig.social.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                backgroundImage:
                  'radial-gradient(240px 160px at 100% 0%, rgba(4, 118, 175, 0.14), transparent 72%)'
              }}
              className="card-clean group flex items-start justify-between gap-4 p-6"
            >
              <div className="space-y-2.5">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-[#0476af]">
                  <svg
                    className="h-5 w-5"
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
                </span>
                <h2 className="font-heading text-lg font-bold text-[#0f131a]">
                  {t('contactLinkedinTitle')}
                </h2>
                <p className="text-sm leading-relaxed text-[#5a6272]">
                  {t('contactLinkedinDesc')}
                </p>
                <span className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-[#0476af]">
                  <span>{t('contactLinkedinAction')}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 rtl:-scale-x-100" aria-hidden="true" />
                </span>
              </div>

              <span
                aria-hidden="true"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e0e5eb] bg-white text-[#0f131a] transition-all duration-300 group-hover:border-[#0f131a] group-hover:bg-[#0f131a] group-hover:text-white"
              >
                <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" />
              </span>
            </a>
          )}

          {/* Quick Route Correction Email Card (Opens Gmail Compose directly) */}
          <a
            href={siteConfig.reportIssueUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              backgroundImage:
                'radial-gradient(240px 160px at 100% 0%, rgba(16, 185, 129, 0.14), transparent 72%)'
            }}
            className="card-clean group flex items-start justify-between gap-4 p-6"
          >
            <div className="space-y-2.5">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Mail className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="font-heading text-lg font-bold text-[#0f131a]">
                {t('contactReportCardTitle')}
              </h2>
              <p className="text-sm leading-relaxed text-[#5a6272]">
                {t('contactReportCardDesc')}
              </p>
              <span className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-[#0476af]">
                <span>{t('contactReportAction')}</span>
                <ArrowUpRight className="h-3.5 w-3.5 rtl:-scale-x-100" aria-hidden="true" />
              </span>
            </div>

            <span
              aria-hidden="true"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e0e5eb] bg-white text-[#0f131a] transition-all duration-300 group-hover:border-[#0f131a] group-hover:bg-[#0f131a] group-hover:text-white"
            >
              <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" />
            </span>
          </a>

          {/* Optional Direct Email / WhatsApp Cards (Opens Gmail Compose directly) */}
          {hasEmail && (
            <a
              href={siteConfig.contactGmailUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="card-clean flex items-center justify-between gap-3 p-5"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-[#0476af]">
                  <Mail className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-[#5a6272]">{t('emailLabel')}</p>
                  <p className="text-sm font-bold text-[#0f131a]">{siteConfig.contactEmail}</p>
                </div>
              </div>
              <ArrowUpRight className="h-4 w-4 text-[#5a6272]" aria-hidden="true" />
            </a>
          )}

          {hasWhatsapp && (
            <a
              href={siteConfig.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="card-clean flex items-center justify-between gap-3 p-5"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <MessageCircle className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-[#5a6272]">{t('whatsappLabel')}</p>
                  <p className="text-sm font-bold text-[#0f131a]">
                    <bdi dir="ltr">{siteConfig.whatsappNumber}</bdi>
                  </p>
                </div>
              </div>
              <ArrowUpRight className="h-4 w-4 text-[#5a6272]" aria-hidden="true" />
            </a>
          )}

          {/* Dark Karachi Info Mini Card */}
          <div
            className="relative overflow-hidden rounded-[24px] border border-white/10 p-6 text-white shadow-sm"
            style={{
              background:
                'radial-gradient(320px 220px at 96% 8%, rgba(4, 118, 175, 0.45), transparent 72%), #0b0f17'
            }}
          >
            <div className="space-y-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-[#7dd3fc]">
                <MapPin className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="font-heading text-lg font-bold text-white">
                {t('contactKarachiTitle')}
              </h2>
              <p className="text-xs leading-relaxed text-white/75">{t('contactKarachiBody')}</p>
              <div className="pt-1">
                <Link
                  href="/plan"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7dd3fc] hover:underline"
                >
                  <span>{tHome('heroCtaPrimary')}</span>
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: INTERACTIVE FAQ ACCORDION
         ===================================================================== */}
      <ContactFaq />
    </div>
  );
}
