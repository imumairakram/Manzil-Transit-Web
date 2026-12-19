'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  ArrowRight,
  Bus,
  CheckCircle2,
  ChevronDown,
  MessageSquare,
  RotateCcw,
  Sparkles,
  Ticket
} from 'lucide-react';
import { buildGmailComposeUrl, siteConfig } from '@/lib/site';

type TopicKey = 'route' | 'fare' | 'feature' | 'general';

export function ContactForm() {
  const t = useTranslations('static');

  const [topic, setTopic] = useState<TopicKey>('route');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [routeRef, setRouteRef] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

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

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;
    const topicLabel = topics.find((item) => item.key === topic)?.label || topic;
    const subject = `[Manzil] ${topicLabel}${routeRef.trim() ? ` — ${routeRef.trim()}` : ''}`;
    const bodyLines = [
      `Name: ${name.trim()}`,
      `Email: ${email.trim()}`,
      ...(routeRef.trim() ? [`Route / Stop: ${routeRef.trim()}`] : []),
      '',
      message.trim()
    ];
    if (siteConfig.contactEmail) {
      window.open(
        buildGmailComposeUrl(subject, bodyLines.join('\n')),
        '_blank',
        'noopener,noreferrer'
      );
    }
    setSubmitted(true);
  }

  function handleReset() {
    setSubmitted(false);
    setName('');
    setEmail('');
    setRouteRef('');
    setMessage('');
  }

  if (submitted) {
    return (
      <div
        role="status"
        className="card-clean flex flex-col items-center justify-center space-y-5 p-10 text-center"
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
                href={siteConfig.contactGmailUrl}
                target="_blank"
                rel="noopener noreferrer"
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
      className="card-clean space-y-6 p-6 sm:p-8"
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
                onClick={() => setTopic(item.key)}
                className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold transition-all ${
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
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('contactNamePlaceholder')}
            className="min-h-[46px] w-full rounded-2xl border border-[#e0e5eb] bg-[#f8fafc] px-4 text-sm text-[#0f131a] placeholder:text-[#94a3b8] transition-colors focus:border-[#0476af] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="contact-email" className="block text-xs font-semibold text-[#0f131a]">
            {t('contactEmailFieldLabel')}
          </label>
          <input
            id="contact-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('contactEmailPlaceholder')}
            className="min-h-[46px] w-full rounded-2xl border border-[#e0e5eb] bg-[#f8fafc] px-4 text-sm text-[#0f131a] placeholder:text-[#94a3b8] transition-colors focus:border-[#0476af] focus:bg-white focus:outline-none"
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
            type="text"
            value={routeRef}
            onChange={(e) => setRouteRef(e.target.value)}
            placeholder={t('contactRouteRefPlaceholder')}
            className="min-h-[46px] w-full rounded-2xl border border-[#e0e5eb] bg-[#f8fafc] px-4 text-sm text-[#0f131a] placeholder:text-[#94a3b8] transition-colors focus:border-[#0476af] focus:bg-white focus:outline-none"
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
          rows={4}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={t('contactMessagePlaceholder')}
          className="w-full rounded-2xl border border-[#e0e5eb] bg-[#f8fafc] p-4 text-sm text-[#0f131a] placeholder:text-[#94a3b8] transition-colors focus:border-[#0476af] focus:bg-white focus:outline-none"
        />
      </div>

      {/* Signature Pill Submit Button */}
      <button
        type="submit"
        className="inline-flex min-h-[50px] cursor-pointer items-center gap-3 rounded-full bg-[#0476af] py-2 pe-2.5 ps-6 text-sm font-semibold text-white shadow-lg shadow-[#0476af]/25 transition-all hover:bg-[#03608f]"
      >
        <span>{t('contactSubmit')}</span>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#0476af]">
          <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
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
