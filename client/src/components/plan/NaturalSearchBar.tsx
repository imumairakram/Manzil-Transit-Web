'use client';

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  AlertTriangle,
  Loader2,
  MapPin,
  Mic,
  MicOff,
  Search,
  Sparkles,
  X
} from 'lucide-react';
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
  onResolveBoth: (from: MatchableStop, to: MatchableStop) => void;
  onResolveDestinationOnly: (to: MatchableStop) => void;
  onResolveOriginOnly: (from: MatchableStop) => void;
}

interface AmbiguousState {
  field: 'from' | 'to';
  query: string;
  candidates: MatchableStop[];
}

export function NaturalSearchBar({
  onResolveBoth,
  onResolveDestinationOnly,
  onResolveOriginOnly
}: NaturalSearchBarProps) {
  const t = useTranslations('voiceSearch');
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
  const [pendingFrom, setPendingFrom] = useState<MatchableStop | null>(null);
  const [pendingTo, setPendingTo] = useState<MatchableStop | null>(null);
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
        onResolveBoth(fromRes.stop, toRes.stop);
        return true;
      }

      // Destination only (e.g. "saddar jana hai" / "صدر جانا ہے")
      if (fromRes.status === 'missing' && toRes.status === 'matched' && toRes.stop) {
        const label = isUrdu && toRes.stop.nameUr ? toRes.stop.nameUr : toRes.stop.name;
        setFeedback({ kind: 'info', text: t('askStartingStop', { stop: label }) });
        onResolveDestinationOnly(toRes.stop);
        return true;
      }

      // Origin only (e.g. "from Nipa")
      if (toRes.status === 'missing' && fromRes.status === 'matched' && fromRes.stop) {
        const label = isUrdu && fromRes.stop.nameUr ? fromRes.stop.nameUr : fromRes.stop.name;
        setFeedback({ kind: 'info', text: t('askDestination', { stop: label }) });
        onResolveOriginOnly(fromRes.stop);
        return true;
      }

      // Ambiguous matches (up to 3 choices per side)
      const hasAmbiguous = fromRes.status === 'ambiguous' || toRes.status === 'ambiguous';
      if (hasAmbiguous) {
        if (fromRes.status === 'matched' && fromRes.stop) {
          setPendingFrom(fromRes.stop);
        }
        if (toRes.status === 'matched' && toRes.stop) {
          setPendingTo(toRes.stop);
        }
        if (fromRes.status === 'ambiguous' && fromRes.candidates.length > 0) {
          setAmbiguousFrom({
            field: 'from',
            query: fromRes.query || '',
            candidates: fromRes.candidates.slice(0, 3)
          });
        }
        if (toRes.status === 'ambiguous' && toRes.candidates.length > 0) {
          setAmbiguousTo({
            field: 'to',
            query: toRes.query || '',
            candidates: toRes.candidates.slice(0, 3)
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
        const parsed = parseNaturalQuery(trimmed, stops);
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
      setAmbiguousFrom(null);
      setPendingFrom(stop);
      const otherTo = pendingTo;
      if (otherTo) {
        setPendingFrom(null);
        setPendingTo(null);
        setFeedback(null);
        onResolveBoth(stop, otherTo);
      } else if (!ambiguousTo) {
        const label = isUrdu && stop.nameUr ? stop.nameUr : stop.name;
        setFeedback({ kind: 'info', text: t('askDestination', { stop: label }) });
        onResolveOriginOnly(stop);
      }
    } else {
      setAmbiguousTo(null);
      setPendingTo(stop);
      const otherFrom = pendingFrom;
      if (otherFrom) {
        setPendingFrom(null);
        setPendingTo(null);
        setFeedback(null);
        onResolveBoth(otherFrom, stop);
      } else if (!ambiguousFrom) {
        const label = isUrdu && stop.nameUr ? stop.nameUr : stop.name;
        setFeedback({ kind: 'info', text: t('askStartingStop', { stop: label }) });
        onResolveDestinationOnly(stop);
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
    <div className="mb-4 space-y-2.5 border-b border-[#e8edf3] pb-4 sm:mb-5 sm:pb-5">
      <form onSubmit={handleSubmit} className="space-y-2">
        <label
          htmlFor="natural-trip-search"
          className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0476af]"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t('label')}</span>
        </label>

        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94a3b8]"
              aria-hidden="true"
            />
            <input
              id="natural-trip-search"
              type="text"
              maxLength={200}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (feedback?.kind === 'error') setFeedback(null);
              }}
              placeholder={t('placeholder')}
              className="min-h-[46px] w-full rounded-full border border-[#e0e5eb] bg-[#f8fafc] py-2.5 pe-10 ps-10 text-sm text-[#0f131a] placeholder:text-[#94a3b8] transition-all focus:border-[#0476af] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0476af]/10"
            />
            {query && (
              <button
                type="button"
                aria-label={t('clear')}
                onClick={() => {
                  setQuery('');
                  setFeedback(null);
                  setAmbiguousFrom(null);
                  setAmbiguousTo(null);
                }}
                className="absolute end-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#94a3b8] transition-colors hover:bg-slate-200/70 hover:text-[#0f131a]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {speechSupported && (
            <button
              type="button"
              onClick={handleToggleMic}
              aria-label={listening ? t('micStop') : t('micStart')}
              aria-pressed={listening}
              title={listening ? t('micStop') : t('micStart')}
              className={`inline-flex h-[46px] w-[46px] shrink-0 cursor-pointer items-center justify-center rounded-full border transition-all ${
                listening
                  ? 'animate-pulse border-red-400 bg-red-600 text-white shadow-md shadow-red-600/25'
                  : 'border-[#e0e5eb] bg-white text-[#0476af] hover:border-[#0476af] hover:bg-sky-50'
              }`}
            >
              {listening ? (
                <MicOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Mic className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}

          <button
            type="submit"
            disabled={searching || !query.trim()}
            className="inline-flex min-h-[46px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#0476af] px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-[#0476af]/25 transition-all hover:bg-[#03608f] disabled:cursor-not-allowed disabled:opacity-55 sm:px-5 sm:text-sm"
          >
            {searching ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <span className="hidden sm:inline">{t('submit')}</span>
            )}
            {!searching && <Search className="h-4 w-4 sm:hidden" aria-hidden="true" />}
          </button>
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
              {t('ambiguousFrom', { query: ambiguousFrom.query })}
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
              {t('ambiguousTo', { query: ambiguousTo.query })}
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
