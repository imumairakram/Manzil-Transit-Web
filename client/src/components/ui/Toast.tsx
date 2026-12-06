import React from 'react';

interface ToastProps {
  message: string;
  variant?: 'info' | 'success' | 'danger';
}

const styles = {
  info: 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]',
  success: 'border-emerald-200 bg-emerald-50 text-[var(--color-success)]',
  danger: 'border-red-200 bg-red-50 text-[var(--color-danger)]'
};

export function Toast({ message, variant = 'info' }: ToastProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-[12px] border px-4 py-3 text-sm font-medium shadow-sm ${styles[variant]}`}
    >
      {message}
    </div>
  );
}
