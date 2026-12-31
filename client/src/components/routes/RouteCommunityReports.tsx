'use client';

import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  Banknote,
  Check,
  CheckCircle2,
  Loader2,
  Send,
  ShieldCheck,
  X
} from 'lucide-react';
import { Link } from '@/i18n/routing';
import type { RouteCommunitySummary } from '@/types/transit';
import { getCommunityDisplayModel } from '@/utils/communityReportDisplay';

type ReportType = 'running' | 'route_changed' | 'fare_paid';

const REPORT_FARE_MIN_PKR = 10;
const REPORT_FARE_MAX_PKR = 500;
const REPORT_NOTE_MAX_CHARS = 200;
const BROWSER_ID_STORAGE_KEY = 'manzil_report_browser_id';
const SUBMITTED_STORAGE_KEY = 'manzil_route_reports_v1';
const BROWSER_ID_PATTERN = /^[a-zA-Z0-9-]{16,64}$/;

const ALL_TYPES: ReportType[] = ['running', 'route_changed', 'fare_paid'];

const reportListeners = new Set<() => void>();
let memoryBrowserId: string | null = null;
const memorySubmittedKeys = new Set<string>();

function getPktDateKey(timestampMs: number): string {
  // Pakistan Standard Time is UTC+5 year-round (no DST)
  const pktMs = timestampMs + 5 * 60 * 60 * 1000;
  return new Date(pktMs).toISOString().slice(0, 10);
}

function makeDayEntryKey(routeSlug: string, type: ReportType, pktDate: string): string {
  return `${routeSlug}:${type}:${pktDate}`;
}

function readSubmittedSet(): Set<string> {
  const result = new Set<string>(memorySubmittedKeys);
  try {
    const raw = window.localStorage.getItem(SUBMITTED_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === 'string') {
            result.add(item);
          }
        }
      }
    }
  } catch {
    // Ignore storage access or parse failures (e.g. strict private browsing).
  }
  return result;
}

function markSubmittedToday(routeSlug: string, type: ReportType, pktDate: string): void {
  const entry = makeDayEntryKey(routeSlug, type, pktDate);
  memorySubmittedKeys.add(entry);
  try {
    const next = readSubmittedSet();
    next.add(entry);
    // Keep only recent entries (last 7 days) so localStorage stays tiny.
    const cutoff = getPktDateKey(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const pruned = Array.from(next).filter((key) => {
      const datePart = key.split(':').pop() ?? '';
      return /^\d{4}-\d{2}-\d{2}$/.test(datePart) ? datePart >= cutoff : false;
    });
    window.localStorage.setItem(SUBMITTED_STORAGE_KEY, JSON.stringify(pruned));
  } catch {
    // In-memory tracking still prevents duplicate clicks in this tab.
  }
  for (const listener of reportListeners) {
    listener();
  }
}

function subscribeReports(callback: () => void): () => void {
  reportListeners.add(callback);
  const onStorage = (event: StorageEvent) => {
    if (event.key === SUBMITTED_STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    reportListeners.delete(callback);
    window.removeEventListener('storage', onStorage);
  };
}

function getOrCreateBrowserId(): string {
  try {
    const existing = window.localStorage.getItem(BROWSER_ID_STORAGE_KEY);
    if (existing && BROWSER_ID_PATTERN.test(existing)) {
      memoryBrowserId = existing;
      return existing;
    }
  } catch {
    // Fall back to in-memory random ID.
  }

  if (memoryBrowserId && BROWSER_ID_PATTERN.test(memoryBrowserId)) {
    return memoryBrowserId;
  }

  let generated = '';
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    generated = crypto.randomUUID();
  } else if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    generated = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  } else {
    generated = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  }

  memoryBrowserId = generated;
  try {
    window.localStorage.setItem(BROWSER_ID_STORAGE_KEY, generated);
  } catch {
    // Ignore storage write errors.
  }
  return generated;
}

interface RouteCommunityReportsProps {
  routeSlug: string;
  summary?: RouteCommunitySummary | null;
}

export function RouteCommunityReports({ routeSlug, summary }: RouteCommunityReportsProps) {
  const t = useTranslations('routeReports');
  const display = getCommunityDisplayModel(summary);
  const noteInputId = useId();
  const fareInputId = useId();
  const mountedAtRef = useRef<number | null>(null);

  useEffect(() => {
    mountedAtRef.current = performance.now();
  }, []);

  const submittedSnapshot = useSyncExternalStore(
    subscribeReports,
    () => {
      const today = getPktDateKey(Date.now());
      const submitted = readSubmittedSet();
      return ALL_TYPES.filter((type) =>
        submitted.has(makeDayEntryKey(routeSlug, type, today))
      ).join(',');
    },
    () => ''
  );

  const reportedToday = new Set<ReportType>(
    submittedSnapshot
      ? (submittedSnapshot.split(',').filter(Boolean) as ReportType[])
      : []
  );

  const [activePanel, setActivePanel] = useState<'route_changed' | 'fare_paid' | null>(null);
  const [note, setNote] = useState('');
  const [fareInput, setFareInput] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [submittingType, setSubmittingType] = useState<ReportType | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function closePanel() {
    setActivePanel(null);
    setErrorMessage(null);
  }

  async function submitReport(type: ReportType) {
    setStatusMessage(null);
    setErrorMessage(null);

    if (reportedToday.has(type)) {
      setStatusMessage(t('alreadyReported'));
      return;
    }

    let farePaid: number | undefined;
    if (type === 'fare_paid') {
      const trimmed = fareInput.trim();
      const parsed = Number(trimmed);
      if (
        !trimmed ||
        !Number.isInteger(parsed) ||
        parsed < REPORT_FARE_MIN_PKR ||
        parsed > REPORT_FARE_MAX_PKR
      ) {
        setErrorMessage(
          t('invalidFare', { min: REPORT_FARE_MIN_PKR, max: REPORT_FARE_MAX_PKR })
        );
        return;
      }
      farePaid = parsed;
    }

    const trimmedNote = type === 'route_changed' ? note.trim() : '';
    if (trimmedNote.length > REPORT_NOTE_MAX_CHARS) {
      setErrorMessage(t('invalidNote', { max: REPORT_NOTE_MAX_CHARS }));
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setErrorMessage(t('offlineError'));
      return;
    }

    const browserId = getOrCreateBrowserId();
    const elapsedMs = Math.max(
      0,
      Math.round(
        mountedAtRef.current !== null ? performance.now() - mountedAtRef.current : 0
      )
    );

    const payload: Record<string, unknown> = {
      routeSlug,
      type,
      browserId,
      hp: honeypot,
      elapsedMs
    };
    if (typeof farePaid === 'number') {
      payload.farePaid = farePaid;
    }
    if (trimmedNote) {
      payload.note = trimmedNote;
    }

    setSubmittingType(type);
    try {
      const res = await fetch('/api/route-reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        code?: string;
        pktDate?: string;
      } | null;

      const today = data?.pktDate || getPktDateKey(Date.now());

      if (res.ok && data?.ok) {
        markSubmittedToday(routeSlug, type, today);
        setStatusMessage(t('successMessage'));
        if (type === 'route_changed') {
          setNote('');
          setActivePanel(null);
        } else if (type === 'fare_paid') {
          setFareInput('');
          setActivePanel(null);
        }
        return;
      }

      if (res.status === 409 && data?.code === 'ALREADY_REPORTED') {
        markSubmittedToday(routeSlug, type, today);
        setStatusMessage(t('alreadyReported'));
        setActivePanel(null);
        return;
      }

      if (res.status === 429) {
        setErrorMessage(t('rateLimited'));
        return;
      }

      if (data?.code === 'INVALID_FARE') {
        setErrorMessage(
          t('invalidFare', { min: REPORT_FARE_MIN_PKR, max: REPORT_FARE_MAX_PKR })
        );
        return;
      }

      if (data?.code === 'INVALID_NOTE') {
        setErrorMessage(t('invalidNote', { max: REPORT_NOTE_MAX_CHARS }));
        return;
      }

      if (data?.code === 'INVALID_SUBMISSION') {
        setErrorMessage(t('tooFastError'));
        return;
      }

      setErrorMessage(t('serverError'));
    } catch {
      setErrorMessage(t('offlineError'));
    } finally {
      setSubmittingType(null);
    }
  }

  const isBusy = submittingType !== null;
  const runningDone = reportedToday.has('running');
  const changedDone = reportedToday.has('route_changed');
  const fareDone = reportedToday.has('fare_paid');

  return (
    <section
      aria-labelledby="community-reports-heading"
      className="card-clean space-y-4 p-5 sm:p-6"
    >
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <p className="font-mono-eyebrow text-[11px] font-bold text-[#0476af]">
              {t('eyebrow')}
            </p>
            <h2
              id="community-reports-heading"
              className="font-heading text-base font-bold text-[#0f131a] sm:text-lg"
            >
              {t('title')}
            </h2>
          </div>

          <span
            className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
              display.status.state === 'confirmed'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : display.status.state === 'changed'
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : 'border-[#e0e5eb] bg-[#f8fafc] text-[#5a6272]'
            }`}
          >
            {display.status.state === 'confirmed' ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : display.status.state === 'changed' ? (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {display.status.state === 'confirmed'
                ? display.status.daysAgo === 0
                  ? t('statusConfirmedToday')
                  : display.status.daysAgo === 1
                    ? t('statusConfirmedOneDay')
                    : t('statusConfirmedDays', { days: display.status.daysAgo })
                : display.status.state === 'changed'
                  ? t('statusChanged')
                  : t('statusUnconfirmed')}
            </span>
          </span>
        </div>

        {display.fare && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-100 bg-sky-50/70 px-3.5 py-2 text-xs text-[#0f131a]">
            <Banknote className="h-4 w-4 shrink-0 text-[#0476af]" aria-hidden="true" />
            <span className="font-bold text-[#0476af]">
              {display.fare.mode === 'single'
                ? t('reportedFareSingle', { amount: display.fare.amount })
                : t('reportedFareRange', { min: display.fare.min, max: display.fare.max })}
            </span>
            <span className="text-[#5a6272]">
              {t('reportedFareMeta', {
                count: display.fare.count,
                days: display.fare.windowDays
              })}
            </span>
          </div>
        )}

        <p className="text-xs leading-relaxed text-[#5a6272] sm:text-sm">
          {t('subtitle')}
        </p>
      </div>

      {/* Honeypot field — hidden from humans and assistive tech */}
      <div aria-hidden="true" className="pointer-events-none fixed -start-[9999px] h-px w-px overflow-hidden opacity-0">
        <label htmlFor={`${noteInputId}-hp`}>Leave empty</label>
        <input
          id={`${noteInputId}-hp`}
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>

      {/* 3 Primary Report Actions */}
      <div className="grid gap-2.5 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => submitReport('running')}
          disabled={isBusy || runningDone}
          className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border px-3.5 py-2.5 text-start text-xs font-semibold transition-colors sm:text-sm ${
            runningDone
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-emerald-200 bg-emerald-50/60 text-emerald-800 hover:border-emerald-300 hover:bg-emerald-50 disabled:opacity-60'
          }`}
        >
          {submittingType === 'running' ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
          ) : runningDone ? (
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span className="text-center leading-snug">
            {runningDone ? t('reportedTodayShort', { label: t('btnRunning') }) : t('btnRunning')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusMessage(null);
            setErrorMessage(null);
            setActivePanel((prev) => (prev === 'route_changed' ? null : 'route_changed'));
          }}
          disabled={isBusy || changedDone}
          aria-expanded={activePanel === 'route_changed'}
          className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border px-3.5 py-2.5 text-start text-xs font-semibold transition-colors sm:text-sm ${
            changedDone
              ? 'border-amber-200 bg-amber-50 text-amber-700'
              : activePanel === 'route_changed'
                ? 'border-amber-400 bg-amber-50 text-amber-900'
                : 'border-amber-200 bg-amber-50/60 text-amber-800 hover:border-amber-300 hover:bg-amber-50 disabled:opacity-60'
          }`}
        >
          {changedDone ? (
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span className="text-center leading-snug">
            {changedDone ? t('reportedTodayShort', { label: t('btnChanged') }) : t('btnChanged')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusMessage(null);
            setErrorMessage(null);
            setActivePanel((prev) => (prev === 'fare_paid' ? null : 'fare_paid'));
          }}
          disabled={isBusy || fareDone}
          aria-expanded={activePanel === 'fare_paid'}
          className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border px-3.5 py-2.5 text-start text-xs font-semibold transition-colors sm:text-sm ${
            fareDone
              ? 'border-sky-200 bg-sky-50 text-[#0476af]'
              : activePanel === 'fare_paid'
                ? 'border-[#0476af] bg-sky-50 text-[#0476af]'
                : 'border-[#0476af]/25 bg-sky-50/60 text-[#0476af] hover:border-[#0476af]/50 hover:bg-sky-50 disabled:opacity-60'
          }`}
        >
          {fareDone ? (
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <Banknote className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span className="text-center leading-snug">
            {fareDone ? t('reportedTodayShort', { label: t('btnFare') }) : t('btnFare')}
          </span>
        </button>
      </div>

      {/* Expandable Form: Route Changed */}
      {activePanel === 'route_changed' && !changedDone && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitReport('route_changed');
          }}
          className="space-y-3 rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={noteInputId}
              className="text-xs font-semibold text-[#0f131a] sm:text-sm"
            >
              {t('noteLabel')}
            </label>
            <span className="font-mono text-[11px] text-[#5a6272]" dir="ltr">
              {t('noteCounter', { count: note.length, max: REPORT_NOTE_MAX_CHARS })}
            </span>
          </div>
          <textarea
            id={noteInputId}
            rows={3}
            maxLength={REPORT_NOTE_MAX_CHARS}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('notePlaceholder')}
            className="w-full resize-none rounded-xl border border-[#d6dce4] bg-white px-3.5 py-2.5 text-sm text-[#0f131a] placeholder:text-[#8690a2] focus:border-[#0476af] focus:outline-none focus:ring-2 focus:ring-[#0476af]/15"
          />
          <p className="text-[11px] leading-relaxed text-[#5a6272]">{t('notePrivateHint')}</p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={isBusy}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-[#0476af] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#03608f] disabled:opacity-60 sm:flex-initial sm:text-sm"
            >
              {submittingType === 'route_changed' ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              )}
              <span>{submittingType === 'route_changed' ? t('submitting') : t('submit')}</span>
            </button>
            <button
              type="button"
              onClick={closePanel}
              disabled={isBusy}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#d6dce4] bg-white px-4 text-xs font-semibold text-[#5a6272] transition-colors hover:border-[#0f131a]/30 hover:text-[#0f131a] sm:text-sm"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('cancel')}</span>
            </button>
          </div>
        </form>
      )}

      {/* Expandable Form: I Paid This Fare */}
      {activePanel === 'fare_paid' && !fareDone && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitReport('fare_paid');
          }}
          className="space-y-3 rounded-2xl border border-sky-200/80 bg-sky-50/40 p-4"
        >
          <label
            htmlFor={fareInputId}
            className="block text-xs font-semibold text-[#0f131a] sm:text-sm"
          >
            {t('fareLabel')}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <input
                id={fareInputId}
                type="number"
                inputMode="numeric"
                min={REPORT_FARE_MIN_PKR}
                max={REPORT_FARE_MAX_PKR}
                step={1}
                required
                dir="ltr"
                value={fareInput}
                onChange={(e) => setFareInput(e.target.value)}
                placeholder={t('farePlaceholder')}
                className="min-h-[44px] w-full rounded-xl border border-[#d6dce4] bg-white px-3.5 pe-14 text-sm text-[#0f131a] placeholder:text-[#8690a2] focus:border-[#0476af] focus:outline-none focus:ring-2 focus:ring-[#0476af]/15"
              />
              <span
                dir="ltr"
                className="pointer-events-none absolute inset-y-0 end-3.5 flex items-center text-xs font-semibold text-[#5a6272]"
              >
                PKR
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-[#0476af] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#03608f] disabled:opacity-60 sm:flex-initial sm:text-sm"
              >
                {submittingType === 'fare_paid' ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                )}
                <span>{submittingType === 'fare_paid' ? t('submitting') : t('submit')}</span>
              </button>
              <button
                type="button"
                onClick={closePanel}
                disabled={isBusy}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#d6dce4] bg-white px-4 text-xs font-semibold text-[#5a6272] transition-colors hover:border-[#0f131a]/30 hover:text-[#0f131a] sm:text-sm"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('cancel')}</span>
              </button>
            </div>
          </div>
          <p className="text-[11px] leading-relaxed text-[#5a6272]">
            {t('fareHint', { min: REPORT_FARE_MIN_PKR, max: REPORT_FARE_MAX_PKR })}
          </p>
        </form>
      )}

      {/* Feedback */}
      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 sm:text-sm"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 sm:text-sm"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Privacy Notice */}
      <p className="flex items-start gap-1.5 border-t border-[#e0e5eb]/80 pt-3 text-[11px] leading-relaxed text-[#5a6272]">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0476af]" aria-hidden="true" />
        <span>
          {t.rich('privacyNote', {
            link: (chunks) => (
              <Link
                href="/privacy#community-route-reports"
                className="font-semibold text-[#0476af] underline underline-offset-2 hover:text-[#03608f]"
              >
                {chunks}
              </Link>
            )
          })}{' '}
          {t('statusDisclaimer')}
        </span>
      </p>
    </section>
  );
}
