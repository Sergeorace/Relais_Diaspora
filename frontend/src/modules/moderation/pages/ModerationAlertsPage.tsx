import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { RotateCcw, Scale, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { CardSkeleton } from '../../../components/ui/Skeleton';
import { formatShortDate, matchesSearch, searchKeywordsForStatus } from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import type { ContactAlertItem } from '../types';
import { useAlertActionMutation, useModerationAlerts } from '../api/useModerationQueries';

type AlertAction = 'open' | 'warned' | 'dismissed' | 'restricted';
type AlertTab = 'all' | 'open' | 'handled';

const ALERT_STATUS_I18N: Record<ContactAlertItem['alert_status'], string> = {
  open: 'admin.alertStatusOpen',
  warned: 'admin.alertStatusWarned',
  dismissed: 'admin.alertStatusDismissed',
  restricted: 'admin.alertStatusRestricted',
};

const ALERT_CATEGORY_I18N: Record<ContactAlertItem['category'], string> = {
  phone: 'admin.alertCatPhone',
  email_link_social: 'admin.alertCatEmailLink',
  manager_contact: 'admin.alertCatManager',
  bypass: 'admin.alertCatBypass',
};

export function ModerationAlertsPage() {
  const { t } = useTranslation();
  const showToast = useAppStore((s) => s.showToast);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const { data: alerts = [], isLoading, isError, refetch } = useModerationAlerts();
  const actionMutation = useAlertActionMutation();
  const [activeTab, setActiveTab] = useState<AlertTab>('all');
  const [pendingAction, setPendingAction] = useState<{ id: number; action: AlertAction } | null>(
    null
  );

  const searchFiltered = alerts.filter((a) =>
    matchesSearch(
      searchQuery,
      a.user_pseudonym,
      a.mission_reference,
      a.category,
      t(ALERT_CATEGORY_I18N[a.category]),
      a.excerpt,
      a.alert_status,
      t(ALERT_STATUS_I18N[a.alert_status]),
      searchKeywordsForStatus(a.alert_status)
    )
  );
  const openCount = searchFiltered.filter((a) => a.alert_status === 'open').length;
  const handledCount = searchFiltered.filter((a) => a.alert_status !== 'open').length;
  const filteredAlerts = searchFiltered.filter((a) =>
    activeTab === 'all'
      ? true
      : activeTab === 'open'
        ? a.alert_status === 'open'
        : a.alert_status !== 'open'
  );

  const tabs: Array<{ key: AlertTab; label: string; count: number }> = [
    { key: 'all', label: t('admin.alertTabAll'), count: searchFiltered.length },
    { key: 'open', label: t('admin.alertTabOpen'), count: openCount },
    { key: 'handled', label: t('admin.alertTabHandled'), count: handledCount },
  ];

  const handleAction = async (alertId: number, action: AlertAction) => {
    setPendingAction({ id: alertId, action });
    try {
      await actionMutation.mutateAsync({ alertId, action });
      const msgKey =
        action === 'restricted'
          ? 'admin.alertRestrictedSuccess'
          : action === 'warned'
            ? 'admin.alertWarnedSuccess'
            : action === 'dismissed'
              ? 'admin.alertDismissedSuccess'
              : 'extra.alertRestored';
      showToast(t(msgKey), action === 'open' ? 'info' : 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold">{t('admin.detectionAlerts')}</h1>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label={t('admin.detectionAlerts')}
              className="inline-flex rounded-xl border border-black/10 bg-white p-1 dark:border-white/10 dark:bg-[#151e18]"
            >
              {tabs.map((tab) => {
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.key)}
                    className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      active
                        ? 'bg-[#0b0b0b] text-white dark:bg-[#f94e06]'
                        : 'text-neutral-600 hover:text-[#0b0b0b] dark:text-neutral-300 dark:hover:text-white'
                    }`}
                  >
                    {tab.label} ({tab.count})
                  </button>
                );
              })}
            </div>

            <Link to="/moderation/disputes">
              <Button size="sm" variant="secondary">
                <Scale className="h-4 w-4" />
                {t('nav.disputes')}
              </Button>
            </Link>
          </div>
        </div>

        <div className="space-y-3">
          {isLoading ? (
            <div className="space-y-3" aria-label={t('admin.loadingAlerts')}>
              <CardSkeleton />
              <CardSkeleton />
            </div>
          ) : isError ? (
            <Card className="flex flex-wrap items-center justify-between gap-3 border-red-200 dark:border-red-900/50">
              <p className="text-sm font-medium text-red-700 dark:text-red-300">
                {t('admin.loadAlertsError')}
              </p>
              <Button size="sm" variant="outline" onClick={() => void refetch()}>
                {t('common.retry')}
              </Button>
            </Card>
          ) : filteredAlerts.length === 0 ? (
            <Card className="text-center text-sm text-neutral-600 dark:text-neutral-300">
              {t('common.noResults')}
            </Card>
          ) : (
            filteredAlerts.map((alert) => {
              const isRowBusy = actionMutation.isPending && pendingAction?.id === alert.id;
              return (
                <Card key={alert.id} className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <ShieldAlert className="h-4 w-4 text-[#f94e06]" />
                      <span className="font-bold">{alert.user_pseudonym}</span>
                      <Badge tone="dark">{alert.mission_reference}</Badge>
                      <Badge
                        tone={
                          alert.alert_status === 'restricted'
                            ? 'danger'
                            : alert.alert_status === 'open'
                              ? 'warning'
                              : 'neutral'
                        }
                      >
                        {t(ALERT_STATUS_I18N[alert.alert_status])} · score {alert.score}
                      </Badge>
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-300">
                      <span className="font-semibold">
                        {t(ALERT_CATEGORY_I18N[alert.category])}
                      </span>{' '}
                      · {alert.excerpt} ·{' '}
                      <span className="text-neutral-500">{formatShortDate(alert.created_at)}</span>
                    </p>
                  </div>

                  {alert.alert_status === 'open' ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="danger"
                        loading={isRowBusy && pendingAction?.action === 'restricted'}
                        disabled={actionMutation.isPending}
                        onClick={() => void handleAction(alert.id, 'restricted')}
                      >
                        {t('admin.restrict')}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        loading={isRowBusy && pendingAction?.action === 'warned'}
                        disabled={actionMutation.isPending}
                        onClick={() => void handleAction(alert.id, 'warned')}
                      >
                        {t('admin.warn')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={isRowBusy && pendingAction?.action === 'dismissed'}
                        disabled={actionMutation.isPending}
                        onClick={() => void handleAction(alert.id, 'dismissed')}
                      >
                        {t('admin.ignore')}
                      </Button>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      loading={isRowBusy && pendingAction?.action === 'open'}
                      disabled={actionMutation.isPending}
                      onClick={() => void handleAction(alert.id, 'open')}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {t('extra.restoreAlert')}
                    </Button>
                  )}
                </Card>
              );
            })
          )}
        </div>
      </div>
    </AppShell>
  );
}
