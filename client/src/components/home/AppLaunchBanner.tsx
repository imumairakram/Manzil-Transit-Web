'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AlertCircle, ArrowRight, Check, Loader2, Smartphone } from 'lucide-react';
import { Link } from '@/i18n/routing';

type FormStatus = 'idle' | 'pending' | 'success' | 'error';

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AppLaunchBanner() {
  const t = useTranslations('home');
  const locale = useLocale();
  const emailId = useId();
  const errorId = useId();
  const hpId = useId();

  const [email, setEmail] = useState('');
  const [hp, setHp] = useState('');
  const [status, setStatus] = useState<FormStatus>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const mountedAtRef = useRef<number | null>(null);

  useEffect(() => {
    mountedAtRef.current = performance.now();
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status === 'pending') return;

    const trimmed = email.trim();
    if (!trimmed || trimmed.length > 254 || !SIMPLE_EMAIL_RE.test(trimmed)) {
      setStatus('error');
      setErrorMessage(t('appErrorInvalidEmail'));
      return;
    }

    setStatus('pending');
    setErrorMessage('');

    const elapsedMs =
      mountedAtRef.current !== null
        ? Math.round(performance.now() - mountedAtRef.current)
        : 0;

    try {
      const response = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmed,
          locale: locale === 'ur' ? 'ur' : 'en',
          hp,
          elapsedMs
        })
      });

      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        code?: string;
      } | null;

      if (response.ok && data?.ok === true) {
        setStatus('success');
        setErrorMessage('');
        return;
      }

      const code = data?.code;
      if (code === 'INVALID_EMAIL') {
        setErrorMessage(t('appErrorInvalidEmail'));
      } else if (code === 'RATE_LIMITED' || response.status === 429) {
        setErrorMessage(t('appErrorRateLimited'));
      } else if (code === 'INVALID_SUBMISSION') {
        setErrorMessage(t('appErrorTooFast'));
      } else {
        setErrorMessage(t('appErrorServer'));
      }
      setStatus('error');
    } catch {
      setErrorMessage(t('appErrorNetwork'));
      setStatus('error');
    }
  }

  const isPending = status === 'pending';
  const isError = status === 'error';
  const isSuccess = status === 'success';

  return (
    <section className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div
        className="relative overflow-hidden rounded-[24px] border border-white/10 px-5 py-9 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.45)] sm:rounded-[32px] sm:px-12 sm:py-16 lg:px-16"
        style={{
          background:
            'radial-gradient(620px 440px at 94% 12%, rgba(4, 118, 175, 0.48), rgba(4, 118, 175, 0.14) 48%, transparent 74%), radial-gradient(460px 320px at 100% 100%, rgba(14, 165, 233, 0.16), transparent 65%), #0a0d12'
        }}
      >
        <div className="relative z-10 flex flex-col justify-between gap-6 sm:gap-10 lg:flex-row lg:items-center">
          {/* Left Side: Android App Coming Soon */}
          <div className="max-w-xl min-w-0 space-y-3 text-start sm:space-y-4">
            <p className="font-mono-eyebrow inline-flex items-center gap-2 text-[#38bdf8]">
              <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t('appEyebrow')}</span>
            </p>

            <h2 className="font-heading text-2xl font-bold leading-[1.12] tracking-tight text-white sm:text-3xl lg:text-[34px]">
              {t('appTitle')}
            </h2>

            <p className="max-w-lg text-sm leading-relaxed text-white/70 sm:text-[15px]">
              <span className="sm:hidden">{t('appDescShort')}</span>
              <span className="hidden sm:inline">{t('appDesc')}</span>
            </p>
          </div>

          {/* Right Side: Email Alert Field + Signature Pill CTA */}
          <div className="w-full min-w-0 max-w-md shrink-0 space-y-2 text-start">
            <div aria-live="polite" aria-atomic="true">
              {isSuccess ? (
                <div
                  role="status"
                  className="flex min-h-[52px] items-center gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-500/15 px-5 py-4 text-sm font-medium leading-relaxed text-emerald-200 backdrop-blur-md"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-400/20 text-emerald-300">
                    <Check className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 break-words">{t('appSuccess')}</span>
                </div>
              ) : null}
            </div>

            {!isSuccess && (
              <form
                onSubmit={handleSubmit}
                noValidate
                className="relative flex flex-col gap-3 sm:flex-row sm:items-center"
              >
                <label htmlFor={emailId} className="sr-only">
                  {t('appEmailLabel')}
                </label>

                <input
                  id={emailId}
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  required
                  value={email}
                  disabled={isPending}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (isError) {
                      setStatus('idle');
                      setErrorMessage('');
                    }
                  }}
                  placeholder={t('appEmailPlaceholder')}
                  aria-invalid={isError ? true : undefined}
                  aria-describedby={isError ? errorId : undefined}
                  className={`min-h-[52px] w-full min-w-0 flex-1 rounded-full border bg-white/10 px-5 py-3 text-start text-sm text-white placeholder:text-white/55 backdrop-blur-md transition-colors focus:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] disabled:cursor-not-allowed disabled:opacity-60 ${
                    isError
                      ? 'border-rose-400/80 focus:border-rose-300'
                      : 'border-white/20 focus:border-[#38bdf8]'
                  }`}
                />

                {/* Hidden honeypot field to catch automated form submissions */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -z-10 h-px w-px overflow-hidden opacity-0"
                >
                  <label htmlFor={hpId}>Website</label>
                  <input
                    id={hpId}
                    type="text"
                    name="hp"
                    tabIndex={-1}
                    autoComplete="off"
                    value={hp}
                    onChange={(e) => setHp(e.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex min-h-[52px] w-full shrink-0 items-center justify-center gap-2 rounded-full bg-[#0476af] px-6 py-2 text-sm font-semibold text-white shadow-lg shadow-[#0476af]/30 transition-all hover:bg-[#0588c9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-not-allowed disabled:opacity-75 sm:w-auto sm:min-w-[144px] sm:gap-3 sm:pe-2 sm:ps-5"
                >
                  {isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin sm:hidden" aria-hidden="true" />
                  ) : null}
                  <span className="break-words">
                    {isPending ? t('appSubmittingBtn') : t('appNotifyBtn')}
                  </span>
                  <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#0476af] sm:flex">
                    {isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                    )}
                  </span>
                </button>
              </form>
            )}

            {/* Reserved status/error slot to prevent layout shift */}
            <div className="min-h-[1.5rem] sm:ps-2">
              {isError && errorMessage ? (
                <p
                  id={errorId}
                  role="alert"
                  className="flex items-start gap-2 text-xs font-medium leading-relaxed text-rose-300"
                >
                  <AlertCircle
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 break-words">{errorMessage}</span>
                </p>
              ) : null}
            </div>

            <p className="text-xs leading-relaxed text-white/65 sm:ps-2">
              {t.rich('appConsent', {
                privacy: (chunks) => (
                  <Link
                    href="/privacy"
                    className="inline-flex min-h-[44px] items-center font-medium text-[#7dd3fc] underline underline-offset-4 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8]"
                  >
                    {chunks}
                  </Link>
                )
              })}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
