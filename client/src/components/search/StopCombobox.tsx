'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Building2, MapPin, X } from 'lucide-react';
import { KARACHI_LANDMARKS, type Landmark } from '@/data/landmarks';
import { computeFuzzyDistance } from '@/utils/fuzzy';
import { searchLandmarks } from '@/utils/landmarks';
import type { AutocompleteStop } from '@/types/transit';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5000/api/v1';

// Module-level stop directory cache for instant client-side fuzzy "Do you mean" fallback
const stopsCacheByLang = new Map<string, AutocompleteStop[]>();

async function loadCachedStops(lang: string, signal?: AbortSignal): Promise<AutocompleteStop[]> {
  const existing = stopsCacheByLang.get(lang);
  if (existing && existing.length > 0) return existing;
  const res = await fetch(`${API_BASE}/stops?lang=${lang}`, { signal });
  if (!res.ok) return [];
  const json = await res.json();
  const list: AutocompleteStop[] = Array.isArray(json.stops) ? json.stops : [];
  if (list.length > 0) stopsCacheByLang.set(lang, list);
  return list;
}

interface StopComboboxProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (val: string) => void;
  onSelect: (stop: AutocompleteStop) => void;
  onSelectLandmark?: (landmark: Landmark) => void;
  /** Optional inline button rendered inside the end (right in LTR) of the input field. */
  endAction?: React.ReactNode;
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-sky-100 px-0.5 text-[#0476af]">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

export function StopCombobox({
  id,
  label,
  placeholder,
  value,
  onChange,
  onSelect,
  onSelectLandmark,
  endAction
}: StopComboboxProps) {
  const t = useTranslations('planner');
  const tLandmarks = useTranslations('landmarks');
  const locale = useLocale();
  const isUrdu = locale === 'ur';
  const listboxId = useId();

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [items, setItems] = useState<AutocompleteStop[]>([]);
  const [landmarkItems, setLandmarkItems] = useState<Landmark[]>([]);
  const [didYouMean, setDidYouMean] = useState<string | null>(null);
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
    const q = value.trim();
    if (q.length < 2) return;

    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const localLandmarks = onSelectLandmark
        ? searchLandmarks(q, { landmarks: KARACHI_LANDMARKS, limit: 4 })
        : [];
      setLoading(true);
      setError(false);
      try {
        const res = await fetch(
          `${API_BASE}/stops/autocomplete?q=${encodeURIComponent(q)}&limit=8&lang=${locale}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error('Autocomplete failed');
        const data = await res.json();
        let nextItems: AutocompleteStop[] = data.stops || data.suggestions || [];
        let nextDidYouMean: string | null =
          data.fuzzy && (data.didYouMean || nextItems[0])
            ? data.didYouMean || nextItems[0].displayName || nextItems[0].name
            : null;

        // Client-side fuzzy "Do you mean" fallback when API returns 0 exact matches (works even on older servers)
        if (nextItems.length === 0 && q.length >= 3) {
          const allStops = await loadCachedStops(locale === 'ur' ? 'ur' : 'en', controller.signal);
          const fuzzyScored: { stop: AutocompleteStop; dist: number }[] = [];
          for (const stop of allStops) {
            let best = computeFuzzyDistance(q, stop.displayName || stop.name);
            if (stop.displayName && stop.displayName !== stop.name) {
              const d2 = computeFuzzyDistance(q, stop.name);
              if (d2 !== null && (best === null || d2 < best)) best = d2;
            }
            if (Array.isArray(stop.aliases)) {
              for (const alias of stop.aliases) {
                const ad = computeFuzzyDistance(q, alias);
                if (ad !== null && (best === null || ad < best)) best = ad;
              }
            }
            if (best !== null) fuzzyScored.push({ stop, dist: best });
          }
          fuzzyScored.sort(
            (a, b) =>
              a.dist - b.dist ||
              (b.stop.routeCount || 0) - (a.stop.routeCount || 0) ||
              a.stop.name.localeCompare(b.stop.name)
          );
          if (fuzzyScored.length > 0) {
            nextItems = fuzzyScored.slice(0, 6).map((x) => x.stop);
            nextDidYouMean = nextItems[0].displayName || nextItems[0].name;
          }
        }

        setItems(nextItems);
        setLandmarkItems(localLandmarks);
        setDidYouMean(nextDidYouMean);
        setActiveIndex(-1);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setItems([]);
          setLandmarkItems(localLandmarks);
          setDidYouMean(null);
          setError(true);
        }
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [value, locale, retryTick, onSelectLandmark]);

  function handleSelect(stop: AutocompleteStop) {
    onChange(stop.displayName || stop.name);
    onSelect(stop);
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleSelectLm(landmark: Landmark) {
    const labelText = isUrdu && landmark.nameUr ? landmark.nameUr : landmark.name;
    onChange(labelText);
    onSelectLandmark?.(landmark);
    setOpen(false);
    setActiveIndex(-1);
  }

  const totalOptions = landmarkItems.length + items.length;

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      if (value.trim().length >= 2) setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (totalOptions ? (prev + 1) % totalOptions : -1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        totalOptions ? (prev <= 0 ? totalOptions - 1 : prev - 1) : -1
      );
    } else if (e.key === 'Home') {
      e.preventDefault();
      if (totalOptions) setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      if (totalOptions) setActiveIndex(totalOptions - 1);
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault();
      if (activeIndex < landmarkItems.length) {
        handleSelectLm(landmarkItems[activeIndex]);
      } else {
        const stop = items[activeIndex - landmarkItems.length];
        if (stop) handleSelect(stop);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
    }
  }

  const showDropdown = open && value.trim().length >= 2;
  const activeId = activeIndex >= 0 && activeIndex < totalOptions ? `${listboxId}-opt-${activeIndex}` : undefined;

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1.5">
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-[var(--color-text)] text-start">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-activedescendant={activeId}
          aria-autocomplete="list"
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          onChange={(e) => {
            const nextVal = e.target.value;
            onChange(nextVal);
            if (nextVal.trim().length < 2) {
              setItems([]);
              setLandmarkItems([]);
              setDidYouMean(null);
              setLoading(false);
            }
            setOpen(true);
          }}
          onFocus={() => {
            if (value.trim().length >= 2) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className={`min-h-[46px] w-full rounded-[14px] border border-[#e0e5eb] bg-[#f8fafc] ps-3.5 py-2.5 text-sm font-medium text-[#0f131a] placeholder:font-normal placeholder:text-[#94a3b8] text-start transition-all focus:border-[#0476af] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0476af]/10 ${
            endAction ? (value ? 'pe-20' : 'pe-12') : 'pe-10'
          }`}
        />
        {(value || endAction) && (
          <div className="absolute end-1.5 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
            {value && (
              <button
                type="button"
                aria-label={t('clear')}
                onClick={() => {
                  onChange('');
                  setItems([]);
                  setLandmarkItems([]);
                  setDidYouMean(null);
                  setOpen(false);
                }}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[8px] text-[var(--color-muted)] hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            {endAction}
          </div>
        )}
      </div>

      {showDropdown && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute top-full z-30 mt-1 max-h-72 w-full overflow-auto rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] py-1 shadow-lg"
        >
          {loading ? (
            <li className="px-4 py-3 text-sm text-[var(--color-muted)]">{t('loading')}</li>
          ) : error && landmarkItems.length === 0 ? (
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
          ) : items.length === 0 && landmarkItems.length === 0 ? (
            <li className="px-4 py-3 text-sm text-[var(--color-muted)]">{t('noStopFound')}</li>
          ) : (
            <>
              {landmarkItems.map((lm, lIdx) => {
                const display = isUrdu && lm.nameUr ? lm.nameUr : lm.name;
                const isActive = lIdx === activeIndex;
                return (
                  <li
                    key={`lm-${lm.id}`}
                    id={`${listboxId}-opt-${lIdx}`}
                    role="option"
                    aria-selected={isActive}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectLm(lm);
                    }}
                    className={`flex min-h-[48px] cursor-pointer items-center justify-between gap-2 border-b border-[#f1f5f9] px-3.5 py-2 text-sm ${
                      isActive ? 'bg-sky-50 text-[#0476af]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Building2 className="h-4 w-4 shrink-0 text-[#0476af]" aria-hidden="true" />
                      <span className="truncate font-semibold text-[#0f131a]">
                        <HighlightMatch text={display} query={value} />
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-[#0476af]">
                      {tLandmarks('badge')}
                    </span>
                  </li>
                );
              })}
              {error && (
                <li
                  role="presentation"
                  className="flex items-center justify-between gap-2 border-b border-[#f1f5f9] bg-red-50/60 px-3.5 py-2 text-xs text-[var(--color-danger)]"
                >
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
              )}
              {didYouMean && (
                <li
                  role="presentation"
                  className="flex flex-wrap items-center gap-1.5 border-b border-sky-100 bg-sky-50/80 px-3.5 py-2 text-xs text-[#0f131a]"
                >
                  <span className="font-semibold text-[#5a6272]">{t('didYouMean')}</span>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      if (items[0]) handleSelect(items[0]);
                    }}
                    className="cursor-pointer rounded-full bg-[#0476af] px-2.5 py-0.5 text-xs font-bold text-white transition-colors hover:bg-[#03608f]"
                  >
                    {didYouMean}
                  </button>
                </li>
              )}
              {items.map((stop, idx) => {
                const optIdx = landmarkItems.length + idx;
                const display = stop.displayName || stop.name;
                const isActive = optIdx === activeIndex;
                const matchedAlias =
                  !display.toLowerCase().includes(value.trim().toLowerCase()) && stop.aliases?.length
                    ? stop.aliases.find((a) => a.toLowerCase().includes(value.trim().toLowerCase()))
                    : null;

                return (
                  <li
                    key={stop._id}
                    id={`${listboxId}-opt-${optIdx}`}
                    role="option"
                    aria-selected={isActive}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(stop);
                  }}
                  className={`flex min-h-[48px] cursor-pointer items-center justify-between gap-2 px-3.5 py-2 text-sm ${
                    isActive ? 'bg-teal-50 text-[var(--color-primary)]' : 'hover:bg-slate-50'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <MapPin className="h-4 w-4 shrink-0 text-[var(--color-muted)]" aria-hidden="true" />
                    <span className="truncate font-medium">
                      <HighlightMatch text={display} query={value} />
                      {matchedAlias && (
                        <span className="ms-1.5 text-xs text-[var(--color-muted)]">
                          ({matchedAlias})
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-[var(--color-muted)]">
                    {stop.routeCount}
                  </span>
                </li>
              );
            })}
            </>
          )}
        </ul>
      )}
    </div>
  );
}
