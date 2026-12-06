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
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-[var(--color-text)]">{t('plannerTitle')}</h2>
        <p className="text-sm text-[var(--color-muted)]">{t('plannerSubtitle')}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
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
      <Button type="submit">
        <MapPin className="h-4 w-4" aria-hidden="true" />
        <span>{t('findBus')}</span>
        <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
      </Button>
    </form>
  );
}
