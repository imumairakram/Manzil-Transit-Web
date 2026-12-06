import React from 'react';
import { Bus } from 'lucide-react';

const CATEGORY_STYLE: Record<string, { bg: string; text: string; dot: string }> = {
  red_bus: { bg: 'bg-red-50 border-red-200', text: 'text-red-800', dot: 'bg-[var(--cat-red)]' },
  ev_bus: { bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-800', dot: 'bg-[var(--cat-ev)]' },
  pink_bus: { bg: 'bg-pink-50 border-pink-200', text: 'text-pink-800', dot: 'bg-[var(--cat-pink)]' },
  brt: { bg: 'bg-sky-50 border-sky-200', text: 'text-sky-800', dot: 'bg-[var(--cat-brt)]' },
  double_decker: { bg: 'bg-violet-50 border-violet-200', text: 'text-violet-800', dot: 'bg-[var(--cat-double-decker)]' },
  mini_bus: { bg: 'bg-amber-50 border-amber-200', text: 'text-amber-800', dot: 'bg-[var(--cat-mini)]' },
  coach: { bg: 'bg-indigo-50 border-indigo-200', text: 'text-indigo-800', dot: 'bg-[var(--cat-coach)]' },
  named_route: { bg: 'bg-slate-100 border-slate-300', text: 'text-slate-800', dot: 'bg-[var(--cat-other)]' },
  other: { bg: 'bg-slate-100 border-slate-300', text: 'text-slate-800', dot: 'bg-[var(--cat-other)]' }
};

interface BadgeProps {
  categoryKey: string;
  label: string;
  className?: string;
}

export function Badge({ categoryKey, label, className = '' }: BadgeProps) {
  const style = CATEGORY_STYLE[categoryKey] || CATEGORY_STYLE.other;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${style.bg} ${style.text} ${className}`}
    >
      <Bus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
