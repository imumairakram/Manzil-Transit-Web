'use client';

import React, { useEffect, useState } from 'react';
import { Link } from '@/i18n/routing';

interface SpotlightCorridor {
  code: string;
  name: string;
  summary: string;
  href: string;
}

const CORRIDORS: SpotlightCorridor[] = [
  {
    code: 'R-1 · Peoples Bus',
    name: 'Model Colony → Tower',
    summary: 'Flagship Red Bus corridor via Shahrah-e-Faisal, Nursery & Saddar.',
    href: '/routes'
  },
  {
    code: 'EV-1 · Electric Bus',
    name: 'Malir Cantt → Dockyard',
    summary: 'Zero-emission electric bus connecting Malir, Airport, Clifton & Tower.',
    href: '/routes'
  },
  {
    code: 'Pink-1 · Women-Only',
    name: 'Model Colony → Tower',
    summary: 'Dedicated safe women-only service along Karachi’s main artery.',
    href: '/routes?womenOnly=true'
  },
  {
    code: 'Green Line BRT',
    name: 'Surjani → Numaish',
    summary: 'Dedicated signal-free bus rapid transit serving North Nazimabad & Gurumandir.',
    href: '/routes'
  }
];

export function HeroRouteTicker({ label }: { label: string }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setIndex((prev) => (prev + 1) % CORRIDORS.length);
    }, 4200);
    return () => clearInterval(id);
  }, []);

  const current = CORRIDORS[index];

  return (
    <div className="space-y-2 pt-2">
      <p className="font-mono-eyebrow text-[11px] text-white/65">{label}</p>
      <Link href={current.href} className="group inline-block">
        <div className="inline-flex flex-col">
          <span className="hero-gradient-text font-heading text-2xl font-bold italic tracking-tight sm:text-3xl">
            {current.code} — {current.name}
          </span>
          <span className="mt-1.5 h-[2px] w-full max-w-[260px] rounded-full bg-gradient-to-r from-[#ffc48a] via-[#fff3d0] to-transparent transition-all duration-300 group-hover:max-w-full" />
        </div>
      </Link>
      <p className="max-w-xl text-sm text-white/75">{current.summary}</p>
    </div>
  );
}
