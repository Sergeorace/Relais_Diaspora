import React, { useState } from 'react';
import { Download, Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { CardSkeleton } from '../../../components/ui/Skeleton';
import {
  formatCurrency,
  formatShortDate,
  matchesSearch,
  searchKeywordsForStatus,
} from '../../../lib/format';
import { downloadLedgerExcel } from '../../../lib/receiptExport';
import { useAppStore } from '../../../lib/store';
import type { LedgerEntryItem, PaymentState } from '../../../types/domain';
import { useAdminMessageBackups, useLedgerEntries, useLedgerSummary } from '../api/useAdminQueries';

type LedgerTab = 'payments' | 'backups';

const PAYMENT_STATE_I18N: Record<PaymentState, string> = {
  initiated: 'status.payInitiated',
  awaiting_funds: 'status.payAwaitingFunds',
  escrowed: 'status.payEscrowed',
  payout_sent: 'status.payPayoutSent',
  awaiting_confirmation: 'status.payAwaitingConfirm',
  closed: 'status.payClosed',
  disputed: 'status.payDisputed',
  refunded: 'status.payRefunded',
};

const LEDGER_EVENT_I18N: Record<string, string> = {
  funds_confirmed: 'extra.ledgerEventFundsConfirmed',
  'psp.funds_captured': 'extra.ledgerEventFundsConfirmed',
  payout_sent: 'extra.ledgerEventPayoutSent',
  'milestone.payout_sent': 'extra.ledgerEventPayoutSent',
  delivery_confirmed: 'extra.ledgerEventDeliveryConfirmed',
  'delivery.code_confirmed': 'extra.ledgerEventDeliveryConfirmed',
  dispute_opened: 'extra.ledgerEventDisputeOpened',
  'dispute.opened': 'extra.ledgerEventDisputeOpened',
  dispute_resolved: 'extra.ledgerEventDisputeResolved',
  refunded: 'extra.ledgerEventRefunded',
  funds_failed: 'extra.ledgerEventFailed',
};

const BACKUP_EVENT_I18N: Record<'created' | 'edited' | 'deleted', string> = {
  created: 'extra.backupEventCreated',
  edited: 'extra.backupEventEdited',
  deleted: 'extra.backupEventDeleted',
};

function imageExtensionFromUrl(url: string): string {
  const m = /^data:image\/(png|jpeg|jpg|webp)/i.exec(url);
  if (!m) return 'jpg';
  return m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
}

function describeLedgerFlow(entry: LedgerEntryItem): {
  labelKey: string;
  tone: 'success' | 'accent' | 'warning' | 'danger' | 'neutral';
  amountPrefix: string;
  amountClass: string;
} {
  if (entry.to_state === 'disputed') {
    return {
      labelKey: 'extra.ledgerFlowDisputeHold',
      tone: 'danger',
      amountPrefix: '',
      amountClass: 'text-neutral-600 dark:text-neutral-300',
    };
  }
  if (entry.to_state === 'refunded') {
    return {
      labelKey: 'extra.ledgerFlowRefundOut',
      tone: 'warning',
      amountPrefix: '- ',
      amountClass: 'text-amber-700 dark:text-amber-300',
    };
  }
  if (entry.to_state === 'escrowed' || entry.direction === 'credit') {
    return {
      labelKey: 'extra.ledgerFlowEscrowIn',
      tone: 'success',
      amountPrefix: '+ ',
      amountClass: 'text-emerald-700 dark:text-emerald-300',
    };
  }
  if (entry.to_state === 'payout_sent' || entry.to_state === 'closed' || entry.direction === 'debit') {
    return {
      labelKey: 'extra.ledgerFlowPayoutOut',
      tone: 'accent',
      amountPrefix: '→ ',
      amountClass: 'text-[#b83700] dark:text-orange-300',
    };
  }
  return {
    labelKey: 'extra.ledgerFlowStateOnly',
    tone: 'neutral',
    amountPrefix: '',
    amountClass: 'text-neutral-600 dark:text-neutral-300',
  };
}

export function AdminLedgerPage() {
  const { t } = useTranslation();
  const currency = useAppStore((s) => s.currency);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const [tab, setTab] = useState<LedgerTab>('payments');

  const {
    data: entries = [],
    isLoading: isLedgerLoading,
    isError: isLedgerError,
    refetch: refetchLedger,
  } = useLedgerEntries();
  const { data: summary } = useLedgerSummary();
  const {
    data: backups = [],
    isLoading: isBackupsLoading,
    isError: isBackupsError,
    refetch: refetchBackups,
  } = useAdminMessageBackups();

  const translatePaymentState = (state: PaymentState | null): string => {
    if (!state) return '—';
    const key = PAYMENT_STATE_I18N[state];
    return key ? t(key) : state;
  };

  const filteredEntries = entries.filter((e) => {
    const flow = describeLedgerFlow(e);
    const fromLabel = e.from_state ? translatePaymentState(e.from_state) : '';
    const toLabel = translatePaymentState(e.to_state);
    const eventLabel = LEDGER_EVENT_I18N[e.event_type] ? t(LEDGER_EVENT_I18N[e.event_type]) : '';
    return matchesSearch(
      searchQuery,
      e.mission_reference,
      e.payment_id,
      t(flow.labelKey),
      e.from_state,
      fromLabel,
      searchKeywordsForStatus(e.from_state),
      e.to_state,
      toLabel,
      searchKeywordsForStatus(e.to_state),
      e.event_type,
      eventLabel,
      e.external_event_id,
      e.amount_xof
    );
  });

  const filteredBackups = backups.filter((b) =>
    matchesSearch(
      searchQuery,
      b.mission_reference,
      b.sender?.pseudonym,
      b.actor_pseudonym,
      b.event_type,
      t(BACKUP_EVENT_I18N[b.event_type]),
      b.original_body,
      b.raw_body
    )
  );

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">{t('admin.ledgerTitle')}</h1>
            <p className="text-xs text-neutral-600 dark:text-neutral-300">
              {t('admin.ledgerReadonly')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label={t('admin.ledgerTitle')}
              className="inline-flex rounded-xl border border-black/10 bg-white p-1 dark:border-white/10 dark:bg-[#151e18]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'payments'}
                onClick={() => setTab('payments')}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  tab === 'payments'
                    ? 'bg-[#0b0b0b] text-white dark:bg-[#f94e06]'
                    : 'text-neutral-600 hover:text-[#0b0b0b] dark:text-neutral-300 dark:hover:text-white'
                }`}
              >
                {t('extra.ledgerTabPayments')} ({filteredEntries.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'backups'}
                onClick={() => setTab('backups')}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  tab === 'backups'
                    ? 'bg-[#0b0b0b] text-white dark:bg-[#f94e06]'
                    : 'text-neutral-600 hover:text-[#0b0b0b] dark:text-neutral-300 dark:hover:text-white'
                }`}
              >
                {t('extra.ledgerTabBackups')} ({filteredBackups.length})
              </button>
            </div>

            {tab === 'payments' && (
              <Button
                size="sm"
                variant="secondary"
                disabled={filteredEntries.length === 0}
                onClick={() => downloadLedgerExcel(filteredEntries)}
              >
                <Download className="h-4 w-4" />
                {t('admin.exportJournal')}
              </Button>
            )}
          </div>
        </div>

        {tab === 'payments' && summary && (
          <div className="grid gap-3 sm:grid-cols-3">
            <Card>
              <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                {t('extra.ledgerCollectedFees', { rate: summary.commission_percent })}
              </p>
              <p className="mt-1.5 text-2xl font-black text-[#f94e06]">
                {formatCurrency(summary.collected_fees_xof, currency)}
              </p>
              <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                {t('extra.ledgerCollectedFeesSub')}
              </p>
            </Card>
            <Card>
              <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                {t('extra.ledgerEscrowedVolume')}
              </p>
              <p className="mt-1.5 text-2xl font-black">
                {formatCurrency(summary.escrowed_volume_xof, currency)}
              </p>
              <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                {t('extra.ledgerEscrowedVolumeSub')}
              </p>
            </Card>
            <Card>
              <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                {t('extra.ledgerReleasedVolume')}
              </p>
              <p className="mt-1.5 text-2xl font-black text-emerald-700 dark:text-emerald-400">
                {formatCurrency(summary.released_volume_xof, currency)}
              </p>
              <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                {t('extra.ledgerReleasedVolumeSub')}
              </p>
            </Card>
          </div>
        )}

        {tab === 'payments' ? (
          isLedgerError ? (
            <Card className="flex flex-wrap items-center justify-between gap-3 border-red-200 dark:border-red-900/50">
              <p className="text-sm font-medium text-red-700 dark:text-red-300">
                {t('admin.loadLedgerError')}
              </p>
              <Button size="sm" variant="outline" onClick={() => void refetchLedger()}>
                {t('common.retry')}
              </Button>
            </Card>
          ) : (
            <Card padded={false} className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-black/10 bg-black/5 dark:border-white/10 dark:bg-white/5">
                  <tr>
                    <th className="px-4 py-3 font-bold">{t('extra.ledgerColMission')}</th>
                    <th className="px-4 py-3 font-bold">{t('extra.ledgerColFlow')}</th>
                    <th className="px-4 py-3 font-bold">{t('extra.ledgerColTransition')}</th>
                    <th className="px-4 py-3 font-bold">{t('extra.ledgerColEvent')}</th>
                    <th className="px-4 py-3 font-bold">{t('extra.ledgerColAmount')}</th>
                    <th className="px-4 py-3 font-bold">{t('extra.ledgerColDate')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 dark:divide-white/5">
                  {isLedgerLoading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-neutral-500">
                        {t('admin.loadingLedger')}
                      </td>
                    </tr>
                  ) : filteredEntries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-neutral-500">
                        {t('common.noResults')}
                      </td>
                    </tr>
                  ) : (
                    filteredEntries.map((e) => {
                      const flow = describeLedgerFlow(e);
                      const fromLabel = translatePaymentState(e.from_state);
                      const toLabel = translatePaymentState(e.to_state);
                      const eventLabelKey = LEDGER_EVENT_I18N[e.event_type];
                      return (
                        <tr key={e.id}>
                          <td className="px-4 py-3">
                            <div className="font-bold">{e.mission_reference}</div>
                            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                              {t('extra.ledgerPaymentId', { id: e.payment_id })}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={flow.tone}>{t(flow.labelKey)}</Badge>
                          </td>
                          <td className="px-4 py-3">
                            {fromLabel} → <Badge tone={flow.tone}>{toLabel}</Badge>
                          </td>
                          <td className="px-4 py-3">
                            {eventLabelKey ? (
                              <>
                                <div className="font-semibold">{t(eventLabelKey)}</div>
                                <div className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                                  {e.event_type}
                                </div>
                              </>
                            ) : (
                              <span className="font-mono">{e.event_type}</span>
                            )}
                          </td>
                          <td className={`px-4 py-3 font-bold ${flow.amountClass}`}>
                            {flow.amountPrefix}
                            {formatCurrency(e.amount_xof, currency)}
                          </td>
                          <td className="px-4 py-3 text-neutral-500">
                            {formatShortDate(e.created_at)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </Card>
          )
        ) : (
          <div className="space-y-3">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <Lock className="h-3.5 w-3.5" />
              <span>{t('extra.messageBackupReadonly')}</span>
            </p>

            {isBackupsLoading ? (
              <div className="space-y-3" aria-label={t('admin.loadingLedger')}>
                <CardSkeleton />
              </div>
            ) : isBackupsError ? (
              <Card className="flex flex-wrap items-center justify-between gap-3 border-red-200 dark:border-red-900/50">
                <p className="text-sm font-medium text-red-700 dark:text-red-300">
                  {t('admin.loadLedgerError')}
                </p>
                <Button size="sm" variant="outline" onClick={() => void refetchBackups()}>
                  {t('common.retry')}
                </Button>
              </Card>
            ) : (
              <Card padded={false} className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-black/10 bg-black/5 dark:border-white/10 dark:bg-white/5">
                    <tr>
                      <th className="px-4 py-3 font-bold">{t('admin.backupColMission')}</th>
                      <th className="px-4 py-3 font-bold">{t('admin.backupColSender')}</th>
                      <th className="px-4 py-3 font-bold">{t('admin.backupColAction')}</th>
                      <th className="px-4 py-3 font-bold">{t('admin.backupColBody')}</th>
                      <th className="px-4 py-3 font-bold">{t('admin.backupColDate')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5 dark:divide-white/5">
                    {filteredBackups.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-neutral-500">
                          {t('common.noResults')}
                        </td>
                      </tr>
                    ) : (
                      filteredBackups.map((b) => {
                        const safeRef = b.mission_reference.replace(/[^a-zA-Z0-9_-]/g, '');
                        return (
                          <tr key={b.id}>
                            <td className="px-4 py-3 font-bold">{b.mission_reference}</td>
                            <td className="px-4 py-3 font-semibold">
                              {b.sender?.pseudonym ?? '—'}
                            </td>
                            <td className="px-4 py-3">
                              <Badge
                                tone={
                                  b.event_type === 'deleted'
                                    ? 'danger'
                                    : b.event_type === 'edited'
                                      ? 'warning'
                                      : 'neutral'
                                }
                              >
                                {t(BACKUP_EVENT_I18N[b.event_type])}
                              </Badge>
                            </td>
                            <td className="max-w-md px-4 py-3">
                              <p className="whitespace-pre-wrap break-words">{b.original_body}</p>
                              {b.raw_body && b.raw_body !== b.original_body && (
                                <p className="mt-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                                  {t('admin.backupRawLabel')} : {b.raw_body}
                                </p>
                              )}
                              {b.attachment_url && (
                                <a
                                  href={b.attachment_url}
                                  download={`sauvegarde-${safeRef || b.mission_id}-${b.id}.${imageExtensionFromUrl(b.attachment_url)}`}
                                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#f94e06] underline"
                                >
                                  <Download className="h-3 w-3" />
                                  {t('extra.downloadPhoto')}
                                </a>
                              )}
                            </td>
                            <td className="px-4 py-3 text-neutral-500">
                              {formatShortDate(b.created_at)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </Card>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
