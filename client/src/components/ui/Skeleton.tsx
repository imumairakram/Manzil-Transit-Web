import React from 'react';

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-[12px] bg-slate-200 ${className}`} aria-hidden="true" />;
}
