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
    <section
      className="overflow-x-clip py-12 sm:py-16 lg:py-20"
      style={{
        backgroundColor: '#f7f9fc',
        borderTop: '1px solid #e6ebf1',
        borderBottom: '1px solid #e6ebf1'
      }}
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-8 sm:gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Side: Matching Hero Typography & Eyebrow Pill */}
          <div className="space-y-4 text-start sm:space-y-5 lg:col-span-7">
            <span
              className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em]"
              style={{
                backgroundColor: '#e8f5fd',
                border: '1px solid #bae6fd',
                color: '#0369a1'
              }}
            >
              <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t('appEyebrow')}</span>
            </span>

            <h2
              className="font-jakarta font-extrabold text-[#0f131a]"
              style={{
                fontSize: 'clamp(1.85rem, 3.8vw, 2.85rem)',
                lineHeight: 1.12,
                letterSpacing: '-0.03em'
              }}
            >
              {(() => {
                const title = t('appTitle');
                const match = title.match(/Android|اینڈرائیڈ/i);
                if (!match || match.index === undefined) return title;
                const before = title.slice(0, match.index);
                const word = match[0];
                const after = title.slice(match.index + word.length);
                return (
                  <>
                    {before}
                    <span className="relative inline-block pb-1">
                      <span>{word}</span>
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 280 18"
                        fill="none"
                        preserveAspectRatio="none"
                        className="pointer-events-none absolute -bottom-1 start-0 h-2.5 w-full sm:h-3"
                      >
                        <path
                          d="M3 10C75 3.5 180 2 277 7.5"
                          stroke="#0476af"
                          strokeWidth="4.5"
                          strokeLinecap="round"
                        />
                        <path
                          d="M28 15C95 10.5 170 9.5 235 12"
                          stroke="#38bdf8"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                        />
                      </svg>
                    </span>
                    {after}
                  </>
                );
              })()}
            </h2>

            <p
              className="max-w-[500px] text-[#5a6272]"
              style={{
                fontSize: 'clamp(0.95rem, 1.4vw, 1.0625rem)',
                lineHeight: 1.6
              }}
            >
              <span className="sm:hidden">{t('appDescShort')}</span>
              <span className="hidden sm:inline">{t('appDesc')}</span>
            </p>
          </div>

          {/* Right Side: Matching Ticket-Style Launch Pass Card */}
          <div className="mx-auto w-full max-w-[520px] lg:col-span-5 lg:mx-0 lg:max-w-none">
            <div
              className="relative rounded-[26px] bg-white sm:rounded-[28px]"
              style={{
                border: '1px solid #e6ebf1',
                boxShadow: '0 24px 64px -22px rgba(15, 19, 26, 0.12)'
              }}
            >
              {/* Card Header Strip */}
              <div
                className="flex items-center justify-between px-5 py-3.5 sm:px-7 sm:py-4"
                style={{ borderBottom: '1px solid #edf1f5' }}
              >
                <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#5a6272]">
                  {t('appCardEyebrow')}
                </span>
                <span className="font-mono text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#0476af]">
                  {t('heroCardBrandTag')}
                </span>
              </div>

              <div aria-live="polite" aria-atomic="true">
                {isSuccess ? (
                  <div className="px-5 py-7 sm:px-7 sm:py-8">
                    <div
                      role="status"
                      className="flex items-start gap-3 rounded-2xl p-4 text-sm font-medium leading-relaxed"
                      style={{
                        backgroundColor: '#e8fbf3',
                        border: '1px solid #b7ebd4',
                        color: '#0c7a52'
                      }}
                    >
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                        style={{ backgroundColor: '#bbf7d0', color: '#0c7a52' }}
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 break-words pt-1">{t('appSuccess')}</span>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} noValidate>
                    {/* Borderless Email Field */}
                    <div className="relative px-5 pb-3 pt-5 sm:px-7 sm:pb-4 sm:pt-6">
                      <label
                        htmlFor={emailId}
                        className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#5a6272]"
                      >
                        {t('appCardEmailLabel')}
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
                        className="w-full border-0 bg-transparent py-2 ps-0 text-start font-bold leading-tight text-[#0f131a] placeholder:font-semibold placeholder:text-[#98a2b3] focus:outline-none focus:ring-0 disabled:cursor-not-allowed disabled:opacity-60"
                        style={{ fontSize: 'clamp(1.05rem, 1.9vw, 1.25rem)' }}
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

                      {isError && errorMessage ? (
                        <p
                          id={errorId}
                          role="alert"
                          className="mt-1.5 flex items-start gap-1.5 text-xs font-medium leading-relaxed text-[#b91c1c]"
                        >
                          <AlertCircle
                            className="mt-0.5 h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="min-w-0 break-words">{errorMessage}</span>
                        </p>
                      ) : (
                        <p className="mt-1.5 text-xs text-[#64748b]">
                          {t('appFootnote')}
                        </p>
                      )}
                    </div>

                    {/* Dashed Ticket Tear Line with Side Cutout Notches */}
                    <div aria-hidden="true" className="relative flex h-6 items-center">
                      <span
                        className="absolute -start-[11px] h-[22px] w-[22px] rounded-full"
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
                        className="absolute -end-[11px] h-[22px] w-[22px] rounded-full"
                        style={{
                          backgroundColor: '#f7f9fc',
                          borderInlineStart: '1px solid #e6ebf1'
                        }}
                      />
                    </div>

                    {/* Full-Width Primary CTA */}
                    <div className="px-5 pb-5 pt-2 sm:px-7 sm:pb-7">
                      <button
                        type="submit"
                        disabled={isPending}
                        className="flex w-full cursor-pointer items-center justify-between rounded-2xl bg-[#0476af] px-5 text-[15px] font-bold text-white shadow-lg shadow-[#0476af]/25 transition-colors hover:bg-[#03608f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0476af] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-75 sm:px-6 sm:text-[16px]"
                        style={{ minHeight: '54px' }}
                      >
                        <span>
                          {isPending ? t('appSubmittingBtn') : t('appNotifyBtn')}
                        </span>
                        {isPending ? (
                          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                        ) : (
                          <ArrowRight className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>

            {/* Consent Line Below Card */}
            <p className="mt-3 px-2 text-xs leading-relaxed text-[#5a6272]">
              {t.rich('appConsent', {
                privacy: (chunks) => (
                  <Link
                    href="/privacy"
                    className="inline-flex min-h-[44px] items-center font-semibold text-[#0476af] underline underline-offset-4 transition-colors hover:text-[#03608f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0476af]"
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
