'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Copy } from 'lucide-react';
import { buildWhatsAppShareUrl } from '@/utils/shareJourney';

interface ShareJourneyActionsProps {
  message: string;
  /** Render full-width stacked style for narrow desktop rails */
  stacked?: boolean;
  /** Dark surface styling for dark hero cards */
  tone?: 'light' | 'dark';
}

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm0 18.15c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.24-8.24 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.22 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.15.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.57.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.23-.17-.47-.29Z" />
    </svg>
  );
}

export function ShareJourneyActions({
  message,
  stacked = false,
  tone = 'light'
}: ShareJourneyActionsProps) {
  const t = useTranslations('share');
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(message);
      } else {
        const ta = document.createElement('textarea');
        ta.value = message;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const waUrl = buildWhatsAppShareUrl(message);

  const waClass =
    tone === 'dark'
      ? 'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full border border-emerald-400/35 bg-[#25D366]/20 px-4 py-2 text-sm font-semibold text-emerald-100 backdrop-blur-md transition-colors hover:bg-[#25D366] hover:text-white'
      : `inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#25D366]/35 bg-[#25D366]/10 px-3.5 py-1.5 text-xs font-semibold text-[#15803d] transition-colors hover:border-[#25D366] hover:bg-[#25D366] hover:text-white sm:text-sm ${
          stacked ? 'w-full min-h-[42px]' : ''
        }`;

  const copyClass =
    tone === 'dark'
      ? 'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-white/90 backdrop-blur-md transition-colors hover:bg-white/20'
      : `inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#e0e5eb] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#334155] transition-colors hover:border-[#0476af]/40 hover:text-[#0476af] sm:text-sm ${
          stacked ? 'w-full min-h-[42px]' : ''
        }`;

  return (
    <div
      className={
        stacked
          ? 'grid grid-cols-2 gap-2'
          : 'inline-flex flex-wrap items-center gap-2'
      }
    >
      <a
        href={waUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t('whatsappAria')}
        className={waClass}
      >
        <WhatsAppIcon className="h-4 w-4 shrink-0" />
        <span className="truncate">{t('whatsapp')}</span>
      </a>

      <button
        type="button"
        onClick={handleCopy}
        aria-live="polite"
        className={copyClass}
      >
        {copied ? (
          <Check
            className={`h-3.5 w-3.5 shrink-0 ${
              tone === 'dark' ? 'text-emerald-300' : 'text-emerald-600'
            }`}
            aria-hidden="true"
          />
        ) : (
          <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        <span className="truncate">{copied ? t('copied') : t('copy')}</span>
      </button>
    </div>
  );
}
