import React from 'react';
import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { CardSkeleton } from '../../../components/ui/Skeleton';
import { formatCurrency, matchesSearch } from '../../../lib/format';
import { downloadLedgerExcel } from '../../../lib/receiptExport';
import { useAppStore } from '../../../lib/store';
import {
  useAlertActionMutation,
  useDisputes,
  useModerationAlerts,
  useResolveDisputeMutation,
} from '../../moderation';
import {
  useAdminOverview,
  useAdminUsers,
  useLedgerEntries,
  useUpdateUserMutation,
} from '../api/useAdminQueries';

export function AdminOverviewPage() {
  const { t } = useTranslation();
  const currency = useAppStore((s) => s.currency);
  const searchQuery = useAppStore((s) => s.searchQuery);

  const { data: overview, isLoading } = useAdminOverview();
  const { data: ledger = [] } = useLedgerEntries();
  const { data: alerts = [] } = useModerationAlerts();
  const { data: disputes = [] } = useDisputes();
  const { data: users = [] } = useAdminUsers();

  const alertAction = useAlertActionMutation();
  const resolveDispute = useResolveDisputeMutation();
  const updateUser = useUpdateUserMutation();

  const handleExport = () => {
    downloadLedgerExcel(ledger);
  };

  const kpiCards = overview
    ? [
        { label: t('admin.openAlerts'), value: overview.kpis.open_alerts },
        { label: t('admin.disputesToResolve'), value: overview.kpis.open_disputes },
        { label: t('admin.providersToVerify'), value: overview.kpis.pending_providers },
        { label: t('admin.restrictedAccounts'), value: overview.kpis.restricted_users },
      ]
    : [];

  const openAlerts = alerts
    .filter(
      (a) =>
        a.alert_status === 'open' &&
        matchesSearch(searchQuery, a.category, a.mission_reference, a.user_pseudonym, a.excerpt)
    )
    .slice(0, 3);
  const openDispute =
    disputes.find(
      (d) =>
        d.status === 'open' &&
        matchesSearch(searchQuery, d.mission_reference, d.reason, ...d.timeline_notes)
    ) ?? null;
  const pendingProviders = users.filter(
    (u) =>
      u.role === 'intervenant' &&
      u.verification_status === 'pending' &&
      matchesSearch(searchQuery, u.pseudonym, u.role, u.verification_status)
  );
  const maxBar = Math.max(1, ...(overview?.detections_7d ?? [1]));
  const dayLabels = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black sm:text-3xl">{t('admin.overview')}</h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-300">
              {t('admin.overviewSub')}
            </p>
          </div>
          <Button size="sm" onClick={handleExport}>
            <Download className="h-4 w-4" />
            {t('admin.exportJournal')}
          </Button>
        </div>

        {/* 4 KPI Cards (PDF Page 23) */}
        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {kpiCards.map((item) => (
              <Card key={item.label}>
                <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                  {item.label}
                </p>
                <p className="mt-1.5 text-3xl font-black">{item.value}</p>
              </Card>
            ))}
          </div>
        )}

        {/* 2-Column Layout matching PDF Page 23 */}
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <Card className="space-y-3 overflow-x-auto">
              <h2 className="text-base font-extrabold">{t('admin.detectionAlerts')}</h2>
              {openAlerts.length === 0 ? (
                <p className="text-xs text-neutral-500">{t('common.noResults')}</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <tbody className="divide-y divide-black/5 dark:divide-white/5">
                    {openAlerts.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2.5 pr-2 font-bold">{a.category}</td>
                        <td className="py-2.5 pr-2">
                          {a.mission_reference} · {a.user_pseudonym}
                        </td>
                        <td className="py-2.5 pr-2">
                          <Badge tone={a.score >= 70 ? 'accent' : 'neutral'}>{a.score}</Badge>
                        </td>
                        <td className="py-2.5 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void alertAction.mutateAsync({
                                alertId: a.id,
                                action: a.score >= 75 ? 'restricted' : 'warned',
                              })
                            }
                          >
                            {a.score >= 75 ? t('admin.restrict') : t('admin.warn')}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>

            {overview && (
              <Card className="space-y-3">
                <h2 className="text-base font-extrabold">{t('admin.detections7d')}</h2>
                <svg
                  viewBox="0 0 350 110"
                  className="h-32 w-full"
                  role="img"
                  aria-label={t('admin.detections7d')}
                >
                  {overview.detections_7d.map((val, idx) => {
                    const barH = Math.round((val / maxBar) * 74);
                    const x = 14 + idx * 48;
                    const y = 86 - barH;
                    return (
                      <g key={idx}>
                        <rect x={x} y={y} width="26" height={barH} rx="6" fill="#f94e06" />
                        <text
                          x={x + 13}
                          y="103"
                          textAnchor="middle"
                          fontSize="10"
                          fill="currentColor"
                        >
                          {dayLabels[idx] ?? `J${idx}`}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </Card>
            )}
          </div>

          <div className="space-y-5 lg:col-span-5">
            {openDispute && (
              <Card className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-extrabold">
                    Litige · {openDispute.mission_reference}
                  </h2>
                  {openDispute.over_72h && <Badge tone="accent">&gt; 72 h</Badge>}
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-300">
                  {formatCurrency(openDispute.amount_xof, currency)} · {openDispute.reason}
                </p>
                <div className="space-y-2">
                  <Button
                    className="w-full"
                    size="sm"
                    loading={resolveDispute.isPending}
                    onClick={() =>
                      void resolveDispute.mutateAsync({
                        disputeId: openDispute.id,
                        decision: 'release_to_intervenant',
                        decision_note: t('admin.releaseToProvider'),
                      })
                    }
                  >
                    {t('admin.releaseToProvider')}
                  </Button>
                  <Button
                    className="w-full"
                    size="sm"
                    variant="outline"
                    loading={resolveDispute.isPending}
                    onClick={() =>
                      void resolveDispute.mutateAsync({
                        disputeId: openDispute.id,
                        decision: 'refund_to_client',
                        decision_note: t('admin.refundClient'),
                      })
                    }
                  >
                    {t('admin.refundClient')}
                  </Button>
                </div>
              </Card>
            )}

            <Card className="space-y-3">
              <h2 className="text-base font-extrabold">{t('admin.providersToVerify')}</h2>
              {pendingProviders.length === 0 ? (
                <p className="text-xs text-neutral-500">{t('common.noResults')}</p>
              ) : (
                <div className="space-y-2.5">
                  {pendingProviders.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-100 text-xs font-bold dark:bg-white/10">
                          {p.pseudonym[0]}
                        </span>
                        <span className="text-xs font-bold">{p.pseudonym}</span>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        loading={updateUser.isPending}
                        onClick={() =>
                          void updateUser.mutateAsync({
                            userId: p.id,
                            verification_status: 'approved',
                          })
                        }
                      >
                        {t('admin.approve')}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
