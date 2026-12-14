import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { ConfirmDialog } from '../../../components/shared/ConfirmDialog';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { CardSkeleton } from '../../../components/ui/Skeleton';
import {
  formatCurrency,
  matchesSearch,
  searchKeywordsForRole,
  searchKeywordsForStatus,
} from '../../../lib/format';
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

function buildRollingDayLabels(count: number, locale: string) {
  const shortFmt = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  const fullFmt = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const today = new Date();
  return Array.from({ length: count }, (_, idx) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (count - 1 - idx));
    const rawShort = shortFmt.format(date).replace(/\.$/, '');
    const short = rawShort.charAt(0).toUpperCase() + rawShort.slice(1, 3);
    return {
      short,
      full: fullFmt.format(date),
    };
  });
}

export function AdminOverviewPage() {
  const { t, i18n } = useTranslation();
  const currency = useAppStore((s) => s.currency);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const showToast = useAppStore((s) => s.showToast);

  const { data: overview, isLoading, isError, refetch } = useAdminOverview();
  const { data: ledger = [] } = useLedgerEntries();
  const { data: alerts = [] } = useModerationAlerts();
  const { data: disputes = [] } = useDisputes();
  const { data: users = [] } = useAdminUsers();

  const alertAction = useAlertActionMutation();
  const resolveDispute = useResolveDisputeMutation();
  const updateUser = useUpdateUserMutation();
  const [pendingDecision, setPendingDecision] = useState<
    'release_to_intervenant' | 'refund_to_client' | null
  >(null);
  const [pendingAlertId, setPendingAlertId] = useState<number | null>(null);
  const [pendingProviderId, setPendingProviderId] = useState<number | null>(null);

  const handleExport = () => {
    downloadLedgerExcel(ledger);
  };

  const handleAlertQuickAction = async (alertId: number, action: 'restricted' | 'warned') => {
    setPendingAlertId(alertId);
    try {
      await alertAction.mutateAsync({ alertId, action });
      showToast(
        action === 'restricted'
          ? t('admin.alertRestrictedSuccess')
          : t('admin.alertWarnedSuccess'),
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    } finally {
      setPendingAlertId(null);
    }
  };

  const handleApproveProvider = async (userId: number) => {
    setPendingProviderId(userId);
    try {
      await updateUser.mutateAsync({ userId, verification_status: 'approved' });
      showToast(t('admin.providerApproved'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    } finally {
      setPendingProviderId(null);
    }
  };

  const handleConfirmDispute = async () => {
    if (!pendingDecision || !openDispute) return;
    try {
      await resolveDispute.mutateAsync({
        disputeId: openDispute.id,
        decision: pendingDecision,
        decision_note:
          pendingDecision === 'release_to_intervenant'
            ? t('admin.releaseToProvider')
            : t('admin.refundClient'),
      });
      setPendingDecision(null);
      showToast(t('extra.disputeResolvedSuccess'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  const kpiCards = overview
    ? [
        { label: t('admin.openAlerts'), value: overview.kpis.open_alerts, to: '/moderation' },
        {
          label: t('admin.disputesToResolve'),
          value: overview.kpis.open_disputes,
          to: '/moderation/disputes',
        },
        {
          label: t('admin.providersToVerify'),
          value: overview.kpis.pending_providers,
          to: '/admin/providers',
        },
        {
          label: t('admin.restrictedAccounts'),
          value: overview.kpis.restricted_users,
          to: '/admin/users',
        },
      ]
    : [];

  const openAlerts = alerts
    .filter(
      (a) =>
        a.alert_status === 'open' &&
        matchesSearch(
          searchQuery,
          a.category,
          a.mission_reference,
          a.user_pseudonym,
          a.excerpt,
          a.alert_status,
          searchKeywordsForStatus(a.alert_status)
        )
    )
    .slice(0, 3);
  const openDispute =
    disputes.find(
      (d) =>
        d.status === 'open' &&
        matchesSearch(
          searchQuery,
          d.mission_reference,
          d.reason,
          d.status,
          searchKeywordsForStatus(d.status),
          ...d.timeline_notes
        )
    ) ?? null;
  const pendingProviders = users.filter(
    (u) =>
      u.role === 'intervenant' &&
      u.verification_status === 'pending' &&
      matchesSearch(
        searchQuery,
        u.pseudonym,
        u.role,
        searchKeywordsForRole(u.role),
        u.verification_status,
        searchKeywordsForStatus(u.verification_status)
      )
  );
  const detections7d = overview?.detections_7d ?? [];
  const totalDetections7d = detections7d.reduce((sum, n) => sum + n, 0);
  const maxBar = Math.max(1, ...detections7d);
  const dayLabels = buildRollingDayLabels(detections7d.length || 7, i18n.language);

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

        {/* 4 KPI Cards */}
        {isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : isError ? (
          <Card className="flex flex-wrap items-center justify-between gap-3 border-red-200 dark:border-red-900/50">
            <p className="text-sm font-medium text-red-700 dark:text-red-300">
              {t('admin.loadOverviewError')}
            </p>
            <Button size="sm" variant="outline" onClick={() => void refetch()}>
              {t('common.retry')}
            </Button>
          </Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {kpiCards.map((item) => (
              <Link key={item.label} to={item.to} className="block transition-transform hover:-translate-y-0.5">
                <Card className="h-full hover:border-[#f94e06]/40">
                  <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                    {item.label}
                  </p>
                  <p className="mt-1.5 text-3xl font-black">{item.value}</p>
                </Card>
              </Link>
            ))}
          </div>
        )}

        {/* 2-Column Layout */}
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <Card className="space-y-3 overflow-x-auto">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold">{t('admin.detectionAlerts')}</h2>
                <Link
                  to="/moderation"
                  className="text-xs font-bold text-[#f94e06] hover:underline"
                >
                  {t('admin.viewAll')}
                </Link>
              </div>
              {openAlerts.length === 0 ? (
                <p className="text-xs text-neutral-500">{t('common.noResults')}</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <tbody className="divide-y divide-black/5 dark:divide-white/5">
                    {openAlerts.map((a) => {
                      const action = a.score >= 75 ? 'restricted' : 'warned';
                      return (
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
                              loading={alertAction.isPending && pendingAlertId === a.id}
                              disabled={alertAction.isPending}
                              onClick={() => void handleAlertQuickAction(a.id, action)}
                            >
                              {a.score >= 75 ? t('admin.restrict') : t('admin.warn')}
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </Card>

            {overview && (
              <Card className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-extrabold">{t('admin.detections7d')}</h2>
                  <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                    {t('admin.detections7dTotal', { count: totalDetections7d })}
                  </span>
                </div>
                {totalDetections7d === 0 && (
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {t('admin.detections7dEmpty')}
                  </p>
                )}
                <svg
                  viewBox="0 0 350 112"
                  className="h-32 w-full"
                  role="img"
                  aria-label={t('admin.detections7d')}
                >
                  <line
                    x1="8"
                    y1="86"
                    x2="342"
                    y2="86"
                    stroke="currentColor"
                    strokeOpacity="0.14"
                    strokeWidth="1"
                  />
                  {detections7d.map((val, idx) => {
                    const barH = val > 0 ? Math.max(6, Math.round((val / maxBar) * 62)) : 0;
                    const x = 14 + idx * 48;
                    const y = 86 - barH;
                    const label = dayLabels[idx] ?? { short: `J${idx}`, full: `J${idx}` };
                    const isToday = idx === detections7d.length - 1;
                    return (
                      <g key={idx}>
                        <title>{`${label.full} : ${val}`}</title>
                        <rect
                          x={x}
                          y="24"
                          width="26"
                          height="62"
                          rx="6"
                          fill="currentColor"
                          fillOpacity="0.06"
                        />
                        {val > 0 ? (
                          <>
                            <rect x={x} y={y} width="26" height={barH} rx="6" fill="#f94e06" />
                            <text
                              x={x + 13}
                              y={y - 5}
                              textAnchor="middle"
                              fontSize="10"
                              fontWeight="700"
                              fill="currentColor"
                            >
                              {val}
                            </text>
                          </>
                        ) : (
                          <text
                            x={x + 13}
                            y="81"
                            textAnchor="middle"
                            fontSize="9"
                            fill="currentColor"
                            fillOpacity="0.45"
                          >
                            0
                          </text>
                        )}
                        <text
                          x={x + 13}
                          y="104"
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight={isToday ? '700' : '500'}
                          fill="currentColor"
                          fillOpacity={isToday ? 1 : 0.75}
                        >
                          {label.short}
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
                    {t('admin.disputeLabel')} · {openDispute.mission_reference}
                  </h2>
                  <div className="flex items-center gap-2">
                    {openDispute.over_72h && (
                      <Badge tone="accent">&gt; {openDispute.timeout_hours ?? 72} h</Badge>
                    )}
                    <Link
                      to="/moderation/disputes"
                      className="text-xs font-bold text-[#f94e06] hover:underline"
                    >
                      {t('admin.viewAll')}
                    </Link>
                  </div>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-300">
                  {formatCurrency(openDispute.amount_xof, currency)} · {openDispute.reason}
                </p>
                <div className="space-y-2">
                  <Button
                    className="w-full"
                    size="sm"
                    loading={resolveDispute.isPending}
                    onClick={() => setPendingDecision('release_to_intervenant')}
                  >
                    {t('admin.releaseToProvider')}
                  </Button>
                  <Button
                    className="w-full"
                    size="sm"
                    variant="outline"
                    loading={resolveDispute.isPending}
                    onClick={() => setPendingDecision('refund_to_client')}
                  >
                    {t('admin.refundClient')}
                  </Button>
                </div>
              </Card>
            )}

            <Card className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold">{t('admin.providersToVerify')}</h2>
                <Link
                  to="/admin/providers"
                  className="text-xs font-bold text-[#f94e06] hover:underline"
                >
                  {t('admin.viewAll')}
                </Link>
              </div>
              {pendingProviders.length === 0 ? (
                <p className="text-xs text-neutral-500">{t('common.noResults')}</p>
              ) : (
                <div className="space-y-2.5">
                  {pendingProviders.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-100 text-xs font-bold dark:bg-white/10">
                          {(p.pseudonym[0] ?? '?').toUpperCase()}
                        </span>
                        <span className="text-xs font-bold">{p.pseudonym}</span>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        loading={updateUser.isPending && pendingProviderId === p.id}
                        disabled={updateUser.isPending}
                        onClick={() => void handleApproveProvider(p.id)}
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

      <ConfirmDialog
        open={Boolean(pendingDecision && openDispute)}
        title={t('extra.disputeConfirmTitle')}
        description={
          pendingDecision && openDispute
            ? pendingDecision === 'release_to_intervenant'
              ? t('extra.disputeConfirmRelease', {
                  amount: formatCurrency(openDispute.amount_xof, currency),
                  ref: openDispute.mission_reference,
                })
              : t('extra.disputeConfirmRefund', {
                  amount: formatCurrency(openDispute.amount_xof, currency),
                  ref: openDispute.mission_reference,
                })
            : ''
        }
        confirmLabel={
          pendingDecision === 'release_to_intervenant'
            ? t('admin.releaseToProvider')
            : t('admin.refundClient')
        }
        danger={pendingDecision === 'refund_to_client'}
        loading={resolveDispute.isPending}
        onCancel={() => {
          if (!resolveDispute.isPending) setPendingDecision(null);
        }}
        onConfirm={() => void handleConfirmDispute()}
      />
    </AppShell>
  );
}
