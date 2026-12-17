'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowRight, MapPin } from 'lucide-react';
import { useRouter } from '@/i18n/routing';
import { StopCombobox } from '@/components/search/StopCombobox';
import { Button } from '@/components/ui/Button';

export function HomePlannerTeaser() {
  const t = useTranslations('home');
  const router = useRouter();
  const [fromVal, setFromVal] = useState('');
  const [toVal, setToVal] = useState('');
  const [fromSlug, setFromSlug] = useState('');
  const [toSlug, setToSlug] = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const qs = new URLSearchParams();
    if (fromSlug || fromVal.trim()) qs.set('from', fromSlug || fromVal.trim());
    if (toSlug || toVal.trim()) qs.set('to', toSlug || toVal.trim());
    const str = qs.toString();
    router.push(str ? `/plan?${str}` : '/plan');
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2.5 text-start sm:space-y-4">
      <div className="flex flex-col justify-between gap-0.5 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-heading text-[1.0625rem] font-bold leading-snug text-[#0f131a] sm:text-2xl">
            {t('plannerTitle')}
          </h2>
          <p className="text-[0.75rem] leading-snug text-[#5a6272] sm:text-sm">
            {t('plannerSubtitle')}
          </p>
        </div>
      </div>
      <div className="grid gap-2 sm:gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
        <div className="min-w-0">
          <StopCombobox
            id="teaser-from"
            label={t('fromLabel')}
            placeholder={t('fromPlaceholder')}
            value={fromVal}
            onChange={(v) => {
              setFromVal(v);
              setFromSlug('');
            }}
            onSelect={(s) => setFromSlug(s.slug)}
          />
        </div>
        <div className="min-w-0">
          <StopCombobox
            id="teaser-to"
            label={t('toLabel')}
            placeholder={t('toPlaceholder')}
            value={toVal}
            onChange={(v) => {
              setToVal(v);
              setToSlug('');
            }}
            onSelect={(s) => setToSlug(s.slug)}
          />
        </div>
        <div className="min-w-0">
          <Button type="submit" className="min-h-[3rem] w-full py-2.5 md:w-auto md:whitespace-nowrap">
            <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('findBus')}</span>
            <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </form>
  );
}
