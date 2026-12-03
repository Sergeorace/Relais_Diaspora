import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'outlineDark' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

const variantClasses: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary:
    'bg-[#f94e06] text-white hover:bg-[#dc4202] dark:bg-[#ff5d1a] dark:hover:bg-[#f94e06] border border-transparent shadow-sm',
  secondary:
    'bg-[#0b0b0b] text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-[#0b0b0b] dark:hover:bg-white border border-transparent',
  outline:
    'bg-white text-[#0b0b0b] border border-neutral-300 hover:bg-neutral-50 dark:bg-[#151e18] dark:text-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800',
  outlineDark: 'bg-white/10 text-white border border-white/30 hover:bg-white/20',
  ghost:
    'bg-transparent text-[#0b0b0b] hover:bg-black/5 dark:text-neutral-100 dark:hover:bg-white/10 border border-transparent',
  danger:
    'bg-red-700 text-white hover:bg-red-800 dark:bg-red-600 dark:hover:bg-red-700 border border-transparent',
};

const sizeClasses: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'px-3 py-1.5 text-xs rounded-lg',
  md: 'px-4 py-2.5 text-sm rounded-xl',
  lg: 'px-5 py-3 text-base rounded-xl',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className = '', variant = 'primary', size = 'md', loading, disabled, children, ...props },
    ref
  ) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={`inline-flex items-center justify-center gap-2 font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
        {...props}
      >
        {loading && (
          <span
            aria-hidden="true"
            className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          />
        )}
        {children}
      </button>
    );
  }
);
Button.displayName = 'Button';
