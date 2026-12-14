import React from 'react';

export interface BadgeProps {
  tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'dark';
  children: React.ReactNode;
  className?: string;
}

const tones: Record<NonNullable<BadgeProps['tone']>, string> = {
  neutral: 'bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200',
  accent: 'bg-[#f94e06]/12 text-[#b83700] dark:bg-[#ff5d1a]/20 dark:text-orange-300',
  success: 'bg-[#cce5cf] text-[#0c3b14] dark:bg-emerald-900/50 dark:text-emerald-200',
  warning: 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200',
  danger: 'bg-red-100 text-red-900 dark:bg-red-900/50 dark:text-red-200',
  dark: 'bg-[#0b0b0b] text-white dark:bg-neutral-100 dark:text-[#0b0b0b]',
};

export function Badge({ tone = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
