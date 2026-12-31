'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { ManzilLogo } from '@/components/brand/ManzilLogo';

interface PagePreloaderProps {
  label: string;
}

/**
 * Full-screen 3-second loader with progressing bar shown on initial load,
 * browser refresh, and client-side page changes.
 *
 * Keying the overlay on `pathname` remounts it cleanly on route changes so the
 * GPU-composited CSS animations replay from 0% -> 100% -> fade-out with zero
 * timer leaks, zero hydration mismatch, and zero first-paint flicker.
 */
export function PagePreloader({ label }: PagePreloaderProps) {
  const pathname = usePathname() || '/';

  return (
    <div key={pathname} className="preloader" aria-hidden="true">
      <div className="grid justify-items-center gap-4 px-6">
        <ManzilLogo className="preloader-pin h-[64px] w-auto" />

        <div className="preloader-track">
          <div className="preloader-bar" />
        </div>

        <span className="preloader-label">{label}</span>
      </div>
    </div>
  );
}
