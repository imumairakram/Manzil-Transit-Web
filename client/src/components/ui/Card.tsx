import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

export function Card({ children, className = '', ...props }: CardProps) {
  return (
    <div
      className={`rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-xs ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
