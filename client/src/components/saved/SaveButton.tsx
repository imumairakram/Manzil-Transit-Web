'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Heart } from 'lucide-react';
import { isItemSaved, subscribeSaved, toggleSavedItem, type SavedItem } from '@/lib/saved';

type SavedInput =
  | Omit<Extract<SavedItem, { type: 'route' }>, 'savedAt'>
  | Omit<Extract<SavedItem, { type: 'trip' }>, 'savedAt'>;

export function SaveButton({
  item,
  fullWidth = false
}: {
  item: SavedInput;
  fullWidth?: boolean;
}) {
  const t = useTranslations('saved');
  const [saved, setSaved] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setSaved(isItemSaved(item.id));
    const timer = setTimeout(sync, 0);
    const unsub = subscribeSaved(sync);
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, [item.id]);

  function handleClick() {
    const res = toggleSavedItem({ ...item, savedAt: Date.now() } as SavedItem);
    if (!res.ok) {
      setToast(t('storageError'));
    } else {
      setSaved(res.saved);
      setToast(res.saved ? t('toastSaved') : t('toastRemoved'));
    }
    setTimeout(() => setToast(null), 2500);
  }

  return (
    <div className={`relative inline-flex items-center ${fullWidth ? 'w-full' : ''}`}>
      <button
        type="button"
        aria-pressed={saved}
        onClick={handleClick}
        className={`inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[12px] border px-3 text-sm font-semibold transition-colors ${
          fullWidth ? 'w-full' : ''
        } ${
          saved
            ? 'border-pink-200 bg-pink-50 text-pink-800'
            : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-slate-50'
        }`}
      >
        <Heart className={`h-4 w-4 ${saved ? 'fill-pink-600 text-pink-600' : ''}`} aria-hidden="true" />
        <span>{saved ? t('saved') : t('save')}</span>
      </button>
      {toast && (
        <span
          role="status"
          aria-live="polite"
          className="absolute top-full z-30 mt-1 whitespace-nowrap rounded-[8px] bg-slate-900 px-2.5 py-1 text-xs font-medium text-white shadow"
        >
          {toast}
        </span>
      )}
    </div>
  );
}
