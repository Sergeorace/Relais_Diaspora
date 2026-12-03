import React, { useEffect } from 'react';
import { WifiOff, RefreshCw, CheckCircle2, AlertTriangle, Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useOfflineQueue } from '../../hooks/useOfflineQueue';
import { useAppStore } from '../../lib/store';

export function OfflineBanner() {
  const { t } = useTranslation();
  const { online, queuedCount, flushQueue } = useOfflineQueue();
  const toast = useAppStore((s) => s.toast);
  const clearToast = useAppStore((s) => s.clearToast);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => clearToast(), 4200);
    return () => window.clearTimeout(timer);
  }, [toast, clearToast]);

  return (
    <>
      {!online && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 bg-amber-100 px-4 py-2 text-xs font-semibold text-amber-950 dark:bg-amber-900/70 dark:text-amber-100"
        >
          <span className="inline-flex items-center gap-2">
            <WifiOff className="h-4 w-4 shrink-0" />
            {t('common.offlineBanner')}
          </span>
          {queuedCount > 0 && (
            <span className="rounded-full bg-amber-950/15 px-2.5 py-0.5 font-bold">
              {queuedCount}
            </span>
          )}
        </div>
      )}

      {online && queuedCount > 0 && (
        <div className="flex items-center justify-between gap-2 bg-[#f94e06]/15 px-4 py-2 text-xs font-semibold text-[#0b0b0b] dark:text-white">
          <span>{t('common.offlineActionQueued')}</span>
          <button
            type="button"
            onClick={() => void flushQueue()}
            className="inline-flex items-center gap-1 rounded-lg bg-[#0b0b0b] px-2.5 py-1 text-white cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            {queuedCount}
          </button>
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 bottom-20 z-50 flex items-center gap-2 rounded-xl border border-black/15 bg-[#0b0b0b] px-4 py-2.5 text-sm font-medium text-white shadow-lg sm:bottom-5 dark:border-white/15 dark:bg-white dark:text-[#0b0b0b]"
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 dark:text-emerald-600" />
          ) : toast.tone === 'warning' || toast.tone === 'error' ? (
            <AlertTriangle className="h-4 w-4 text-[#f94e06]" />
          ) : (
            <Info className="h-4 w-4 text-sky-400" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </>
  );
}
