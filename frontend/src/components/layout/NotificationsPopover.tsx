import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Send } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatShortDate } from '../../lib/format';
import { useAppStore } from '../../lib/store';
import {
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotifications,
  useSendTestNotificationMutation,
} from '../../hooks/useNotifications';
import { usePushNotifications } from '../../hooks/usePushNotifications';
import { Button } from '../ui/Button';
import type { AppNotificationItem } from '../../types/domain';

export function NotificationsPopover() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const showToast = useAppStore((s) => s.showToast);

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const { data: notifications = [] } = useNotifications();
  const markRead = useMarkNotificationReadMutation();
  const markAll = useMarkAllNotificationsReadMutation();
  const testNotif = useSendTestNotificationMutation();
  const { pushEnabled, subscribe } = usePushNotifications();

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const handleOpenItem = (item: AppNotificationItem) => {
    if (!item.read) {
      void markRead.mutateAsync(item.id);
    }
    setOpen(false);
    navigate(item.target_url);
  };

  const handleTriggerTest = async () => {
    try {
      if (!pushEnabled) {
        await subscribe();
      }
      await testNotif.mutateAsync();
      showToast(t('extra.testNotifSent'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t('extra.notifications')}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative rounded-full border border-black/10 bg-white p-2 dark:border-white/15 dark:bg-[#151e18] cursor-pointer"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#f94e06] px-1 text-[10px] font-black text-white">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('extra.notifications')}
          className="fixed inset-x-3 top-18 z-40 rounded-2xl border border-black/15 bg-white p-3 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 dark:border-white/15 dark:bg-[#151e18]"
        >
          <div className="mb-2 flex items-center justify-between gap-2 border-b border-black/10 pb-2 dark:border-white/10">
            <h2 className="text-sm font-extrabold">{t('extra.notifications')}</h2>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markAll.isPending}
                onClick={() => void markAll.mutateAsync()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#f94e06] hover:underline cursor-pointer disabled:opacity-50"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {t('extra.markAllRead')}
              </button>
            )}
          </div>

          <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
            {notifications.length === 0 ? (
              <p className="py-6 text-center text-xs text-neutral-500">
                {t('extra.noNotifications')}
              </p>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleOpenItem(n)}
                  className={`w-full rounded-xl p-2.5 text-left transition-colors cursor-pointer ${
                    n.read
                      ? 'hover:bg-black/5 dark:hover:bg-white/5 opacity-80'
                      : 'bg-[#fcebe5]/75 hover:bg-[#fcebe5] dark:bg-[#f94e06]/15 dark:hover:bg-[#f94e06]/25'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-[#0b0b0b] dark:text-white">
                      {n.title}
                    </span>
                    {!n.read && (
                      <span
                        aria-hidden="true"
                        className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#f94e06]"
                      />
                    )}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-neutral-600 dark:text-neutral-300">
                    {n.body}
                  </p>
                  <p className="mt-1 text-[10px] text-neutral-500">
                    {formatShortDate(n.created_at)}
                  </p>
                </button>
              ))
            )}
          </div>

          <div className="mt-2 space-y-2 border-t border-black/10 pt-2 dark:border-white/10">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-full"
              loading={testNotif.isPending}
              onClick={() => void handleTriggerTest()}
            >
              <Send className="h-3.5 w-3.5" />
              {t('extra.testNotification')}
            </Button>
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="block text-center text-xs font-bold text-[#f94e06] hover:underline"
            >
              {t('extra.viewAllNotifications')}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
