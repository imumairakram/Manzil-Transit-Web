import React from 'react';
import { ArrowRight, MapPin, ShieldCheck } from 'lucide-react';
import { Link } from '@/i18n/routing';
import type { RouteItem } from '@/types/transit';

export interface RouteCardProps {
  route: RouteItem;
  categoryLabel: string;
  estFareLabel: string;
  stopsLabel: string;
  womenOnlyLabel: string;
  bidirectionalLabel?: string;
}

export const FLEET_CARD_STYLE: Record<
  string,
  {
    codeBg: string;
    dotColor: string;
    pillBg: string;
    glowRgb: string;
    wash: string;
  }
> = {
  red_bus: {
    codeBg: 'bg-red-600 text-white',
    dotColor: '#dc2626',
    pillBg: 'bg-red-50 text-red-700 border-red-200/80',
    glowRgb: '220, 38, 38',
    wash: 'radial-gradient(240px 180px at 100% 0%, rgba(220, 38, 38, 0.10), transparent 72%)'
  },
  ev_bus: {
    codeBg: 'bg-emerald-600 text-white',
    dotColor: '#059669',
    pillBg: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    glowRgb: '5, 150, 105',
    wash: 'radial-gradient(240px 180px at 100% 0%, rgba(5, 150, 105, 0.11), transparent 72%)'
  },
  pink_bus: {
    codeBg: 'bg-pink-600 text-white',
    dotColor: '#db2777',
    pillBg: 'bg-pink-50 text-pink-700 border-pink-200/80',
    glowRgb: '219, 39, 119',
    wash: 'radial-gradient(240px 180px at 100% 0%, rgba(219, 39, 119, 0.11), transparent 72%)'
  },
  brt: {
    codeBg: 'bg-sky-600 text-white',
    dotColor: '#0284c7',
    pillBg: 'bg-sky-50 text-sky-700 border-sky-200/80',
    glowRgb: '2, 132, 199',
    wash: 'radial-gradient(240px 180px at 100% 0%, rgba(2, 132, 199, 0.11), transparent 72%)'
  },
  double_decker: {
    codeBg: 'bg-violet-600 text-white',
    dotColor: '#7c3aed',
    pillBg: 'bg-violet-50 text-violet-700 border-violet-200/80',
    glowRgb: '124, 58, 237',
    wash: 'radial-gradient(240px 180px at 100% 0%, rgba(124, 58, 237, 0.11), transparent 72%)'
  },
  mini_bus: {
    codeBg: 'bg-amber-600 text-white',
    dotColor: '#d97706',
    pillBg: 'bg-amber-50 text-amber-800 border-amber-200/80',
    glowRgb: '217, 119, 6',
    wash: 'radial-gradient(240px 180px at 100% 0%, rgba(217, 119, 6, 0.11), transparent 72%)'
  },
  coach: {
    codeBg: 'bg-indigo-600 text-white',
    dotColor: '#4f46e5',
    pillBg: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
    glowRgb: '79, 70, 229',
    wash: 'radial-gradient(240px 180px at 100% 0%, rgba(79, 70, 229, 0.11), transparent 72%)'
  },
  other: {
    codeBg: 'bg-[#0476af] text-white',
    dotColor: '#0476af',
    pillBg: 'bg-slate-100 text-slate-700 border-slate-200',
    glowRgb: '4, 118, 175',
    wash: 'radial-gradient(240px 180px at 100% 0%, rgba(4, 118, 175, 0.10), transparent 72%)'
  }
};

export function RouteCard({
  route,
  categoryLabel,
  estFareLabel,
  stopsLabel,
  womenOnlyLabel
}: RouteCardProps) {
  const style = FLEET_CARD_STYLE[route.category] || FLEET_CARD_STYLE.other;

  return (
    <Link
      href={`/routes/${route.slug}`}
      style={
        {
          '--card-glow': style.glowRgb,
          backgroundImage: style.wash
        } as React.CSSProperties
      }
      className="card-clean card-glow group flex h-full flex-col justify-between p-5"
    >
      {/* Top Row: Fleet-Colored Route Code Pill + Category Label */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex min-h-[30px] items-center rounded-full px-3.5 py-1 font-heading text-xs font-extrabold tracking-wide shadow-xs ${style.codeBg}`}
          >
            <bdi dir="ltr">{route.code}</bdi>
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.pillBg}`}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: style.dotColor }}
                aria-hidden="true"
              />
              <span>{categoryLabel}</span>
            </span>
          </div>
        </div>

        {/* Modern 2-Node Vertical Transit Corridor Preview (Origin -> Destination) */}
        <div className="relative space-y-2.5 ps-5">
          {/* Vertical dashed connector line */}
          <span
            aria-hidden="true"
            className="absolute bottom-2.5 start-[5px] top-2.5 w-[2px] border-s-2 border-dashed border-[#cbd5e1]"
          />

          <div className="relative flex items-center gap-2">
            <span
              aria-hidden="true"
              className="absolute -start-5 h-3 w-3 rounded-full border-2 border-white shadow-xs"
              style={{ backgroundColor: style.dotColor }}
            />
            <span className="truncate font-heading text-[15px] font-bold text-[#0f131a]">
              {route.origin.name}
            </span>
          </div>

          <div className="relative flex items-center gap-2">
            <span
              aria-hidden="true"
              className="absolute -start-5 h-3 w-3 rounded-full border-2 bg-white shadow-xs"
              style={{ borderColor: style.dotColor }}
            />
            <span className="truncate text-sm font-medium text-[#5a6272]">
              {route.destination.name}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Metadata + CloudLabWeb Signature Hover-Dark Arrow Button */}
      <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#e0e5eb]/80 pt-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full border border-[#e0e5eb] bg-white/90 px-2.5 py-1 font-semibold text-[#0f131a]">
            {estFareLabel}
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-[#5a6272]">
            <MapPin className="h-3.5 w-3.5 text-[#0476af]" aria-hidden="true" />
            <span>{stopsLabel}</span>
          </span>
          {route.womenOnly && (
            <span className="inline-flex items-center gap-1 rounded-full bg-pink-50 px-2 py-0.5 text-[11px] font-semibold text-pink-700">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              <span>{womenOnlyLabel}</span>
            </span>
          )}
        </div>

        <span
          aria-hidden="true"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e0e5eb] bg-white text-[#0f131a] transition-all duration-300 group-hover:border-[#0f131a] group-hover:bg-[#0f131a] group-hover:text-white"
        >
          <ArrowRight className="h-4 w-4 rtl:rotate-180" />
        </span>
      </div>
    </Link>
  );
}
