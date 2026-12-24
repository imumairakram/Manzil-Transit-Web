import React from 'react';
import { useTranslations } from 'next-intl';
import { Bus, ArrowUpRight } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { siteConfig } from '@/lib/site';
import { FooterNewsletter } from '@/components/layout/FooterNewsletter';

export function Footer() {
  const t = useTranslations('footer');
  const tNav = useTranslations('nav');
  const tGroups = useTranslations('groups');
  const year = new Date().getFullYear();

  return (
    <footer className="mt-12 border-t border-[#e0e5eb] bg-white pb-10 sm:mt-16">
      <div className="mx-auto max-w-[1280px] px-4 pt-10 sm:px-6 sm:pt-14 lg:px-8">
        {/* Upper 4-Column Editorial Grid (CloudLabWeb Footer Style) */}
        <div className="grid gap-10 lg:grid-cols-12">
          {/* Brand & Mission Column */}
          <div className="space-y-5 lg:col-span-5">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 font-heading text-xl font-bold text-[#0f131a]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0476af] text-white">
                <Bus className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span>
                Manzil <span className="text-[#0476af]">منزل</span>
              </span>
            </Link>

            <p className="font-heading text-sm font-semibold text-[#0476af]">
              {t('tagline')}
            </p>
            <p className="max-w-md text-sm leading-relaxed text-[#5a6272]">
              {t('mission')}
            </p>

            <FooterNewsletter />

            {/* Circular Outline Social Media Icons (CloudLabWeb Style) */}
            <div className="flex items-center gap-2.5 pt-1">
              <a
                href={siteConfig.social.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e0e5eb] bg-white text-[#0f131a] transition-all hover:border-[#0476af] hover:text-[#0476af]"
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
              <a
                href={siteConfig.social.x}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Twitter"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e0e5eb] bg-white text-[#0f131a] transition-all hover:border-[#0476af] hover:text-[#0476af]"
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
                  <path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z" />
                </svg>
              </a>
              <a
                href={siteConfig.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e0e5eb] bg-white text-[#0f131a] transition-all hover:border-[#0476af] hover:text-[#0476af]"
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
                  <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                </svg>
              </a>
              <a
                href={siteConfig.social.github}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e0e5eb] bg-white text-[#0f131a] transition-all hover:border-[#0476af] hover:text-[#0476af]"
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
                  <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
                </svg>
              </a>
            </div>

            {/* Outlined Typographic Watermark (matching CloudLabWeb "since 2012") */}
            <div
              aria-hidden="true"
              className="font-heading text-stroke-light select-none pt-2 text-4xl font-black italic tracking-tight sm:text-6xl"
            >
              Karachi Transit
            </div>
          </div>

          {/* Link Columns (Clean 2-col layout on mobile, 3 columns on sm+, grid-contents on lg+) */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:contents">
          {/* Transit Column */}
          <div className="space-y-4 lg:col-span-2">
            <h3 className="font-mono-eyebrow text-[11px] font-semibold tracking-[0.14em] text-[#0f131a]">
              {t('colTransit')}
            </h3>
            <ul className="space-y-2.5 text-sm text-[#5a6272]">
              <li>
                <Link href="/plan" className="transition-colors hover:text-[#0476af]">
                  {tNav('plan')}
                </Link>
              </li>
              <li>
                <Link href="/routes" className="transition-colors hover:text-[#0476af]">
                  {tNav('routes')}
                </Link>
              </li>
              <li>
                <Link href="/map" className="transition-colors hover:text-[#0476af]">
                  {tNav('map')}
                </Link>
              </li>
              <li>
                <Link href="/areas" className="transition-colors hover:text-[#0476af]">
                  {tNav('areas')}
                </Link>
              </li>
              <li>
                <Link href="/fares" className="transition-colors hover:text-[#0476af]">
                  {tNav('fares')}
                </Link>
              </li>
              <li>
                <Link href="/saved" className="transition-colors hover:text-[#0476af]">
                  {tNav('saved')}
                </Link>
              </li>
            </ul>
          </div>

          {/* Bus Fleets Column */}
          <div className="space-y-4 lg:col-span-2">
            <h3 className="font-mono-eyebrow text-[11px] font-semibold tracking-[0.14em] text-[#0f131a]">
              {t('colFleets')}
            </h3>
            <ul className="space-y-2.5 text-sm text-[#5a6272]">
              <li>
                <Link href="/routes" className="transition-colors hover:text-[#0476af]">
                  {tGroups('red')}
                </Link>
              </li>
              <li>
                <Link href="/routes" className="transition-colors hover:text-[#0476af]">
                  {tGroups('ev')}
                </Link>
              </li>
              <li>
                <Link
                  href="/routes?womenOnly=true"
                  className="transition-colors hover:text-[#0476af]"
                >
                  {tGroups('pink')}
                </Link>
              </li>
              <li>
                <Link href="/routes" className="transition-colors hover:text-[#0476af]">
                  {tGroups('brt')}
                </Link>
              </li>
            </ul>
          </div>

          {/* Company / Info Column */}
          <div className="col-span-2 space-y-4 sm:col-span-1 lg:col-span-3">
            <h3 className="font-mono-eyebrow text-[11px] font-semibold tracking-[0.14em] text-[#0f131a]">
              {t('colCompany')}
            </h3>
            <ul className="space-y-2.5 text-sm text-[#5a6272]">
              <li>
                <Link href="/about" className="transition-colors hover:text-[#0476af]">
                  {tNav('about')}
                </Link>
              </li>
              <li>
                <Link href="/contact" className="transition-colors hover:text-[#0476af]">
                  {tNav('contact')}
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="transition-colors hover:text-[#0476af]">
                  {t('privacy')}
                </Link>
              </li>
              <li>
                <Link href="/disclaimer" className="transition-colors hover:text-[#0476af]">
                  {t('disclaimerLink')}
                </Link>
              </li>
              <li>
                <a
                  href={siteConfig.reportIssueUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#0476af] hover:underline"
                >
                  <span>{t('reportIssue')}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </li>
            </ul>
            <p className="pt-2 text-xs leading-relaxed text-[#5a6272]">{t('disclaimer')}</p>
          </div>
          </div>
        </div>

        {/* Bottom Copyright & Serving Bar */}
        <div className="mt-12 flex flex-col gap-3 border-t border-[#e0e5eb] pt-6 text-xs text-[#5a6272] md:flex-row md:items-center md:justify-between">
          <p>{t('copyright', { year })}</p>
          <p className="font-mono-eyebrow text-[10px] tracking-[0.12em] text-[#5a6272]">
            <span className="font-semibold text-[#0f131a]">{t('serving')} </span>
            {t('corridorsList')}
          </p>
        </div>
      </div>
    </footer>
  );
}
