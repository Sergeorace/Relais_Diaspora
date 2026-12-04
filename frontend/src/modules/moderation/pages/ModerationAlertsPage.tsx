import React from 'react';
import { Link } from 'react-router-dom';
import { RotateCcw, ShieldAlert, Scale } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { matchesSearch } from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import { useAlertActionMutation, useModerationAlerts } from '../api/useModerationQueries';

export function ModerationAlertsPage() {
  const { t } = useTranslation();
  const showToast = useAppStore((s) => s.showToast);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const { data: alerts = [] } = useModerationAlerts();
  const actionMutation = useAlertActionMutation();

  const filteredAlerts = alerts.filter((a) =>
    matchesSearch(
      searchQuery,
      a.user_pseudonym,
      a.mission_reference,
      a.category,
      a.excerpt,
      a.alert_status
    )
  );

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold">{t('admin.detectionAlerts')}</h1>
          <Link to="/moderation/disputes">
            <Button size="sm" variant="secondary">
              <Scale className="h-4 w-4" />
              {t('nav.disputes')}
            </Button>
          </Link>
        </div>

        <div className="space-y-3">
          {filteredAlerts.length === 0 ? (
            <Card className="text-center text-sm text-neutral-600">{t('common.noResults')}</Card>
          ) : (
            filteredAlerts.map((alert) => (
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
                      {alert.alert_status} · score {alert.score}
                    </Badge>
                  </div>
                  <p className="text-xs text-neutral-600 dark:text-neutral-300">
                    {alert.category} · {alert.excerpt}
                  </p>
                </div>

                {alert.alert_status === 'open' ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="danger"
                      loading={actionMutation.isPending}
                      onClick={() =>
                        void actionMutation.mutateAsync({ alertId: alert.id, action: 'restricted' })
                      }
                    >
                      {t('admin.restrict')}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void actionMutation.mutateAsync({ alertId: alert.id, action: 'warned' })
                      }
                    >
                      {t('admin.warn')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void actionMutation.mutateAsync({ alertId: alert.id, action: 'dismissed' })
                      }
                    >
                      {t('admin.ignore')}
                    </Button>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    loading={actionMutation.isPending}
                    onClick={() =>
                      void actionMutation
                        .mutateAsync({ alertId: alert.id, action: 'open' })
                        .then(() => showToast(t('extra.alertRestored'), 'info'))
                    }
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t('extra.restoreAlert')}
                  </Button>
                )}
              </Card>
            ))
          )}
        </div>
      </div>
    </AppShell>
  );
}
