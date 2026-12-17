'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check } from 'lucide-react';

export function FooterNewsletter() {
  const t = useTranslations('footer');
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitted(true);
    setEmail('');
  }

  return (
    <div className="space-y-2.5 pt-1">
      <p className="text-sm font-semibold text-[#0f131a]">{t('newsletterTitle')}</p>

      {submitted ? (
        <div
          role="status"
          className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800"
        >
          <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{t('newsletterSuccess')}</span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex max-w-md flex-wrap items-center gap-2.5 sm:flex-nowrap">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('newsletterPlaceholder')}
            aria-label={t('newsletterTitle')}
            className="min-h-[46px] min-w-0 flex-1 rounded-full border border-[#e0e5eb] bg-white px-5 py-2.5 text-sm text-[#0f131a] placeholder:text-[#94a3b8] transition-colors focus:border-[#0476af] focus:outline-none"
          />
          <button
            type="submit"
            className="min-h-[46px] shrink-0 rounded-full bg-[#0476af] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition-all hover:bg-[#03608f]"
          >
            {t('newsletterButton')}
          </button>
        </form>
      )}
    </div>
  );
}
