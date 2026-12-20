'use client';

import React, { useEffect, useRef } from 'react';
import Image from 'next/image';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/routing';
import type { CategoryGroup } from '@/types/transit';

export interface ServiceCarouselItem {
  groupKey: CategoryGroup;
  primaryKey: string;
  title: string;
  routeCountLabel: string;
  fareLabel: string;
  description: string;
  href: string;
}

const GROUP_VISUAL: Record<
  CategoryGroup,
  {
    glowRgb: string;
    imageSrc: string;
    imageAlt: string;
    overlayClass?: string;
  }
> = {
  red: {
    glowRgb: '220, 38, 38',
    imageSrc: '/assets/buses/pbs.jpg',
    imageAlt: 'Karachi Red Bus (Peoples Bus Service)'
  },
  ev: {
    glowRgb: '5, 150, 105',
    imageSrc: '/assets/buses/ev.jpg',
    imageAlt: 'Karachi Electric Bus (EV Bus)'
  },
  pink: {
    glowRgb: '219, 39, 119',
    imageSrc: '/assets/buses/pink-bus.jpeg',
    imageAlt: 'Karachi Pink Bus (Women-only)'
  },
  brt: {
    glowRgb: '2, 132, 199',
    imageSrc: '/assets/buses/brt.jpg',
    imageAlt: 'Karachi BRT Line Bus'
  },
  double_decker: {
    glowRgb: '124, 58, 237',
    imageSrc: '/assets/buses/double-decker.jpg',
    imageAlt: 'Karachi Double Decker Bus'
  },
  local: {
    glowRgb: '217, 119, 6',
    imageSrc: '/assets/buses/mini.jpg',
    imageAlt: 'Karachi Mini Bus and Coach'
  },
  other: {
    glowRgb: '4, 118, 175',
    imageSrc: '/assets/buses/bedford.jpg',
    imageAlt: 'Karachi Bedford and Other Bus Fleets'
  }
};

export function ServicesCarousel({
  eyebrow,
  title,
  subtitle,
  viewAllLabel,
  items
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  viewAllLabel: string;
  items: ServiceCarouselItem[];
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(false);
  const manualPauseUntilRef = useRef(0);

  // Seamless continuous infinite loop via requestAnimationFrame
  useEffect(() => {
    const el = trackRef.current;
    if (!el || items.length < 2) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    let lastTime = performance.now();
    const SPEED_PX_PER_SEC = 48;

    const step = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (!pausedRef.current && now > manualPauseUntilRef.current) {
        const halfWidth = el.scrollWidth / 2;
        if (halfWidth > 0) {
          el.scrollLeft += SPEED_PX_PER_SEC * dt;
          if (el.scrollLeft >= halfWidth) {
            el.scrollLeft -= halfWidth;
          }
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [items.length]);

  function scrollByAmount(direction: 'prev' | 'next') {
    const el = trackRef.current;
    if (!el) return;

    manualPauseUntilRef.current = performance.now() + 900;

    const halfWidth = el.scrollWidth / 2;
    const delta = direction === 'next' ? 325 : -325;

    if (direction === 'prev' && el.scrollLeft <= 10 && halfWidth > 0) {
      el.scrollLeft = halfWidth;
    } else if (direction === 'next' && halfWidth > 0 && el.scrollLeft >= halfWidth) {
      el.scrollLeft -= halfWidth;
    }

    el.scrollBy({ left: delta, behavior: 'smooth' });
  }

  const loopedItems = items.length > 1 ? [...items, ...items] : items;

  return (
    <section className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6 sm:py-16 lg:px-8">
      {/* Split Header Row with Circular Carousel Controls */}
      <div className="mb-8 flex flex-col justify-between gap-5 sm:mb-10 sm:gap-6 md:flex-row md:items-end">
        <div className="max-w-2xl space-y-2.5">
          <p className="font-mono-eyebrow text-[#0476af]">{eyebrow}</p>
          <h2 className="font-heading text-2xl font-bold tracking-tight text-[#0f131a] sm:text-3xl lg:text-[34px]">
            {title}
          </h2>
          <p className="hidden text-sm leading-relaxed text-[#5a6272] sm:block sm:text-[15px]">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => scrollByAmount('prev')}
            aria-label="Previous services"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#e0e5eb] bg-white text-[#0f131a] transition-colors hover:border-[#0476af] hover:text-[#0476af]"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount('next')}
            aria-label="Next services"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#e0e5eb] bg-white text-[#0f131a] transition-colors hover:border-[#0476af] hover:text-[#0476af]"
          >
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Continuous Looping Horizontal Track */}
      <div
        className="relative"
        onMouseEnter={() => {
          pausedRef.current = true;
        }}
        onMouseLeave={() => {
          pausedRef.current = false;
        }}
        onTouchStart={() => {
          pausedRef.current = true;
        }}
        onTouchEnd={() => {
          pausedRef.current = false;
        }}
      >
        <div
          ref={trackRef}
          dir="ltr"
          className="no-scrollbar -mx-4 flex gap-5 overflow-x-auto px-4 pb-6 pt-2 sm:-mx-6 sm:px-6"
        >
          {loopedItems.map((item, idx) => {
            const visual = GROUP_VISUAL[item.groupKey] || GROUP_VISUAL.other;

            return (
              <Link
                key={`${item.groupKey}-${idx}`}
                href={item.href}
                style={{ '--card-glow': visual.glowRgb } as React.CSSProperties}
                className="card-clean card-glow group relative flex w-[260px] shrink-0 flex-col justify-between overflow-hidden p-4 sm:w-[305px] sm:p-5"
              >
                {/* Top Bus Illustration Showcase */}
                <div className="relative h-40 w-full overflow-hidden rounded-2xl bg-white sm:h-48">
                  <Image
                    src={visual.imageSrc}
                    alt={visual.imageAlt}
                    fill
                    sizes="305px"
                    className="object-cover object-center transition-transform duration-500 group-hover:scale-105"
                  />
                  {visual.overlayClass && (
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-0 ${visual.overlayClass}`}
                    />
                  )}
                </div>

                {/* Bottom Editorial Content + Plain Route Count + Hover Dark Arrow Circle */}
                <div className="mt-4 flex flex-1 flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <h3 className="font-heading text-lg font-bold text-[#0f131a]">
                      {item.title}
                    </h3>
                    <p className="line-clamp-2 text-sm leading-relaxed text-[#5a6272]">
                      {item.description}
                    </p>
                    <p className="pt-1 text-xs font-semibold text-[#0476af]">
                      {item.routeCountLabel}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e0e5eb] bg-white text-[#0f131a] transition-all duration-300 group-hover:border-[#0f131a] group-hover:bg-[#0f131a] group-hover:text-white">
                      <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Footer Link */}
      <div className="mt-4">
        <Link
          href="/routes"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#0476af] transition-colors hover:text-[#03608f]"
        >
          <span>{viewAllLabel}</span>
          <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
