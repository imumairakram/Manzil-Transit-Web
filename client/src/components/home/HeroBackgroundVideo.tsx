'use client';

import React, { useEffect, useRef } from 'react';

export function HeroBackgroundVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = true;
    el.defaultMuted = true;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Ignore autoplay policy rejections
      });
    }
  }, []);

  return (
    <video
      ref={videoRef}
      src="/assets/hero-banner-video.mp4"
      autoPlay
      loop
      muted
      playsInline
      preload="auto"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
    />
  );
}
