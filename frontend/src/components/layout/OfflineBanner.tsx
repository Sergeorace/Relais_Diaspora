import React from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useOfflineQueue } from '../../hooks/useOfflineQueue';

export function OfflineBanner() {
  const { t } = useTranslation();
  const { online, queuedCount, flushQueue } = useOfflineQueue();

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
    </>
  );
}
