import React from 'react';

interface PagePreloaderProps {
  label: string;
}

/**
 * Pure HTML + CSS page-load / refresh splash preloader modeled after mnzil.app.
 * Renders as the first child of <body> in the root layout so it paints on the
 * very first frame with zero JavaScript hydration delay, replays on every full
 * browser refresh, and stays hidden across client-side Next.js route changes.
 */
export function PagePreloader({ label }: PagePreloaderProps) {
  return (
    <div className="preloader" aria-hidden="true">
      <div className="grid justify-items-center gap-4">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 64 64"
          width="64"
          height="64"
          className="preloader-pin size-16"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="preloader-manzil-bg" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0588c9" />
              <stop offset="55%" stopColor="#0476af" />
              <stop offset="100%" stopColor="#035a87" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill="url(#preloader-manzil-bg)" />
          <circle
            cx="32"
            cy="32"
            r="29"
            fill="none"
            stroke="#ffffff"
            strokeOpacity="0.18"
            strokeWidth="1.5"
          />
          <g
            transform="translate(14 14) scale(1.5)"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M8 6v6" />
            <path d="M15 6v6" />
            <path d="M2 12h19.6" />
            <path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3" />
            <circle cx="7" cy="18" r="2" />
            <path d="M9 18h5" />
            <circle cx="16" cy="18" r="2" />
          </g>
        </svg>

        <svg className="w-28 rtl:-scale-x-100" viewBox="0 0 120 8" fill="none" aria-hidden="true">
          <path
            className="preloader-line"
            d="M4 4h112"
            stroke="var(--color-primary, #0476af)"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>

        <span className="preloader-label">{label}</span>
      </div>
    </div>
  );
}
