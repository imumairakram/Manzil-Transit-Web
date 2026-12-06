import React from 'react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/routing';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

export async function PlaceholderPage({ pageKey }: { pageKey: string }) {
  const tPages = await getTranslations('pages');
  const tPlaceholder = await getTranslations('placeholder');

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <Card className="space-y-4 text-center">
        <h1 className="text-2xl font-bold text-[var(--color-text)]">{tPages(pageKey)}</h1>
        <p className="inline-block rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-[var(--color-primary)]">
          {tPlaceholder('comingSoon')}
        </p>
        <p className="text-sm text-[var(--color-muted)]">{tPlaceholder('description')}</p>
        <div>
          <Link href="/">
            <Button variant="secondary">{tPlaceholder('backHome')}</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
