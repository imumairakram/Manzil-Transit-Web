'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  AlertCircle,
  ArrowRight,
  Bus,
  CheckCircle2,
  ChevronDown,
  Loader2,
  MessageSquare,
  RotateCcw,
  Sparkles,
  Ticket
} from 'lucide-react';
import { siteConfig } from '@/lib/site';

type TopicKey = 'route' | 'fare' | 'feature' | 'general';
type FormStatus = 'idle' | 'pending' | 'success' | 'error';

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ContactForm() {
  const t = useTranslations('static');
  const locale = useLocale();
  const hpId = useId();
  const errorId = useId();

  const [topic, setTopic] = useState<TopicKey>('route');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [routeRef, setRouteRef] = useState('');
  const [message, setMessage] = useState('');
  const [hp, setHp] = useState('');
  const [status, setStatus] = useState<FormStatus>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const mountedAtRef = useRef<number | null>(null);

  useEffect(() => {
    mountedAtRef.current = performance.now();
  }, []);

  const topics: {
    key: TopicKey;
    label: string;
    Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  }[] = [
    { key: 'route', label: t('contactTopicRoute'), Icon: Bus },
    { key: 'fare', label: t('contactTopicFare'), Icon: Ticket },
    { key: 'feature', label: t('contactTopicFeature'), Icon: Sparkles },
    { key: 'general', label: t('contactTopicGeneral'), Icon: MessageSquare }
  ];

  const showRouteRefField = topic === 'route' || topic === 'fare';

  function clearErrorIfNeeded() {
    if (status === 'error') {
      setStatus('idle');
      setErrorMessage('');
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status === 'pending') return;

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedMessage = message.trim();

    if (trimmedName.length < 2) {
      setStatus('error');
      setErrorMessage(t('contactErrorName'));
      return;
    }
    if (!trimmedEmail || trimmedEmail.length > 254 || !SIMPLE_EMAIL_RE.test(trimmedEmail)) {
      setStatus('error');
      setErrorMessage(t('contactErrorEmail'));
      return;
    }
    if (trimmedMessage.length < 10) {
      setStatus('error');
      setErrorMessage(t('contactErrorMessage'));
      return;
    }

    setStatus('pending');
    setErrorMessage('');

    const elapsedMs =
      mountedAtRef.current !== null
        ? Math.round(performance.now() - mountedAtRef.current)
        : 0;

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic,
          name: trimmedName,
          email: trimmedEmail,
          routeRef: showRouteRefField ? routeRef.trim() : '',
          message: trimmedMessage,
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
      if (code === 'INVALID_NAME') {
        setErrorMessage(t('contactErrorName'));
      } else if (code === 'INVALID_EMAIL') {
        setErrorMessage(t('contactErrorEmail'));
      } else if (code === 'INVALID_MESSAGE') {
        setErrorMessage(t('contactErrorMessage'));
      } else if (code === 'RATE_LIMITED' || response.status === 429) {
        setErrorMessage(t('contactErrorRateLimited'));
      } else if (code === 'INVALID_SUBMISSION') {
        setErrorMessage(t('contactErrorTooFast'));
      } else {
        setErrorMessage(t('contactErrorServer'));
      }
      setStatus('error');
    } catch {
      setErrorMessage(t('contactErrorNetwork'));
      setStatus('error');
    }
  }

  function handleReset() {
    setStatus('idle');
    setErrorMessage('');
    setName('');
    setEmail('');
    setRouteRef('');
    setMessage('');
    setHp('');
    mountedAtRef.current = performance.now();
  }

  const isPending = status === 'pending';
  const isError = status === 'error';

  if (status === 'success') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="card-clean flex flex-col items-center justify-center space-y-5 p-8 text-center sm:p-10"
        style={{
          backgroundImage:
            'radial-gradient(360px 220px at 50% 0%, rgba(16, 185, 129, 0.14), transparent 72%)'
        }}
      >
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 shadow-xs">
          <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
        </div>
        <div className="max-w-md space-y-2">
          <h2 className="font-heading text-2xl font-bold text-[#0f131a]">
            {t('contactSuccessTitle')}
          </h2>
          <p className="text-sm leading-relaxed text-[#5a6272]">{t('contactSuccessBody')}</p>
          {siteConfig.contactEmail && (
            <p className="pt-1 text-xs text-[#5a6272]">
              <a
                href={`mailto:${siteConfig.contactEmail}`}
                dir="ltr"
                className="font-semibold text-[#0476af] hover:underline"
              >
                {siteConfig.contactEmail}
              </a>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-[#e0e5eb] bg-white px-5 text-sm font-semibold text-[#0f131a] transition-colors hover:border-[#0476af] hover:text-[#0476af]"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>{t('contactSendAnother')}</span>
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="card-clean relative space-y-6 p-5 sm:p-8"
      style={{
        backgroundImage:
          'radial-gradient(380px 200px at 100% 0%, rgba(4, 118, 175, 0.08), transparent 70%)'
      }}
    >
      <div className="space-y-1">
        <h2 className="font-heading text-2xl font-bold text-[#0f131a]">{t('contactFormTitle')}</h2>
        <p className="text-sm text-[#5a6272]">{t('contactFormSubtitle')}</p>
      </div>

      {/* Topic Selector Pills */}
      <div className="space-y-2.5">
        <span className="block text-xs font-semibold text-[#5a6272]">{t('contactTopicLabel')}</span>
        <div className="flex flex-wrap gap-2">
          {topics.map((item) => {
            const Icon = item.Icon;
            const active = topic === item.key;
            return (
              <button
                key={item.key}
                type="button"
                disabled={isPending}
                onClick={() => setTopic(item.key)}
                className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
                  active
                    ? 'border-[#0476af] bg-[#0476af] text-white shadow-xs'
                    : 'border-[#e0e5eb] bg-[#f8fafc] text-[#0f131a] hover:border-[#0476af]/40 hover:bg-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden={true} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Name + Email Row */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="contact-name" className="block text-xs font-semibold text-[#0f131a]">
            {t('contactNameLabel')}
          </label>
          <input
            id="contact-name"
            name="name"
            type="text"
            autoComplete="name"
            required
            disabled={isPending}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              clearErrorIfNeeded();
            }}
            placeholder={t('contactNamePlaceholder')}
            className="min-h-[46px] w-full rounded-2xl border border-[#e0e5eb] bg-[#f8fafc] px-4 text-sm text-[#0f131a] placeholder:text-[#94a3b8] transition-colors focus:border-[#0476af] focus:bg-white focus:outline-none disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="contact-email" className="block text-xs font-semibold text-[#0f131a]">
            {t('contactEmailFieldLabel')}
          </label>
          <input
            id="contact-email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            disabled={isPending}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearErrorIfNeeded();
            }}
            placeholder={t('contactEmailPlaceholder')}
            className="min-h-[46px] w-full rounded-2xl border border-[#e0e5eb] bg-[#f8fafc] px-4 text-sm text-[#0f131a] placeholder:text-[#94a3b8] transition-colors focus:border-[#0476af] focus:bg-white focus:outline-none disabled:opacity-60"
          />
        </div>
      </div>

      {/* Dynamic Route / Stop Reference Field (for Route & Fare topics) */}
      {showRouteRefField && (
        <div className="space-y-1.5">
          <label htmlFor="contact-route-ref" className="block text-xs font-semibold text-[#0f131a]">
            {t('contactRouteRefLabel')}
          </label>
          <input
            id="contact-route-ref"
            name="routeRef"
            type="text"
            disabled={isPending}
            value={routeRef}
            onChange={(e) => {
              setRouteRef(e.target.value);
              clearErrorIfNeeded();
            }}
            placeholder={t('contactRouteRefPlaceholder')}
            className="min-h-[46px] w-full rounded-2xl border border-[#e0e5eb] bg-[#f8fafc] px-4 text-sm text-[#0f131a] placeholder:text-[#94a3b8] transition-colors focus:border-[#0476af] focus:bg-white focus:outline-none disabled:opacity-60"
          />
        </div>
      )}

      {/* Message Textarea */}
      <div className="space-y-1.5">
        <label htmlFor="contact-message" className="block text-xs font-semibold text-[#0f131a]">
          {t('contactMessageLabel')}
        </label>
        <textarea
          id="contact-message"
          name="message"
          rows={4}
          required
          disabled={isPending}
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            clearErrorIfNeeded();
          }}
          placeholder={t('contactMessagePlaceholder')}
          aria-describedby={isError ? errorId : undefined}
          className="w-full rounded-2xl border border-[#e0e5eb] bg-[#f8fafc] p-4 text-sm text-[#0f131a] placeholder:text-[#94a3b8] transition-colors focus:border-[#0476af] focus:bg-white focus:outline-none disabled:opacity-60"
        />
      </div>

      {/* Hidden honeypot field */}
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

      {/* Error Alert */}
      {isError && errorMessage ? (
        <p
          id={errorId}
          role="alert"
          className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold leading-relaxed text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </p>
      ) : null}

      {/* Signature Pill Submit Button */}
      <button
        type="submit"
        disabled={isPending}
        className="inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#0476af] px-6 py-2 text-sm font-semibold text-white shadow-lg shadow-[#0476af]/25 transition-all hover:bg-[#03608f] disabled:cursor-not-allowed disabled:opacity-75 sm:w-auto sm:gap-3 sm:pe-2.5 sm:ps-6"
      >
        {isPending ? (
          <Loader2 className="h-4 w-4 animate-spin sm:hidden" aria-hidden="true" />
        ) : null}
        <span>{isPending ? t('contactSubmitting') : t('contactSubmit')}</span>
        <span className="hidden h-8 w-8 items-center justify-center rounded-full bg-white text-[#0476af] sm:flex">
          {isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          )}
        </span>
      </button>
    </form>
  );
}

export function ContactFaq() {
  const t = useTranslations('static');
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  const items = [
    { q: t('contactFaq1Q'), a: t('contactFaq1A') },
    { q: t('contactFaq2Q'), a: t('contactFaq2A') },
    { q: t('contactFaq3Q'), a: t('contactFaq3A') },
    { q: t('contactFaq4Q'), a: t('contactFaq4A') },
    { q: t('contactFaq5Q'), a: t('contactFaq5A') }
  ];

  return (
    <section className="space-y-6">
      <div className="max-w-2xl space-y-2">
        <p className="font-mono-eyebrow text-[#0476af]">{t('contactFaqEyebrow')}</p>
        <h2 className="font-heading text-3xl font-bold tracking-tight text-[#0f131a] sm:text-4xl">
          {t('contactFaqTitle')}
        </h2>
      </div>

      <div className="space-y-3">
        {items.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div
              key={item.q}
              className={`overflow-hidden rounded-[22px] border transition-colors ${
                isOpen
                  ? 'border-[#0476af]/40 bg-sky-50/35 shadow-xs'
                  : 'border-[#e0e5eb] bg-white hover:border-[#0476af]/30'
              }`}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIdx(isOpen ? null : idx)}
                className="flex w-full cursor-pointer items-center justify-between gap-4 px-6 py-5 text-start"
              >
                <span className="font-heading text-base font-bold text-[#0f131a] sm:text-lg">
                  {item.q}
                </span>
                <span
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all ${
                    isOpen
                      ? 'rotate-180 border-[#0476af] bg-[#0476af] text-white'
                      : 'border-[#e0e5eb] bg-white text-[#5a6272]'
                  }`}
                >
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </span>
              </button>

              {isOpen && (
                <div className="border-t border-[#e0e5eb]/70 px-6 pb-5 pt-3.5 text-sm leading-relaxed text-[#5a6272]">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
