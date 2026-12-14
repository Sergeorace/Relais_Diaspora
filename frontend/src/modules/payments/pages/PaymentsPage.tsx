import React, { useState } from 'react';
import { Camera, Download, ShieldAlert, CheckCircle2, Smartphone, CreditCard, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { CardSkeleton } from '../../../components/ui/Skeleton';
import { StatusTimeline } from '../../../components/shared/StatusTimeline';
import { compressAndStripExif } from '../../../lib/imageCompression';
import {
  formatCurrency,
  formatShortDate,
  matchesSearch,
  searchKeywordsForMethod,
  searchKeywordsForStatus,
} from '../../../lib/format';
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

const PAYMENT_STATE_LABEL_KEY: Record<PaymentItem['state'], string> = {
  initiated: 'extra.payInitiated',
  awaiting_funds: 'extra.payAwaitingFunds',
  escrowed: 'extra.payEscrowed',
  payout_sent: 'extra.payPayoutSent',
  awaiting_confirmation: 'extra.payAwaitingConfirm',
  closed: 'extra.payClosed',
  disputed: 'extra.payDisputed',
  refunded: 'extra.payRefunded',
};

export function PaymentsPage() {
  const { t } = useTranslation();
  const user = useAppStore((s) => s.currentUser);
  const currency = useAppStore((s) => s.currency);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const showToast = useAppStore((s) => s.showToast);

  const { data: payments = [], isLoading, isError, refetch } = usePayments();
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
      searchKeywordsForStatus(p.state),
      p.method,
      searchKeywordsForMethod(p.method),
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
  const [otpErrors, setOtpErrors] = useState<Record<number, string | null>>({});
  const [pendingPaymentId, setPendingPaymentId] = useState<number | null>(null);
  const [disputeTarget, setDisputeTarget] = useState<PaymentItem | null>(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeEvidenceUrls, setDisputeEvidenceUrls] = useState<string[]>([]);

  const escrowSteps = [
    { key: 'initiated', label: t('extra.payInitiated') },
    { key: 'awaiting_funds', label: t('extra.payAwaitingFunds') },
    { key: 'escrowed', label: t('extra.payEscrowed') },
    { key: 'payout_sent', label: t('extra.payPayoutSent') },
    { key: 'awaiting_confirmation', label: t('extra.payAwaitingConfirm') },
    { key: 'closed', label: t('extra.payClosed') },
  ];

  const isProvider = user?.role === 'intervenant';

  const handleDisputePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    try {
      const compressed = await Promise.all(files.map((file) => compressAndStripExif(file)));
      setDisputeEvidenceUrls((prev) => [...prev, ...compressed.map((c) => c.previewUrl)]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  const handleErrorToast = (err: unknown) => {
    showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
  };

  const handleInitiatePayment = async (paymentId: number, method: 'mobile_money' | 'card') => {
    setPendingPaymentId(paymentId);
    try {
      await initiateMutation.mutateAsync({ paymentId, method });
      showToast(t('payments.escrowSuccess'), 'success');
    } catch (err) {
      handleErrorToast(err);
    } finally {
      setPendingPaymentId(null);
    }
  };

  const handleConfirmRelease = async (payment: PaymentItem) => {
    const otp = (otpByPayment[payment.id] ?? '').trim();
    if (!/^\d{4,12}$/.test(otp)) {
      const msg = t('payments.otpRequired');
      setOtpErrors((prev) => ({ ...prev, [payment.id]: msg }));
      showToast(msg, 'error');
      return;
    }

    setPendingPaymentId(payment.id);
    setOtpErrors((prev) => ({ ...prev, [payment.id]: null }));
    try {
      const updated = await releaseMutation.mutateAsync({ paymentId: payment.id, otp });
      setOtpByPayment((prev) => ({ ...prev, [payment.id]: '' }));
      showToast(
        updated.state === 'closed' ? t('payments.closedSuccess') : t('payments.payoutSentSuccess'),
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('common.retry');
      setOtpErrors((prev) => ({ ...prev, [payment.id]: msg }));
      showToast(msg, 'error');
    } finally {
      setPendingPaymentId(null);
    }
  };

  const handleConfirmReceipt = async (paymentId: number) => {
    setPendingPaymentId(paymentId);
    try {
      await receiptMutation.mutateAsync(paymentId);
      showToast(t('payments.receiptConfirmedSuccess'), 'success');
    } catch (err) {
      handleErrorToast(err);
    } finally {
      setPendingPaymentId(null);
    }
  };

  const handleOpenDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeTarget) return;
    if (disputeReason.trim().length < 5) {
      showToast(t('extra.disputeReasonMinRequired'), 'error');
      return;
    }
    try {
      await openDispute.mutateAsync({
        payment_id: disputeTarget.id,
        mission_id: disputeTarget.mission_id,
        reason: disputeReason,
        evidence_urls: disputeEvidenceUrls.length > 0 ? disputeEvidenceUrls : undefined,
      });
      setDisputeTarget(null);
      setDisputeReason('');
      setDisputeEvidenceUrls([]);
      showToast(t('payments.reportDispute'), 'warning');
    } catch (err) {
      handleErrorToast(err);
    }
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
          {isLoading ? (
            <div className="space-y-4">
              <CardSkeleton />
              <CardSkeleton />
            </div>
          ) : isError ? (
            <Card className="flex flex-wrap items-center justify-between gap-3 border-red-200 dark:border-red-900/50">
              <p className="text-sm font-medium text-red-700 dark:text-red-300">
                {t('common.noResults')}
              </p>
              <Button size="sm" variant="outline" onClick={() => void refetch()}>
                {t('common.retry')}
              </Button>
            </Card>
          ) : filteredPayments.length === 0 ? (
            <Card className="text-center text-sm text-neutral-600 dark:text-neutral-300">
              {t('common.noResults')}
            </Card>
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
                        {t(PAYMENT_STATE_LABEL_KEY[p.state])}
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
                      loading={initiateMutation.isPending && pendingPaymentId === p.id}
                      onClick={() => void handleInitiatePayment(p.id, 'mobile_money')}
                    >
                      <Smartphone className="h-4 w-4" />
                      {t('extra.paymentMobileMoney')}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={initiateMutation.isPending && pendingPaymentId === p.id}
                      onClick={() => void handleInitiatePayment(p.id, 'card')}
                    >
                      <CreditCard className="h-4 w-4" />
                      {t('extra.paymentCard')}
                    </Button>
                  </div>
                )}

                {!isProvider &&
                  (p.state === 'escrowed' ||
                    p.state === 'payout_sent' ||
                    p.state === 'awaiting_confirmation') && (
                    <div className="space-y-3 border-t border-black/10 pt-3 dark:border-white/10">
                      <p
                        className={`rounded-xl px-3 py-2 text-xs font-medium ${
                          p.state === 'payout_sent' || p.state === 'awaiting_confirmation'
                            ? 'bg-amber-500/10 text-amber-900 dark:bg-amber-400/10 dark:text-amber-200'
                            : 'bg-neutral-100 text-neutral-700 dark:bg-white/5 dark:text-neutral-300'
                        }`}
                      >
                        {p.state === 'payout_sent' || p.state === 'awaiting_confirmation'
                          ? t('payments.payoutSentHint', {
                              name: p.intervenant_pseudonym ?? '—',
                            })
                          : t('payments.escrowedHint')}
                      </p>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleConfirmRelease(p);
                        }}
                        className="flex flex-wrap items-end gap-2"
                      >
                        <div className="min-w-48 flex-1">
                          <Input
                            label={t('payments.otpLabel')}
                            placeholder="123456"
                            inputMode="numeric"
                            value={otpByPayment[p.id] ?? ''}
                            error={otpErrors[p.id] ?? undefined}
                            onChange={(e) => {
                              const val = e.target.value;
                              setOtpByPayment((prev) => ({ ...prev, [p.id]: val }));
                              if (otpErrors[p.id]) {
                                setOtpErrors((prev) => ({ ...prev, [p.id]: null }));
                              }
                            }}
                          />
                        </div>
                        <Button
                          type="submit"
                          size="sm"
                          loading={releaseMutation.isPending && pendingPaymentId === p.id}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {p.state === 'payout_sent' || p.state === 'awaiting_confirmation'
                            ? t('payments.validateClose')
                            : t('payments.validateRelease')}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          onClick={() => setDisputeTarget(p)}
                        >
                          <ShieldAlert className="h-4 w-4" />
                          {t('payments.reportDispute')}
                        </Button>
                      </form>
                    </div>
                  )}

                {/* Intervenant actions */}
                {isProvider && p.state === 'escrowed' && (
                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-black/10 pt-3 dark:border-white/10">
                    <Button size="sm" variant="danger" onClick={() => setDisputeTarget(p)}>
                      <ShieldAlert className="h-4 w-4" />
                      {t('payments.reportDispute')}
                    </Button>
                  </div>
                )}

                {isProvider &&
                  (p.state === 'payout_sent' || p.state === 'awaiting_confirmation') && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#cce5cf]/50 p-3 dark:bg-white/5">
                      <span className="text-xs font-bold">
                        {t('payments.payoutToConfirm', { ref: p.mission_reference })}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          loading={receiptMutation.isPending && pendingPaymentId === p.id}
                          onClick={() => void handleConfirmReceipt(p.id)}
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
        onClose={() => {
          if (openDispute.isPending) return;
          setDisputeTarget(null);
          setDisputeReason('');
          setDisputeEvidenceUrls([]);
        }}
        title={t('extra.openDisputeTitle')}
      >
        <form onSubmit={handleOpenDispute} className="space-y-4">
          <Input
            label={t('extra.disputeReasonLabel')}
            value={disputeReason}
            onChange={(e) => setDisputeReason(e.target.value)}
            minLength={5}
            required
          />

          <div className="space-y-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-black/20 px-3 py-2 text-xs font-semibold hover:border-[#f94e06] dark:border-white/20">
              <Camera className="h-4 w-4 text-[#f94e06]" />
              <span>{t('extra.disputeEvidenceLabel')}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="sr-only"
                onChange={(e) => void handleDisputePhoto(e)}
              />
            </label>

            {disputeEvidenceUrls.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                  {t('extra.disputeAttachedCount', { count: disputeEvidenceUrls.length })}
                </p>
                <div className="flex flex-wrap gap-2">
                  {disputeEvidenceUrls.map((url, idx) => (
                    <div key={idx} className="relative">
                      <img
                        src={url}
                        alt={`dispute-evidence-${idx}`}
                        className="h-16 w-16 rounded-lg border border-black/15 object-cover dark:border-white/15"
                      />
                      <button
                        type="button"
                        aria-label={`${t('extra.deletePhoto')} ${idx + 1}`}
                        onClick={() =>
                          setDisputeEvidenceUrls((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="absolute -top-1.5 -right-1.5 cursor-pointer rounded-full bg-red-600 p-0.5 text-white shadow"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <Button type="submit" variant="danger" className="w-full" loading={openDispute.isPending}>
            {t('extra.submitDispute')}
          </Button>
        </form>
      </Modal>
    </AppShell>
  );
}
