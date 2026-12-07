'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Search, MapPin, Bus, Layers } from 'lucide-react';
import { useRouter } from '@/i18n/routing';
import type { SearchResponse } from '@/types/transit';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5000/api/v1';

interface FlatItem {
  type: 'stop' | 'route' | 'category';
  id: string;
  label: string;
  sublabel?: string;
  href: string;
}

export function GlobalSearch({
  placeholder,
  onNavigate
}: {
  placeholder: string;
  onNavigate?: () => void;
}) {
  const t = useTranslations('planner');
  const locale = useLocale();
  const router = useRouter();
  const listboxId = useId();

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [flatItems, setFlatItems] = useState<FlatItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const abortRef = useRef<AbortController | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;

    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setError(false);

      try {
        const res = await fetch(
          `${API_BASE}/search?q=${encodeURIComponent(q)}&lang=${locale}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error('Search failed');
        const data = (await res.json()) as SearchResponse;

        const combined: FlatItem[] = [];
        for (const s of data.stops || []) {
          if (combined.length >= 8) break;
          combined.push({
            type: 'stop',
            id: s._id,
            label: s.displayName || s.name,
            sublabel: t('searchStopsGroup'),
            href: `/plan?from=${encodeURIComponent(s.slug)}`
          });
        }
        for (const r of data.routes || []) {
          if (combined.length >= 8) break;
          combined.push({
            type: 'route',
            id: r._id,
            label: `${r.code} (${r.origin.name} → ${r.destination.name})`,
            sublabel: r.categoryName,
            href: `/routes/${r.slug}`
          });
        }
        for (const c of data.categories || []) {
          if (combined.length >= 8) break;
          combined.push({
            type: 'category',
            id: c._id,
            label: c.displayName || c.name,
            sublabel: t('searchCategoriesGroup'),
            href: `/categories/${c.key}`
          });
        }

        setFlatItems(combined);
        setActiveIndex(-1);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setFlatItems([]);
          setError(true);
        }
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [query, locale, t, retryTick]);

  function navigateTo(item: FlatItem) {
    setOpen(false);
    onNavigate?.();
    router.push(item.href);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open && query.trim().length >= 2) setOpen(true);
      setActiveIndex((prev) => (flatItems.length ? (prev + 1) % flatItems.length : -1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        flatItems.length ? (prev <= 0 ? flatItems.length - 1 : prev - 1) : -1
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && flatItems[activeIndex]) {
        navigateTo(flatItems[activeIndex]);
      } else if (flatItems.length > 0) {
        navigateTo(flatItems[0]);
      } else if (query.trim().length >= 2) {
        setOpen(true);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  const showDropdown = open && query.trim().length >= 2;

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative">
        <Search
          className="pointer-events-none absolute start-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--color-primary)]"
          aria-hidden="true"
        />
        <input
          type="text"
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-activedescendant={activeIndex >= 0 ? `${listboxId}-item-${activeIndex}` : undefined}
          value={query}
          placeholder={placeholder}
          onChange={(e) => {
            const nextVal = e.target.value;
            setQuery(nextVal);
            if (nextVal.trim().length < 2) {
              setFlatItems([]);
              setLoading(false);
            }
            setOpen(true);
          }}
          onFocus={() => {
            if (query.trim().length >= 2) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className="min-h-[48px] w-full rounded-[12px] border border-[var(--color-border)] bg-white pe-4 ps-11 py-2.5 text-sm text-[var(--color-text)] placeholder:text-[var(--color-muted)] shadow-sm"
        />
      </div>

      {showDropdown && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute top-full z-50 mt-1 max-h-80 w-full overflow-auto rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] py-1 shadow-xl"
        >
          {loading ? (
            <li className="px-4 py-3 text-sm text-[var(--color-muted)]">{t('loading')}</li>
          ) : error ? (
            <li className="flex items-center justify-between gap-2 px-4 py-3 text-sm text-[var(--color-danger)]">
              <span>{t('loadSuggestionsError')}</span>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setRetryTick((n) => n + 1);
                }}
                className="font-semibold text-[var(--color-primary)] underline"
              >
                {t('retry')}
              </button>
            </li>
          ) : flatItems.length === 0 ? (
            <li className="px-4 py-3 text-sm text-[var(--color-muted)]">{t('noStopFound')}</li>
          ) : (
            flatItems.map((item, idx) => {
              const isActive = idx === activeIndex;
              const Icon =
                item.type === 'stop' ? MapPin : item.type === 'route' ? Bus : Layers;
              return (
                <li
                  key={`${item.type}-${item.id}`}
                  id={`${listboxId}-item-${idx}`}
                  role="option"
                  aria-selected={isActive}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    navigateTo(item);
                  }}
                  className={`flex min-h-[48px] cursor-pointer items-center justify-between gap-2 px-3.5 py-2 text-sm ${
                    isActive ? 'bg-teal-50 text-[var(--color-primary)]' : 'hover:bg-slate-50'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0 text-[var(--color-muted)]" aria-hidden="true" />
                    <span className="truncate font-medium text-[var(--color-text)]">{item.label}</span>
                  </span>
                  {item.sublabel && (
                    <span className="shrink-0 text-xs text-[var(--color-muted)]">{item.sublabel}</span>
                  )}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
