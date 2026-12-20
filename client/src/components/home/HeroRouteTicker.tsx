'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/routing';

interface SpotlightCorridor {
  code: string;
  service: string;
  origin: string;
  destination: string;
  summary: string;
  href: string;
}

const CORRIDORS: SpotlightCorridor[] = [
  {
    code: 'R-1',
    service: 'Peoples Bus',
    origin: 'Model Colony',
    destination: 'Tower',
    summary: 'Flagship Red Bus corridor via Shahrah-e-Faisal, Nursery & Saddar.',
    href: '/routes'
  },
  {
    code: 'EV-1',
    service: 'Electric Bus',
    origin: 'Malir Cantt',
    destination: 'Dockyard',
    summary: 'Zero-emission electric bus connecting Malir, Airport, Clifton & Tower.',
    href: '/routes'
  },
  {
    code: 'Pink-1',
    service: 'Women-Only',
    origin: 'Model Colony',
    destination: 'Tower',
    summary: 'Dedicated safe women-only service along Karachi’s main artery.',
    href: '/routes?womenOnly=true'
  },
  {
    code: 'Green Line BRT',
    service: '',
    origin: 'Surjani',
    destination: 'Numaish',
    summary: 'Dedicated signal-free bus rapid transit serving North Nazimabad & Gurumandir.',
    href: '/routes'
  }
];

export function HeroRouteTicker({ label }: { label: string }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const id = setInterval(() => {
      setIndex((prev) => (prev + 1) % CORRIDORS.length);
    }, 4200);
    return () => clearInterval(id);
  }, []);

  const current = CORRIDORS[index];

  return (
    <Link
      href={current.href}
      className="group hidden min-h-[2.75rem] w-full max-w-xl rounded-2xl border border-white/25 bg-black/50 p-2.5 text-start backdrop-blur-md transition-colors hover:border-white/50 hover:bg-black/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:block sm:p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
        <span className="font-mono-eyebrow text-[0.75rem] font-semibold tracking-[0.1em] text-white/90">
          {label}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-white/30 bg-white/15 px-2.5 py-0.5 text-[0.75rem] font-bold text-white">
          <bdi dir="ltr">{current.code}</bdi>
          {current.service ? <span>· {current.service}</span> : null}
        </span>
      </div>

      <div className="mt-1 flex items-center justify-between gap-2 sm:mt-1.5">
        <span className="inline-flex flex-wrap items-center gap-1.5 text-[1rem] font-semibold leading-snug text-white">
          <span>{current.origin}</span>
          <ArrowRight
            className="h-4 w-4 shrink-0 text-white rtl:rotate-180"
            aria-hidden="true"
          />
          <span>{current.destination}</span>
        </span>
        <ArrowRight
          className="h-4 w-4 shrink-0 text-white/90 transition-transform duration-200 group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
          aria-hidden="true"
        />
      </div>

      <p className="mt-0.5 text-[0.8125rem] leading-snug text-white/90 sm:mt-1 sm:text-[0.875rem]">
        {current.summary}
      </p>
    </Link>
  );
}
