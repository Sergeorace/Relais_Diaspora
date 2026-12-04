import React, { useState } from 'react';
import { Download, ShieldAlert, CheckCircle2, Smartphone, CreditCard } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { StatusTimeline } from '../../../components/shared/StatusTimeline';
import { formatCurrency, formatShortDate, matchesSearch } from '../../../lib/format';
import { downloadReceiptExcel, downloadReceiptPdf } from '../../../lib/receiptExport';
import { useAppStore } from '../../../lib/store';
import { useReceiptBranding } from '../../../hooks/useReceiptBranding';
import { useMissions } from '../../missions';
import { useOpenDisputeMutation } from '../../moderation';
import {
  useConfirmReceiptMutation,
  useConfirmReleaseMutation,
  useInitiatePaymentMutation,
  usePayments,
} from '../api/usePaymentsQueries';
import type { PaymentItem } from '../types';

export function PaymentsPage() {
  const { t } = useTranslation();
  const user = useAppStore((s) => s.currentUser);
  const currency = useAppStore((s) => s.currency);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const showToast = useAppStore((s) => s.showToast);

  const { data: payments = [] } = usePayments();
  const { data: missions = [] } = useMissions();
  const enrichedPayments = payments.map((p) => {
    const mission = missions.find((m) => m.id === p.mission_id);
    return {
      ...p,
      client_pseudonym: p.client_pseudonym ?? mission?.client.pseudonym,
      intervenant_pseudonym: p.intervenant_pseudonym ?? mission?.intervenant.pseudonym,
    };
  });
  const filteredPayments = enrichedPayments.filter((p) =>
    matchesSearch(
      searchQuery,
      p.mission_reference,
      p.mission_title,
      p.client_pseudonym,
      p.intervenant_pseudonym,
      p.state,
      p.method,
      p.payout_reference,
      p.amount_xof
    )
  );
  const { data: branding } = useReceiptBranding();
  const initiateMutation = useInitiatePaymentMutation();
  const releaseMutation = useConfirmReleaseMutation();
  const receiptMutation = useConfirmReceiptMutation();
  const openDispute = useOpenDisputeMutation();

  const [otpByPayment, setOtpByPayment] = useState<Record<number, string>>({});
  const [disputeTarget, setDisputeTarget] = useState<PaymentItem | null>(null);
  const [disputeReason, setDisputeReason] = useState('');

  const escrowSteps = [
    { key: 'initiated', label: t('extra.payInitiated') },
    { key: 'awaiting_funds', label: t('extra.payAwaitingFunds') },
    { key: 'escrowed', label: t('extra.payEscrowed') },
    { key: 'payout_sent', label: t('extra.payPayoutSent') },
    { key: 'awaiting_confirmation', label: t('extra.payAwaitingConfirm') },
    { key: 'closed', label: t('extra.payClosed') },
  ];

  const isProvider = user?.role === 'intervenant';

  const handleOpenDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeTarget || disputeReason.trim().length < 5) return;
    await openDispute.mutateAsync({
      payment_id: disputeTarget.id,
      mission_id: disputeTarget.mission_id,
      reason: disputeReason,
    });
    setDisputeTarget(null);
    setDisputeReason('');
    showToast(t('payments.reportDispute'), 'warning');
  };

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-extrabold">
            {isProvider ? t('payments.myEarnings') : t('payments.title')}
          </h1>
          <Badge tone="neutral">{t('payments.simulatedNote')}</Badge>
        </div>

        <div className="space-y-4">
          {filteredPayments.length === 0 ? (
            <Card className="text-center text-sm text-neutral-600">{t('common.noResults')}</Card>
          ) : (
            filteredPayments.map((p) => (
              <Card key={p.id} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge tone="dark">{p.mission_reference}</Badge>
                      <Badge
                        tone={
                          p.state === 'closed'
                            ? 'success'
                            : p.state === 'disputed' || p.state === 'refunded'
                              ? 'danger'
                              : 'accent'
                        }
                      >
                        {p.state}
                      </Badge>
                    </div>
                    <h2 className="mt-1 font-bold">{p.mission_title}</h2>
                    <p className="text-xs text-neutral-600 dark:text-neutral-300">
                      {t('payments.feesBreakdown', {
                        fee: formatCurrency(p.fee_xof, currency),
                        rate: p.exchange_rate_note,
                      })}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-xs text-neutral-500">{t('payments.blockedAmount')}</p>
                    <p className="text-xl font-extrabold text-[#f94e06]">
                      {formatCurrency(p.amount_xof, currency)}
                    </p>
                  </div>
                </div>

                {p.state !== 'disputed' && p.state !== 'refunded' && (
                  <StatusTimeline steps={escrowSteps} activeKey={p.state} />
                )}

                {/* Client actions */}
                {!isProvider && (p.state === 'initiated' || p.state === 'awaiting_funds') && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      loading={initiateMutation.isPending}
                      onClick={() =>
                        void initiateMutation.mutateAsync({
                          paymentId: p.id,
                          method: 'mobile_money',
                        })
                      }
                    >
                      <Smartphone className="h-4 w-4" />
                      {t('extra.paymentMobileMoney')}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={initiateMutation.isPending}
                      onClick={() =>
                        void initiateMutation.mutateAsync({ paymentId: p.id, method: 'card' })
                      }
                    >
                      <CreditCard className="h-4 w-4" />
                      {t('extra.paymentCard')}
                    </Button>
                  </div>
                )}

                {!isProvider && (p.state === 'escrowed' || p.state === 'payout_sent') && (
                  <div className="flex flex-wrap items-end gap-2 border-t border-black/10 pt-3 dark:border-white/10">
                    <div className="min-w-48 flex-1">
                      <Input
                        label={t('payments.otpLabel')}
                        placeholder="123456"
                        value={otpByPayment[p.id] ?? ''}
                        onChange={(e) =>
                          setOtpByPayment((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                      />
                    </div>
                    <Button
                      size="sm"
                      loading={releaseMutation.isPending}
                      onClick={() =>
                        void releaseMutation.mutateAsync({
                          paymentId: p.id,
                          otp: otpByPayment[p.id] ?? '',
                        })
                      }
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {t('payments.validateRelease')}
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => setDisputeTarget(p)}>
                      <ShieldAlert className="h-4 w-4" />
                      {t('payments.reportDispute')}
                    </Button>
                  </div>
                )}

                {/* Intervenant actions */}
                {isProvider && p.state === 'payout_sent' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#cce5cf]/50 p-3 dark:bg-white/5">
                    <span className="text-xs font-bold">
                      {t('payments.payoutToConfirm', { ref: p.mission_reference })}
                    </span>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        loading={receiptMutation.isPending}
                        onClick={() => void receiptMutation.mutateAsync(p.id)}
                      >
                        {t('payments.confirmReceipt')}
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => setDisputeTarget(p)}>
                        {t('payments.reportNotReceived')}
                      </Button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
                  <span>{formatShortDate(p.created_at)}</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-neutral-600 dark:text-neutral-300">
                      {t('extra.receiptLabel', { ref: p.mission_reference })} :
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void downloadReceiptPdf(p, branding)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      {t('extra.receiptPdf')}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => downloadReceiptExcel(p, branding)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      {t('extra.receiptExcel')}
                    </Button>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      </div>

      <Modal
        open={Boolean(disputeTarget)}
        onClose={() => setDisputeTarget(null)}
        title={t('extra.openDisputeTitle')}
      >
        <form onSubmit={handleOpenDispute} className="space-y-4">
          <Input
            label={t('extra.disputeReasonLabel')}
            value={disputeReason}
            onChange={(e) => setDisputeReason(e.target.value)}
            required
          />
          <Button type="submit" variant="danger" className="w-full" loading={openDispute.isPending}>
            {t('extra.submitDispute')}
          </Button>
        </form>
      </Modal>
    </AppShell>
  );
}
