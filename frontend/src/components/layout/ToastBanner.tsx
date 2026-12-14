import React, { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { useAppStore } from '../../lib/store';

export function ToastBanner() {
  const toast = useAppStore((s) => s.toast);
  const clearToast = useAppStore((s) => s.clearToast);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => clearToast(), 4200);
    return () => window.clearTimeout(timer);
  }, [toast, clearToast]);

  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-4 bottom-20 z-50 flex items-center gap-2 rounded-xl border border-black/15 bg-[#0b0b0b] px-4 py-2.5 text-sm font-medium text-white shadow-lg sm:bottom-5 dark:border-white/15 dark:bg-white dark:text-[#0b0b0b]"
    >
      {toast.tone === 'success' ? (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 dark:text-emerald-600" />
      ) : toast.tone === 'warning' || toast.tone === 'error' ? (
        <AlertTriangle className="h-4 w-4 shrink-0 text-[#f94e06]" />
      ) : (
        <Info className="h-4 w-4 shrink-0 text-sky-400" />
      )}
      <span>{toast.message}</span>
    </div>
  );
}
