'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowRight, Check, Smartphone } from 'lucide-react';

export function AppLaunchBanner() {
  const t = useTranslations('home');
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitted(true);
    setEmail('');
  }

  return (
    <section className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div
        className="relative overflow-hidden rounded-[24px] border border-white/10 px-5 py-9 text-white shadow-[0_24px_70px_-20px_rgba(11,14,20,0.45)] sm:rounded-[32px] sm:px-12 sm:py-16 lg:px-16"
        style={{
          background:
            'radial-gradient(620px 440px at 94% 12%, rgba(4, 118, 175, 0.48), rgba(4, 118, 175, 0.14) 48%, transparent 74%), radial-gradient(460px 320px at 100% 100%, rgba(14, 165, 233, 0.16), transparent 65%), #0a0d12'
        }}
      >
        <div className="relative z-10 flex flex-col justify-between gap-10 lg:flex-row lg:items-center">
          {/* Left Side: Android App Coming Soon */}
          <div className="max-w-xl space-y-4">
            <p className="font-mono-eyebrow inline-flex items-center gap-2 text-[#38bdf8]">
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('appEyebrow')}</span>
            </p>

            <h2 className="font-heading text-2xl font-bold leading-[1.12] tracking-tight text-white sm:text-3xl lg:text-[34px]">
              {t('appTitle')}
            </h2>

            <p className="max-w-lg text-sm leading-relaxed text-white/70 sm:text-[15px]">
              {t('appDesc')}
            </p>
          </div>

          {/* Right Side: Email Alert Field + Signature Pill CTA */}
          <div className="w-full max-w-md shrink-0 space-y-3">
            {submitted ? (
              <div
                role="status"
                className="flex items-center gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-500/15 px-5 py-4 text-sm font-medium text-emerald-200 backdrop-blur-md"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-400/20 text-emerald-300">
                  <Check className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>{t('appSuccess')}</span>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="flex flex-col gap-3 sm:flex-row sm:items-center"
              >
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('appEmailPlaceholder')}
                  aria-label={t('appEmailLabel')}
                  className="min-h-[52px] flex-1 rounded-full border border-white/20 bg-white/10 px-5 py-3 text-sm text-white placeholder:text-white/50 backdrop-blur-md transition-colors focus:border-[#38bdf8] focus:bg-white/15 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[52px] shrink-0 items-center justify-center gap-3 rounded-full bg-[#0476af] py-2 pe-2 ps-5 text-sm font-semibold text-white shadow-lg shadow-[#0476af]/30 transition-all hover:bg-[#0588c9]"
                >
                  <span>{t('appNotifyBtn')}</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#0476af]">
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                  </span>
                </button>
              </form>
            )}

            <p className="text-xs text-white/50 sm:ps-2">{t('appFootnote')}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
