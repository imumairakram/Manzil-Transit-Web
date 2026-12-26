'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  ArrowRight,
  ArrowUpDown,
  Building2,
  MapPin,
  X
} from 'lucide-react';
import { useRouter } from '@/i18n/routing';
import { KARACHI_LANDMARKS, type Landmark } from '@/data/landmarks';
import { searchLandmarks } from '@/utils/landmarks';
import type { AutocompleteStop } from '@/types/transit';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5000/api/v1';

interface TicketFieldProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (val: string) => void;
  onSelectStop: (stop: AutocompleteStop) => void;
  onSelectLandmark: (landmark: Landmark) => void;
}

function TicketStopField({
  id,
  label,
  placeholder,
  value,
  onChange,
  onSelectStop,
  onSelectLandmark
}: TicketFieldProps) {
  const locale = useLocale();
  const isUrdu = locale === 'ur';
  const tLandmarks = useTranslations('landmarks');
  const listboxId = useId();

  const [open, setOpen] = useState(false);
  const [stops, setStops] = useState<AutocompleteStop[]>([]);
  const [landmarks, setLandmarks] = useState<Landmark[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    const q = value.trim();
    if (q.length < 2) return;

    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const matchedLandmarks = searchLandmarks(q, {
        landmarks: KARACHI_LANDMARKS,
        limit: 3
      });

      try {
        const res = await fetch(
          `${API_BASE}/stops/autocomplete?q=${encodeURIComponent(q)}&limit=6&lang=${locale}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error('Autocomplete failed');
        const data = await res.json();
        const nextStops: AutocompleteStop[] = data.stops || data.suggestions || [];
        setStops(nextStops);
        setLandmarks(matchedLandmarks);
        setActiveIndex(-1);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setStops([]);
          setLandmarks(matchedLandmarks);
        }
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [value, locale]);

  const totalOptions = landmarks.length + stops.length;
  const showDropdown = open && value.trim().length >= 2 && totalOptions > 0;

  function pickStop(stop: AutocompleteStop) {
    onChange(stop.displayName || stop.name);
    onSelectStop(stop);
    setOpen(false);
    setActiveIndex(-1);
  }

  function pickLandmark(lm: Landmark) {
    onChange(isUrdu && lm.nameUr ? lm.nameUr : lm.name);
    onSelectLandmark(lm);
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!showDropdown) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % totalOptions);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? totalOptions - 1 : prev - 1));
    } else if (e.key === 'Escape') {
      setOpen(false);
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault();
      if (activeIndex < landmarks.length) {
        pickLandmark(landmarks[activeIndex]);
      } else {
        pickStop(stops[activeIndex - landmarks.length]);
      }
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <label
        htmlFor={id}
        className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#5a6272]"
      >
        {label}
      </label>

      <div className="relative flex items-center">
        <input
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-autocomplete="list"
          placeholder={placeholder}
          value={value}
          onChange={(e) => {
            const next = e.target.value;
            onChange(next);
            if (next.trim().length < 2) {
              setStops([]);
              setLandmarks([]);
            }
            setOpen(true);
          }}
          onFocus={() => {
            if (value.trim().length >= 2) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className="w-full border-0 bg-transparent py-1.5 pe-9 ps-0 text-start font-bold leading-tight text-[#0f131a] placeholder:font-semibold placeholder:text-[#98a2b3] focus:outline-none focus:ring-0"
          style={{ fontSize: 'clamp(1.2rem, 2.2vw, 1.45rem)' }}
        />

        {value && (
          <button
            type="button"
            aria-label="Clear"
            onClick={() => {
              onChange('');
              setStops([]);
              setLandmarks([]);
              setOpen(false);
            }}
            className="absolute end-0 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#64748b] transition-colors hover:bg-slate-100 hover:text-[#0f131a]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {showDropdown && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute inset-x-0 top-full z-40 mt-2 max-h-60 overflow-auto rounded-2xl bg-white py-1.5 shadow-xl"
          style={{ border: '1px solid #e0e5eb' }}
        >
          {landmarks.map((lm, i) => {
            const display = isUrdu && lm.nameUr ? lm.nameUr : lm.name;
            return (
              <li
                key={`lm-${lm.id}`}
                role="option"
                aria-selected={i === activeIndex}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pickLandmark(lm);
                }}
                className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-2 px-3.5 py-2 text-sm ${
                  i === activeIndex ? 'bg-sky-50 text-[#0476af]' : 'hover:bg-slate-50'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2 font-semibold text-[#0f131a]">
                  <Building2 className="h-4 w-4 shrink-0 text-[#0476af]" aria-hidden="true" />
                  <span className="truncate">{display}</span>
                </span>
                <span className="shrink-0 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-[#0476af]">
                  {tLandmarks('badge')}
                </span>
              </li>
            );
          })}
          {stops.map((stop, idx) => {
            const optIdx = landmarks.length + idx;
            return (
              <li
                key={stop._id}
                role="option"
                aria-selected={optIdx === activeIndex}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pickStop(stop);
                }}
                className={`flex min-h-[44px] cursor-pointer items-center gap-2 px-3.5 py-2 text-sm ${
                  optIdx === activeIndex ? 'bg-sky-50 text-[#0476af]' : 'hover:bg-slate-50'
                }`}
              >
                <MapPin className="h-4 w-4 shrink-0 text-[#64748b]" aria-hidden="true" />
                <span className="truncate font-medium text-[#0f131a]">
                  {stop.displayName || stop.name}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function HeroTripCard() {
  const t = useTranslations('home');
  const router = useRouter();

  const [fromVal, setFromVal] = useState('');
  const [toVal, setToVal] = useState('');
  const [fromSlug, setFromSlug] = useState('');
  const [toSlug, setToSlug] = useState('');

  function handleSwap() {
    setFromVal(toVal);
    setToVal(fromVal);
    setFromSlug(toSlug);
    setToSlug(fromSlug);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const qs = new URLSearchParams();
    const fromParam = fromSlug || fromVal.trim();
    const toParam = toSlug || toVal.trim();
    if (fromParam) qs.set('from', fromParam);
    if (toParam) qs.set('to', toParam);
    const query = qs.toString();
    router.push(query ? `/plan?${query}` : '/plan');
  }

  return (
    <div className="w-full">
      {/* Boarding-Pass Ticket Card */}
      <form
        onSubmit={handleSubmit}
        className="relative rounded-[26px] bg-white sm:rounded-[28px]"
        style={{
          border: '1px solid #e6ebf1',
          boxShadow: '0 24px 64px -22px rgba(15, 19, 26, 0.12)'
        }}
      >
        {/* Top Metadata Strip */}
        <div
          className="flex items-center justify-between px-5 py-3 sm:px-6 sm:py-3.5"
          style={{ borderBottom: '1px solid #edf1f5' }}
        >
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#5a6272]">
            {t('heroCardEyebrow')}
          </span>
          <span className="font-mono text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#0476af]">
            {t('heroCardBrandTag')}
          </span>
        </div>

        {/* Borderless FROM / TO Input Zone */}
        <div className="relative px-5 pb-2.5 pt-4 sm:px-6 sm:pb-3 sm:pt-5">
          <div className="relative z-20 pb-2.5">
            <TicketStopField
              id="hero-from"
              label={t('fromLabel')}
              placeholder={t('heroInputFromPlaceholder')}
              value={fromVal}
              onChange={(v) => {
                setFromVal(v);
                setFromSlug('');
              }}
              onSelectStop={(s) => setFromSlug(s.slug)}
              onSelectLandmark={(lm) => setFromSlug(lm.stopSlugs[0] ?? '')}
            />
          </div>

          {/* Hairline Divider with Floating Swap Circle */}
          <div className="relative z-10 flex items-center">
            <div
              aria-hidden="true"
              className="h-px flex-1"
              style={{ backgroundColor: '#e8edf3' }}
            />
            <button
              type="button"
              onClick={handleSwap}
              aria-label={t('heroCardSwap')}
              title={t('heroCardSwap')}
              className="ms-3 inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#0f131a] transition-all hover:rotate-180 hover:text-[#0476af] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0476af] sm:h-11 sm:w-11"
              style={{
                backgroundColor: '#f4f7fa',
                border: '1px solid #e0e5eb'
              }}
            >
              <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="relative z-10 pt-2">
            <TicketStopField
              id="hero-to"
              label={t('toLabel')}
              placeholder={t('heroInputToPlaceholder')}
              value={toVal}
              onChange={(v) => {
                setToVal(v);
                setToSlug('');
              }}
              onSelectStop={(s) => setToSlug(s.slug)}
              onSelectLandmark={(lm) => setToSlug(lm.stopSlugs[0] ?? '')}
            />
          </div>
        </div>

        {/* Dashed Ticket Tear Line with Side Cutout Notches */}
        <div aria-hidden="true" className="relative flex h-5 items-center">
          <span
            className="absolute -start-[11px] h-[20px] w-[20px] rounded-full"
            style={{
              backgroundColor: '#f7f9fc',
              borderInlineEnd: '1px solid #e6ebf1'
            }}
          />
          <div
            className="mx-5 flex-1"
            style={{ borderTop: '2px dashed #dde3ea' }}
          />
          <span
            className="absolute -end-[11px] h-[20px] w-[20px] rounded-full"
            style={{
              backgroundColor: '#f7f9fc',
              borderInlineStart: '1px solid #e6ebf1'
            }}
          />
        </div>

        {/* Full-Width Primary CTA */}
        <div className="px-5 pb-5 pt-1.5 sm:px-6 sm:pb-6">
          <button
            type="submit"
            className="flex w-full cursor-pointer items-center justify-between rounded-2xl bg-[#0476af] px-5 text-[15px] font-bold text-white shadow-lg shadow-[#0476af]/25 transition-colors hover:bg-[#03608f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0476af] focus-visible:ring-offset-2 sm:px-6 sm:text-[16px]"
            style={{ minHeight: '50px' }}
          >
            <span>{t('heroCardCta')}</span>
            <ArrowRight className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
          </button>
        </div>
      </form>
    </div>
  );
}
