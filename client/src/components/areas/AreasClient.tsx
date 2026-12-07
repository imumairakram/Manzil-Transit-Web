'use client';

import React, { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';
import { Input } from '@/components/ui/Input';

interface StopSummaryItem {
  _id: string;
  slug: string;
  name: string;
  displayName?: string;
  routeCount: number;
}

export function AreasClient({ stops }: { stops: StopSummaryItem[] }) {
  const t = useTranslations('areas');
  const [filter, setFilter] = useState('');

  const grouped = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const filtered = q
      ? stops.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            (s.displayName && s.displayName.toLowerCase().includes(q))
        )
      : stops;

    const map = new Map<string, StopSummaryItem[]>();
    for (const s of filtered) {
      const letter = (s.name[0] || '#').toUpperCase();
      const key = /[A-Z]/.test(letter) ? letter : '#';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(s);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [stops, filter]);

  return (
    <div className="space-y-6">
      <div className="max-w-md">
        <Input
          id="areas-filter"
          placeholder={t('filterPlaceholder')}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>

      <div className="space-y-8">
        {grouped.map(([letter, list]) => (
          <section key={letter} className="space-y-3">
            <h2 className="border-b border-[var(--color-border)] pb-1 text-lg font-bold text-[var(--color-primary)]">
              {letter}
            </h2>
            <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
              {list.map((stop) => (
                <Link
                  key={stop._id}
                  href={`/areas/${stop.slug}`}
                  className="flex min-h-[44px] items-center justify-between gap-2 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-sm hover:border-[var(--color-primary)]"
                >
                  <span className="truncate font-medium text-[var(--color-text)]">
                    {stop.displayName || stop.name}
                  </span>
                  <span className="shrink-0 text-xs text-[var(--color-muted)]">{stop.routeCount}</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
