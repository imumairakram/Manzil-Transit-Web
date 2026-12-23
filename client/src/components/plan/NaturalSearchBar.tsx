'use client';

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  AlertTriangle,
  ArrowRight,
  Loader2,
  MapPin,
  Mic,
  MicOff,
  Search,
  X
} from 'lucide-react';
import { KARACHI_LANDMARKS, type Landmark } from '@/data/landmarks';
import {
  parseNaturalQuery,
  type MatchableStop,
  type StopMatchResult
} from '@/utils/naturalQueryParser';

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5000/api/v1';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

const noopSubscribe = () => () => {};

interface NaturalSearchBarProps {
  onResolveBoth: (
    from: MatchableStop,
    to: MatchableStop,
    meta?: { fromLandmark?: Landmark | null; toLandmark?: Landmark | null }
  ) => void;
  onResolveDestinationOnly: (to: MatchableStop, toLandmark?: Landmark | null) => void;
  onResolveOriginOnly: (from: MatchableStop, fromLandmark?: Landmark | null) => void;
}

interface AmbiguousState {
  field: 'from' | 'to';
  query: string;
  candidates: MatchableStop[];
  landmark?: Landmark | null;
}

export function NaturalSearchBar({
  onResolveBoth,
  onResolveDestinationOnly,
  onResolveOriginOnly
}: NaturalSearchBarProps) {
  const t = useTranslations('voiceSearch');
  const tLandmarks = useTranslations('landmarks');
  const locale = useLocale();
  const isUrdu = locale === 'ur';
  const lang = isUrdu ? 'ur' : 'en';

  const speechSupported = useSyncExternalStore(
    noopSubscribe,
    () => Boolean(getSpeechRecognitionCtor()),
    () => false
  );

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [listening, setListening] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: 'info' | 'error';
    text: string;
  } | null>(null);
  const [pendingFrom, setPendingFrom] = useState<{ stop: MatchableStop; landmark?: Landmark | null } | null>(null);
  const [pendingTo, setPendingTo] = useState<{ stop: MatchableStop; landmark?: Landmark | null } | null>(null);
  const [ambiguousFrom, setAmbiguousFrom] = useState<AmbiguousState | null>(null);
  const [ambiguousTo, setAmbiguousTo] = useState<AmbiguousState | null>(null);

  const stopsCacheRef = useRef<MatchableStop[] | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const loadStops = useCallback(async (): Promise<MatchableStop[] | null> => {
    if (stopsCacheRef.current && stopsCacheRef.current.length > 0) {
      return stopsCacheRef.current;
    }
    try {
      const res = await fetch(`${API_BASE}/stops?lang=${lang}`);
      if (!res.ok) return null;
      const json = await res.json();
      const list = Array.isArray(json.stops) ? (json.stops as MatchableStop[]) : [];
      stopsCacheRef.current = list;
      return list;
    } catch {
      return null;
    }
  }, [lang]);

  const applyResolvedStops = useCallback(
    (fromRes: StopMatchResult, toRes: StopMatchResult): boolean => {
      setAmbiguousFrom(null);
      setAmbiguousTo(null);
      setPendingFrom(null);
      setPendingTo(null);

      // Both matched cleanly -> fill From & To and run planner immediately
      if (fromRes.status === 'matched' && fromRes.stop && toRes.status === 'matched' && toRes.stop) {
        setFeedback(null);
        onResolveBoth(fromRes.stop, toRes.stop, {
          fromLandmark: fromRes.landmark ?? null,
          toLandmark: toRes.landmark ?? null
        });
        return true;
      }

      // Destination only (e.g. "saddar jana hai" / "صدر جانا ہے")
      if (fromRes.status === 'missing' && toRes.status === 'matched' && toRes.stop) {
        const label = isUrdu && toRes.stop.nameUr ? toRes.stop.nameUr : toRes.stop.name;
        setFeedback({ kind: 'info', text: t('askStartingStop', { stop: label }) });
        onResolveDestinationOnly(toRes.stop, toRes.landmark ?? null);
        return true;
      }

      // Origin only (e.g. "from Nipa")
      if (toRes.status === 'missing' && fromRes.status === 'matched' && fromRes.stop) {
        const label = isUrdu && fromRes.stop.nameUr ? fromRes.stop.nameUr : fromRes.stop.name;
        setFeedback({ kind: 'info', text: t('askDestination', { stop: label }) });
        onResolveOriginOnly(fromRes.stop, fromRes.landmark ?? null);
        return true;
      }

      // Ambiguous matches (up to 3 choices per side)
      const hasAmbiguous = fromRes.status === 'ambiguous' || toRes.status === 'ambiguous';
      if (hasAmbiguous) {
        if (fromRes.status === 'matched' && fromRes.stop) {
          setPendingFrom({ stop: fromRes.stop, landmark: fromRes.landmark ?? null });
        }
        if (toRes.status === 'matched' && toRes.stop) {
          setPendingTo({ stop: toRes.stop, landmark: toRes.landmark ?? null });
        }
        if (fromRes.status === 'ambiguous' && fromRes.candidates.length > 0) {
          setAmbiguousFrom({
            field: 'from',
            query: fromRes.query || '',
            candidates: fromRes.candidates.slice(0, 3),
            landmark: fromRes.landmark ?? null
          });
        }
        if (toRes.status === 'ambiguous' && toRes.candidates.length > 0) {
          setAmbiguousTo({
            field: 'to',
            query: toRes.query || '',
            candidates: toRes.candidates.slice(0, 3),
            landmark: toRes.landmark ?? null
          });
        }
        // If one side was ambiguous and the other side was missing, prompt once chosen
        setFeedback(null);
        return true;
      }

      return false;
    },
    [isUrdu, onResolveBoth, onResolveDestinationOnly, onResolveOriginOnly, t]
  );

  const runSearch = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim().slice(0, 200);
      if (!trimmed) return;

      setSearching(true);
      setFeedback(null);
      setAmbiguousFrom(null);
      setAmbiguousTo(null);
      setPendingFrom(null);
      setPendingTo(null);

      try {
        const stops = await loadStops();
        if (!stops) {
          setFeedback({ kind: 'error', text: t('loadError') });
          return;
        }

        // 1. Always try pure rule-based parser FIRST (zero LLM cost, works without any API key)
        const parsed = parseNaturalQuery(trimmed, stops, KARACHI_LANDMARKS);
        if (!parsed.needsLlmFallback) {
          const handled = applyResolvedStops(parsed.from, parsed.to);
          if (handled) return;
        }

        // 2. Only when rules fail, call server-side POST /api/v1/parse-query
        try {
          const res = await fetch(`${API_BASE}/parse-query`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: trimmed, lang })
          });

          if (res.status === 429) {
            setFeedback({ kind: 'error', text: t('rateLimited') });
            return;
          }

          if (res.ok) {
            const json = await res.json();
            if (json.ok && json.from && json.to) {
              const handled = applyResolvedStops(json.from, json.to);
              if (handled) return;
            }
          }
        } catch {
          // Graceful fallback below if backend LLM endpoint is unreachable
        }

        setFeedback({ kind: 'info', text: t('notUnderstood') });
      } finally {
        setSearching(false);
      }
    },
    [applyResolvedStops, lang, loadStops, t]
  );

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    runSearch(query);
  }

  function handlePickCandidate(field: 'from' | 'to', stop: MatchableStop) {
    if (field === 'from') {
      const lm = ambiguousFrom?.landmark ?? null;
      setAmbiguousFrom(null);
      setPendingFrom({ stop, landmark: lm });
      const otherTo = pendingTo;
      if (otherTo) {
        setPendingFrom(null);
        setPendingTo(null);
        setFeedback(null);
        onResolveBoth(stop, otherTo.stop, {
          fromLandmark: lm,
          toLandmark: otherTo.landmark ?? null
        });
      } else if (!ambiguousTo) {
        const label = isUrdu && stop.nameUr ? stop.nameUr : stop.name;
        setFeedback({ kind: 'info', text: t('askDestination', { stop: label }) });
        onResolveOriginOnly(stop, lm);
      }
    } else {
      const lm = ambiguousTo?.landmark ?? null;
      setAmbiguousTo(null);
      setPendingTo({ stop, landmark: lm });
      const otherFrom = pendingFrom;
      if (otherFrom) {
        setPendingFrom(null);
        setPendingTo(null);
        setFeedback(null);
        onResolveBoth(otherFrom.stop, stop, {
          fromLandmark: otherFrom.landmark ?? null,
          toLandmark: lm
        });
      } else if (!ambiguousFrom) {
        const label = isUrdu && stop.nameUr ? stop.nameUr : stop.name;
        setFeedback({ kind: 'info', text: t('askStartingStop', { stop: label }) });
        onResolveDestinationOnly(stop, lm);
      }
    }
  }

  function stopListening() {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore if already stopped
      }
    }
    setListening(false);
  }

  function handleToggleMic() {
    if (listening) {
      stopListening();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    setFeedback(null);
    setAmbiguousFrom(null);
    setAmbiguousTo(null);

    const recognition = new Ctor();
    recognition.lang = isUrdu ? 'ur-PK' : 'en-IN';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    let latestFinal = '';

    recognition.onresult = (event) => {
      let interim = '';
      let finalText = '';
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0]?.transcript || '';
        if (result.isFinal) {
          finalText += `${transcript} `;
        } else {
          interim += transcript;
        }
      }

      const display = (finalText || interim).trim().slice(0, 200);
      if (display) {
        // Put transcript directly into the editable box so user can review/edit it
        setQuery(display);
      }
      if (finalText.trim()) {
        latestFinal = finalText.trim().slice(0, 200);
      }
    };

    recognition.onerror = (event) => {
      setListening(false);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setFeedback({ kind: 'error', text: t('permissionDenied') });
      } else if (event.error === 'no-speech') {
        setFeedback({ kind: 'info', text: t('noSpeech') });
      } else if (event.error !== 'aborted') {
        setFeedback({ kind: 'error', text: t('micError') });
      }
    };

    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
      if (latestFinal) {
        runSearch(latestFinal);
      }
    };

    recognitionRef.current = recognition;
    try {
      setListening(true);
      recognition.start();
    } catch {
      setListening(false);
      recognitionRef.current = null;
      setFeedback({ kind: 'error', text: t('micError') });
    }
  }

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore cleanup errors
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  return (
    <div className="mb-3.5 space-y-2 border-b border-[#e8edf3] pb-3.5 sm:mb-5 sm:space-y-2.5 sm:pb-5">
      <form onSubmit={handleSubmit} className="space-y-1.5 sm:space-y-2.5">
        <label
          htmlFor="natural-trip-search"
          className="block text-[11px] font-bold uppercase tracking-wider text-[#1e293b] sm:text-xs"
        >
          {t('label')}
        </label>

        <div className="flex items-center gap-2 sm:gap-2.5">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748b] sm:start-4"
              aria-hidden="true"
            />
            <input
              id="natural-trip-search"
              type="text"
              enterKeyHint="search"
              maxLength={200}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (feedback?.kind === 'error') setFeedback(null);
              }}
              placeholder={t('placeholder')}
              className={`min-h-[44px] w-full rounded-full border border-[#cbd5e1] bg-white py-2 ps-10 text-xs text-[#0f131a] placeholder:text-[#64748b] shadow-2xs transition-all focus:border-[#0476af] focus:outline-none focus:ring-4 focus:ring-[#0476af]/10 sm:min-h-[48px] sm:py-2.5 sm:ps-11 sm:text-sm ${
                query ? 'pe-20' : 'pe-3.5 sm:pe-4'
              }`}
            />

            {query && (
              <div className="absolute end-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
                <button
                  type="button"
                  aria-label={t('clear')}
                  onClick={() => {
                    setQuery('');
                    setFeedback(null);
                    setAmbiguousFrom(null);
                    setAmbiguousTo(null);
                  }}
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#94a3b8] transition-colors hover:bg-slate-100 hover:text-[#0f131a]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="submit"
                  disabled={searching}
                  aria-label={t('submit')}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#0476af] text-white transition-colors hover:bg-[#03608f] disabled:opacity-60"
                >
                  {searching ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                  )}
                </button>
              </div>
            )}
          </div>

          {speechSupported && (
            <button
              type="button"
              onClick={handleToggleMic}
              aria-label={listening ? t('micStop') : t('micStart')}
              aria-pressed={listening}
              title={listening ? t('micStop') : t('micStart')}
              className={`inline-flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full border transition-all sm:h-[46px] sm:w-[46px] ${
                listening
                  ? 'animate-pulse border-red-400 bg-red-600 text-white shadow-md shadow-red-600/25'
                  : 'border-[#9cc5da] bg-[#e9f5fb] text-[#0f3d56] hover:border-[#0476af] hover:bg-[#d8eef9]'
              }`}
            >
              {listening ? (
                <MicOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Mic className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </form>

      {/* Live Speech Listening Status */}
      <div aria-live="polite" className="space-y-2">
        {listening && (
          <p className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-medium text-red-700">
            <span className="h-2 w-2 rounded-full bg-red-600" aria-hidden="true" />
            <span>{t('listening')}</span>
          </p>
        )}

        {feedback && (
          <div
            role={feedback.kind === 'error' ? 'alert' : 'status'}
            className={`flex items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-medium leading-relaxed ${
              feedback.kind === 'error'
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-sky-200 bg-sky-50/70 text-[#0f131a]'
            }`}
          >
            {feedback.kind === 'error' && (
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Ambiguous Origin Choices (max 3) */}
        {ambiguousFrom && (
          <div className="space-y-1.5 rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
            <p className="text-xs font-semibold text-amber-950">
              {ambiguousFrom.landmark
                ? tLandmarks('chooseStop', {
                    landmark:
                      isUrdu && ambiguousFrom.landmark.nameUr
                        ? ambiguousFrom.landmark.nameUr
                        : ambiguousFrom.landmark.name
                  })
                : t('ambiguousFrom', { query: ambiguousFrom.query })}
            </p>
            <div className="flex flex-wrap gap-2">
              {ambiguousFrom.candidates.map((stop) => (
                <button
                  key={`amb-from-${stop.slug}`}
                  type="button"
                  onClick={() => handlePickCandidate('from', stop)}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border border-amber-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af] hover:bg-sky-50 hover:text-[#0476af]"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#0476af]" aria-hidden="true" />
                  <span>{isUrdu && stop.nameUr ? stop.nameUr : stop.displayName || stop.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Ambiguous Destination Choices (max 3) */}
        {ambiguousTo && (
          <div className="space-y-1.5 rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
            <p className="text-xs font-semibold text-amber-950">
              {ambiguousTo.landmark
                ? tLandmarks('chooseStop', {
                    landmark:
                      isUrdu && ambiguousTo.landmark.nameUr
                        ? ambiguousTo.landmark.nameUr
                        : ambiguousTo.landmark.name
                  })
                : t('ambiguousTo', { query: ambiguousTo.query })}
            </p>
            <div className="flex flex-wrap gap-2">
              {ambiguousTo.candidates.map((stop) => (
                <button
                  key={`amb-to-${stop.slug}`}
                  type="button"
                  onClick={() => handlePickCandidate('to', stop)}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border border-amber-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0f131a] transition-colors hover:border-[#0476af] hover:bg-sky-50 hover:text-[#0476af]"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#0476af]" aria-hidden="true" />
                  <span>{isUrdu && stop.nameUr ? stop.nameUr : stop.displayName || stop.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
