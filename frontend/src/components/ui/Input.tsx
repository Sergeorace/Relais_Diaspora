import React, { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  rightSlot?: React.ReactNode;
  passwordToggle?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    { label, hint, error, rightSlot, passwordToggle = false, type, className = '', id, ...props },
    ref
  ) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const { t } = useTranslation();
    const [revealed, setRevealed] = useState(false);

    const isPasswordToggle = passwordToggle && type === 'password';
    const resolvedType = isPasswordToggle && revealed ? 'text' : type;
    const resolvedRightSlot = isPasswordToggle ? (
      <button
        type="button"
        onClick={() => setRevealed((v) => !v)}
        aria-label={revealed ? t('auth.hidePassword') : t('auth.showPassword')}
        className="cursor-pointer rounded-lg p-1.5 text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
      >
        {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    ) : (
      rightSlot
    );

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-sm font-medium text-[#0b0b0b] dark:text-neutral-100"
          >
            {label}
          </label>
        )}
        <div className="relative">
          <input
            ref={ref}
            id={inputId}
            type={resolvedType}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
            className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-[#0b0b0b] placeholder:text-neutral-400 transition-colors dark:bg-[#0c120e] dark:text-neutral-100 dark:placeholder:text-neutral-500 ${
              error
                ? 'border-red-600 focus:border-red-600'
                : 'border-neutral-300 focus:border-[#0b0b0b] dark:border-neutral-700'
            } ${resolvedRightSlot ? 'pr-11' : ''} ${className}`}
            {...props}
          />
          {resolvedRightSlot && (
            <div className="absolute inset-y-0 right-2 flex items-center">{resolvedRightSlot}</div>
          )}
        </div>
        {error && (
          <p
            id={`${inputId}-error`}
            role="alert"
            className="text-xs font-medium text-red-700 dark:text-red-400"
          >
            {error}
          </p>
        )}
        {!error && hint && (
          <p id={`${inputId}-hint`} className="text-xs text-neutral-600 dark:text-neutral-400">
            {hint}
          </p>
        )}
      </div>
    );
  }
);
Input.displayName = 'Input';
