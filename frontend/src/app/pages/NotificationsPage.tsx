import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Bell, Check, CheckCheck, Send } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../components/layout/AppShell';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { formatShortDate, matchesSearch } from '../../lib/format';
import { useAppStore } from '../../lib/store';
import {
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotifications,
  useSendTestNotificationMutation,
} from '../../hooks/useNotifications';
import { usePushNotifications } from '../../hooks/usePushNotifications';
import type { AppNotificationItem } from '../../types/domain';

type NotificationFilter = 'all' | 'unread';

/**
 * Full notifications center accessible from the main navigation menu for every role.
 * Shares React Query + IndexedDB persistence with NotificationsPopover.
 */
export function NotificationsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const showToast = useAppStore((s) => s.showToast);
  const searchQuery = useAppStore((s) => s.searchQuery);

  const [filter, setFilter] = useState<NotificationFilter>('all');

  const { data: notifications = [], isLoading } = useNotifications();
  const markRead = useMarkNotificationReadMutation();
  const markAll = useMarkAllNotificationsReadMutation();
  const testNotif = useSendTestNotificationMutation();
  const { pushEnabled, subscribe } = usePushNotifications();

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  const filtered = useMemo(
    () =>
      notifications.filter(
        (n) =>
          (filter === 'all' || !n.read) && matchesSearch(searchQuery, n.title, n.body, n.target_url)
      ),
    [notifications, filter, searchQuery]
  );

  const handleOpenItem = (item: AppNotificationItem) => {
    if (!item.read) {
      void markRead.mutateAsync(item.id);
    }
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
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-black tracking-tight">{t('extra.notifications')}</h1>
              {unreadCount > 0 && (
                <Badge tone="accent">
                  {unreadCount} {t('extra.filterUnread').toLowerCase()}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
              {t('extra.notificationsSubtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              loading={testNotif.isPending}
              onClick={() => void handleTriggerTest()}
            >
              <Send className="h-3.5 w-3.5" />
              {t('extra.testNotification')}
            </Button>

            {unreadCount > 0 && (
              <Button
                type="button"
                size="sm"
                variant="primary"
                loading={markAll.isPending}
                onClick={() => void markAll.mutateAsync()}
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {t('extra.markAllRead')}
              </Button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              filter === 'all'
                ? 'bg-[#0b0b0b] text-white dark:bg-white dark:text-[#0b0b0b]'
                : 'border border-black/15 bg-white text-neutral-700 hover:bg-neutral-50 dark:border-white/15 dark:bg-[#151e18] dark:text-neutral-200'
            }`}
          >
            {t('extra.filterAll')} ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('unread')}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              filter === 'unread'
                ? 'bg-[#0b0b0b] text-white dark:bg-white dark:text-[#0b0b0b]'
                : 'border border-black/15 bg-white text-neutral-700 hover:bg-neutral-50 dark:border-white/15 dark:bg-[#151e18] dark:text-neutral-200'
            }`}
          >
            {t('extra.filterUnread')} ({unreadCount})
          </button>
        </div>

        <Card className="divide-y divide-black/10 p-0 overflow-hidden dark:divide-white/10">
          {isLoading ? (
            <div className="p-8 text-center text-sm text-neutral-500">…</div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 p-10 text-center">
              <Bell className="h-8 w-8 text-neutral-400" />
              <p className="text-sm font-medium text-neutral-600 dark:text-neutral-300">
                {filter === 'unread' ? t('extra.allCaughtUp') : t('extra.noNotifications')}
              </p>
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className={`flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center transition-colors ${
                  item.read
                    ? 'bg-white/60 dark:bg-transparent'
                    : 'bg-[#fcebe5]/75 dark:bg-[#f94e06]/12'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    {!item.read && (
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#f94e06]"
                      />
                    )}
                    <h2 className="text-sm font-extrabold text-[#0b0b0b] dark:text-white">
                      {item.title}
                    </h2>
                    <span className="text-[11px] font-medium text-neutral-500">
                      {formatShortDate(item.created_at)}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
                    {item.body}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {!item.read && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void markRead.mutateAsync(item.id)}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {t('extra.markAsRead')}
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => handleOpenItem(item)}
                  >
                    {t('extra.openTarget')}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </Card>
      </div>
    </AppShell>
  );
}
