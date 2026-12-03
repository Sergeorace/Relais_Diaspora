import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
}

export function Card({ className = '', padded = true, children, ...props }: CardProps) {
  return (
    <div
      className={`rounded-2xl border border-black/10 bg-white text-[#0b0b0b] shadow-xs dark:border-white/10 dark:bg-[#151e18] dark:text-neutral-100 ${
        padded ? 'p-4 sm:p-5' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
