'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { ExternalLink } from 'lucide-react';

interface GoogleMapsButtonProps {
  href: string;
  /** Render full-width stacked pill for narrow desktop rails */
  stacked?: boolean;
  /** Stretch full-width with rounded-[12px] to match accordion action rows */
  fullWidth?: boolean;
  /** Dark surface styling for dark hero cards */
  tone?: 'light' | 'dark';
}

function GoogleMapsPinIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M12 2C8.13 2 5 5.13 5 9c0 1.74.63 3.33 1.67 4.56L12 22l5.33-8.44A6.96 6.96 0 0 0 19 9c0-3.87-3.13-7-7-7Z"
        fill="#34A853"
      />
      <path
        d="M12 2C8.13 2 5 5.13 5 9c0 1.74.63 3.33 1.67 4.56L12 9V2Z"
        fill="#EA4335"
      />
      <path
        d="M12 2v7l5.33 4.56A6.96 6.96 0 0 0 19 9c0-3.87-3.13-7-7-7Z"
        fill="#4285F4"
      />
      <path
        d="M6.67 13.56 12 22V9l-5.33 4.56Z"
        fill="#FBBC04"
      />
      <circle cx="12" cy="9" r="2.6" fill="#FFFFFF" />
    </svg>
  );
}

export function GoogleMapsButton({
  href,
  stacked = false,
  fullWidth = false,
  tone = 'light'
}: GoogleMapsButtonProps) {
  const t = useTranslations('share');

  const btnClass =
    tone === 'dark'
      ? 'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full border border-sky-400/35 bg-[#1a73e8]/20 px-4 py-2 text-sm font-semibold text-sky-100 backdrop-blur-md transition-colors hover:bg-[#1a73e8] hover:text-white'
      : `inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 border border-[#1a73e8]/30 bg-[#1a73e8]/[0.08] px-3.5 text-sm font-semibold text-[#1558b0] transition-colors hover:border-[#1a73e8] hover:bg-[#1a73e8] hover:text-white ${
          stacked ? 'w-full rounded-full py-2' : fullWidth ? 'w-full rounded-[12px]' : 'rounded-[12px]'
        }`;

  const label = fullWidth || stacked ? t('googleMapsNavigate') : t('googleMaps');

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('googleMapsAria')}
      className={btnClass}
    >
      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white shadow-2xs">
        <GoogleMapsPinIcon className="h-3.5 w-3.5" />
      </span>
      <span className="truncate">{label}</span>
      {(fullWidth || stacked) && (
        <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
      )}
    </a>
  );
}
