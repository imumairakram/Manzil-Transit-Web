import React from 'react';
import { ArrowRight, MapPin } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import type { RouteItem } from '@/types/transit';

interface RouteCardProps {
  route: RouteItem;
  categoryLabel: string;
  estFareLabel: string;
  stopsLabel: string;
  womenOnlyLabel: string;
}

export function RouteCard({
  route,
  categoryLabel,
  estFareLabel,
  stopsLabel,
  womenOnlyLabel
}: RouteCardProps) {
  return (
    <Link href={`/routes/${route.slug}`} className="block h-full">
      <Card className="flex h-full flex-col justify-between gap-4 transition-colors hover:border-[var(--color-primary)]">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex min-h-[28px] items-center rounded-[8px] bg-[var(--color-primary)] px-2.5 py-1 text-xs font-bold text-white">
              <bdi dir="ltr">{route.code}</bdi>
            </span>
            <Badge categoryKey={route.category} label={categoryLabel} />
          </div>

          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-text)]">
            <span className="truncate">{route.origin.name}</span>
            <ArrowRight
              className="h-4 w-4 shrink-0 text-[var(--color-muted)] rtl:rotate-180"
              aria-hidden="true"
            />
            <span className="truncate">{route.destination.name}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3 text-xs text-[var(--color-muted)]">
          <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-[var(--color-text)]">
            {estFareLabel}
          </span>
          <span className="inline-flex items-center gap-1 font-medium">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{stopsLabel}</span>
          </span>
          {route.womenOnly && (
            <span className="rounded-full bg-pink-100 px-2.5 py-0.5 font-semibold text-pink-800">
              {womenOnlyLabel}
            </span>
          )}
        </div>
      </Card>
    </Link>
  );
}
