'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

function scrollWindowToTop() {
  if (typeof window === 'undefined') return;
  if (window.location.hash) return;
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
}

/**
 * Ensures refresh, new page navigations, locale switches, and Back/Forward
 * visits to previous pages always start cleanly at the top of the viewport.
 */
export function ScrollToTop() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const prevRestoration =
      'scrollRestoration' in window.history ? window.history.scrollRestoration : undefined;
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }

    scrollWindowToTop();
    const rafId = window.requestAnimationFrame(scrollWindowToTop);

    const handlePageShow = () => {
      scrollWindowToTop();
      window.requestAnimationFrame(scrollWindowToTop);
    };

    const handlePopState = () => {
      scrollWindowToTop();
      window.requestAnimationFrame(scrollWindowToTop);
    };

    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('popstate', handlePopState);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('popstate', handlePopState);
      if (prevRestoration && 'scrollRestoration' in window.history) {
        window.history.scrollRestoration = prevRestoration;
      }
    };
  }, []);

  useEffect(() => {
    scrollWindowToTop();
    const rafId = window.requestAnimationFrame(scrollWindowToTop);
    return () => window.cancelAnimationFrame(rafId);
  }, [pathname]);

  return null;
}
