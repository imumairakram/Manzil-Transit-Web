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
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h3 className="font-heading text-2xl font-bold text-[#0f131a]">{t('plannerTitle')}</h3>
          <p className="text-sm text-[#5a6272]">{t('plannerSubtitle')}</p>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-12 md:items-end">
        <div className="md:col-span-5">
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
        <div className="md:col-span-5">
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
        <div className="md:col-span-2">
          <Button type="submit" className="w-full py-3">
            <MapPin className="h-4 w-4" aria-hidden="true" />
            <span>{t('findBus')}</span>
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </form>
  );
}
