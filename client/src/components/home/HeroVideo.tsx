'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
}

interface NavigatorWithConnection extends Navigator {
  connection?: NetworkInformationLike;
  mozConnection?: NetworkInformationLike;
  webkitConnection?: NetworkInformationLike;
}

type IdleCallbackId = number;
type WindowWithOptionalIdle = Omit<Window, 'requestIdleCallback' | 'cancelIdleCallback'> & {
  requestIdleCallback?: (
    callback: (deadline: { didTimeout: boolean; timeRemaining: () => number }) => void,
    options?: { timeout?: number }
  ) => IdleCallbackId;
  cancelIdleCallback?: (id: IdleCallbackId) => void;
};

export interface HeroVideoProps {
  mobileSrc?: string;
  desktopSrc?: string;
  fallbackSrc?: string;
  posterSrc?: string;
}

const MOBILE_MEDIA_QUERY = '(max-width: 767px)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function shouldSkipVideoForEnvironment(): boolean {
  if (typeof window === 'undefined') return true;

  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia(REDUCED_MOTION_QUERY).matches
  ) {
    return true;
  }

  const nav = navigator as NavigatorWithConnection;
  const connection = nav.connection || nav.mozConnection || nav.webkitConnection;
  if (connection) {
    if (connection.saveData === true) return true;
    const effective = connection.effectiveType;
    if (effective === 'slow-2g' || effective === '2g' || effective === '3g') {
      return true;
    }
  }

  return false;
}

export function HeroVideo({
  mobileSrc = '/videos/hero-mobile.mp4',
  desktopSrc = '/videos/hero-desktop.mp4',
  fallbackSrc = '/assets/hero-banner-video.mp4',
  posterSrc = '/videos/hero-mobile-poster.jpg'
}: HeroVideoProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const isVisibleRef = useRef(true);

  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [videoReady, setVideoReady] = useState(false);

  const resolveResponsiveSrc = useCallback(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return desktopSrc || fallbackSrc;
    }
    const isMobile = window.matchMedia(MOBILE_MEDIA_QUERY).matches;
    return isMobile ? mobileSrc || fallbackSrc : desktopSrc || fallbackSrc;
  }, [mobileSrc, desktopSrc, fallbackSrc]);

  const safePlay = useCallback(() => {
    const el = videoRef.current;
    if (!el || document.hidden || !isVisibleRef.current) return;
    el.muted = true;
    el.defaultMuted = true;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Keep poster visible silently (e.g. iOS Low Power Mode or autoplay blocked)
        setVideoReady(false);
      });
    }
  }, []);

  // 1. Defer video mounting until after page load + browser idle, respecting reduced-motion & data-saver
  useEffect(() => {
    let cancelled = false;
    let idleId: IdleCallbackId | null = null;
    let timeoutId: number | null = null;

    const mountWhenIdle = () => {
      if (cancelled || shouldSkipVideoForEnvironment()) return;

      const start = () => {
        if (cancelled || shouldSkipVideoForEnvironment()) return;
        setVideoSrc(resolveResponsiveSrc());
      };

      const win = window as WindowWithOptionalIdle;
      if (typeof win.requestIdleCallback === 'function') {
        idleId = win.requestIdleCallback(start, { timeout: 2200 });
      } else {
        timeoutId = window.setTimeout(start, 900);
      }
    };

    if (document.readyState === 'complete') {
      mountWhenIdle();
    } else {
      window.addEventListener('load', mountWhenIdle, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('load', mountWhenIdle);
      const win = window as WindowWithOptionalIdle;
      if (idleId !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [resolveResponsiveSrc]);

  // 2. Keep responsive source in sync with matchMedia & stop immediately if prefers-reduced-motion turns on
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

    const viewportMql = window.matchMedia(MOBILE_MEDIA_QUERY);
    const motionMql = window.matchMedia(REDUCED_MOTION_QUERY);

    const onViewportChange = () => {
      if (shouldSkipVideoForEnvironment()) return;
      setVideoSrc((prev) => (prev ? resolveResponsiveSrc() : prev));
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        videoRef.current?.pause();
        setVideoReady(false);
        setVideoSrc(null);
      }
    };

    viewportMql.addEventListener('change', onViewportChange);
    motionMql.addEventListener('change', onMotionChange);
    return () => {
      viewportMql.removeEventListener('change', onViewportChange);
      motionMql.removeEventListener('change', onMotionChange);
    };
  }, [resolveResponsiveSrc]);

  // 3. Pause when hero leaves viewport or tab is hidden; resume when visible again
  useEffect(() => {
    if (!videoSrc) return;
    const container = containerRef.current;

    const onVisibilityChange = () => {
      const el = videoRef.current;
      if (!el) return;
      if (document.hidden) {
        el.pause();
      } else if (isVisibleRef.current) {
        safePlay();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);

    let observer: IntersectionObserver | null = null;
    if (container && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isVisibleRef.current = entry.isIntersecting;
          const el = videoRef.current;
          if (!el) return;
          if (entry.isIntersecting && !document.hidden) {
            safePlay();
          } else {
            el.pause();
          }
        },
        { threshold: 0.05 }
      );
      observer.observe(container);
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      observer?.disconnect();
    };
  }, [videoSrc, safePlay]);

  return (
    <div ref={containerRef} className="pointer-events-none absolute -inset-px z-0 overflow-hidden">
      {/* Priority LCP Poster Image — always rendered first to guarantee CLS 0 */}
      <Image
        src={posterSrc}
        alt=""
        fill
        priority
        sizes="100vw"
        quality={60}
        aria-hidden="true"
        className="pointer-events-none object-cover [object-position:var(--hero-video-position-mobile,66%_58%)] md:[object-position:var(--hero-video-position,50%_58%)]"
      />

      {/* Deferred Looping Background Video */}
      {videoSrc && (
        <video
          ref={videoRef}
          key={videoSrc}
          src={videoSrc}
          muted
          loop
          playsInline
          autoPlay
          preload="metadata"
          aria-hidden="true"
          tabIndex={-1}
          onLoadedData={() => {
            safePlay();
          }}
          onPlaying={() => {
            setVideoReady(true);
          }}
          onError={() => {
            if (videoSrc !== fallbackSrc) {
              setVideoReady(false);
              setVideoSrc(fallbackSrc);
            } else {
              setVideoReady(false);
            }
          }}
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover [object-position:var(--hero-video-position-mobile,66%_58%)] transition-opacity duration-500 md:[object-position:var(--hero-video-position,50%_58%)] ${
            videoReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {/* Responsive Readability Scrim — keeps top video clear on mobile and bottom text crisp */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0a0d12]/45 via-[#0a0d12]/20 to-[#0a0d12]/90 sm:bg-gradient-to-r sm:from-[#0a0d12]/70 sm:via-[#0a0d12]/35 sm:to-[#0a0d12]/15"
      />
    </div>
  );
}
