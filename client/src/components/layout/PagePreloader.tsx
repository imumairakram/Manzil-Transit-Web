import React from 'react';
import { ManzilLogo } from '@/components/brand/ManzilLogo';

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
        <ManzilLogo className="preloader-pin h-[62px] w-auto" />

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
