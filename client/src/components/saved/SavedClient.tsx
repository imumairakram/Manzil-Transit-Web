'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { X, Bus, Navigation } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { getSavedItems, removeSavedItem, subscribeSaved, type SavedItem } from '@/lib/saved';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5000/api/v1';

export function SavedClient() {
  const t = useTranslations('saved');
  const [items, setItems] = useState<SavedItem[]>([]);
  const [invalidIds, setInvalidIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const load = async () => {
      const list = getSavedItems();
      setItems(list);

      const bad = new Set<string>();
      await Promise.all(
        list.map(async (item) => {
          try {
            if (item.type === 'route') {
              const r = await fetch(`${API_BASE}/routes/${encodeURIComponent(item.slug)}`);
              if (r.status === 404) bad.add(item.id);
            } else if (item.type === 'trip') {
              const r = await fetch(
                `${API_BASE}/plan?from=${encodeURIComponent(item.from)}&to=${encodeURIComponent(item.to)}`
              );
              if (r.status === 404) bad.add(item.id);
            }
          } catch {
            // Keep item if network is offline
          }
        })
      );
      setInvalidIds(bad);
    };

    const timer = setTimeout(load, 0);
    const unsub = subscribeSaved(() => setItems(getSavedItems()));
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, []);

  if (items.length === 0) {
    return (
      <Card className="space-y-4 text-center">
        <p className="text-sm text-[var(--color-muted)]">{t('emptyTitle')}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/plan">
            <Button type="button">{t('runTrip')}</Button>
          </Link>
          <Link href="/routes">
            <Button variant="secondary" type="button">
              {t('viewRoute')}
            </Button>
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const isInvalid = invalidIds.has(item.id);
        return (
          <Card key={item.id} className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              {item.type === 'route' ? (
                <Bus className="h-5 w-5 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
              ) : (
                <Navigation className="h-5 w-5 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--color-text)]">{item.label}</p>
                {isInvalid && (
                  <p className="text-xs font-medium text-[var(--color-danger)]">{t('unavailable')}</p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {!isInvalid && (
                <Link
                  href={
                    item.type === 'route'
                      ? `/routes/${item.slug}`
                      : `/plan?from=${encodeURIComponent(item.from)}&to=${encodeURIComponent(item.to)}`
                  }
                >
                  <Button variant="secondary" type="button">
                    {item.type === 'route' ? t('viewRoute') : t('runTrip')}
                  </Button>
                </Link>
              )}
              <button
                type="button"
                aria-label={t('remove')}
                onClick={() => removeSavedItem(item.id)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[12px] border border-[var(--color-border)] text-[var(--color-muted)] hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
