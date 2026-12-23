'use client';

import React from 'react';
import { RotateCcw } from 'lucide-react';

export function RetryButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#0476af] px-6 py-2.5 text-sm font-semibold text-white shadow-sm shadow-[#0476af]/25 transition-colors hover:bg-[#03608f] sm:w-auto"
    >
      <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
