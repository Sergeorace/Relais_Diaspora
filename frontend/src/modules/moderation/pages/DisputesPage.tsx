import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  ClockAlert,
  Download,
  Lock,
  Pencil,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  ZoomIn,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { ConfirmDialog } from '../../../components/shared/ConfirmDialog';
import { MessageBackupModal } from '../../messaging';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { CardSkeleton } from '../../../components/ui/Skeleton';
import { compressAndStripExif } from '../../../lib/imageCompression';
import { formatCurrency, matchesSearch, searchKeywordsForStatus } from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import {
  useAddEvidenceMutation,
  useDeleteEvidenceMutation,
  useDisputes,
  useReplaceEvidenceMutation,
  useResolveDisputeMutation,
} from '../api/useModerationQueries';
import type { DisputeItem } from '../types';

type DisputeTab = 'all' | 'open' | 'resolved';

interface PendingDecision {
  dispute: DisputeItem;
  decision: 'release_to_intervenant' | 'refund_to_client';
  note: string;
}

interface PreviewTarget {
  reference: string;
  urls: string[];
  index: number;
}

function downloadEvidenceImage(url: string, reference: string, index: number) {
  const safeRef = reference.replace(/[^a-zA-Z0-9_-]/g, '');
  const extMatch = /^data:image\/(png|jpeg|jpg|webp)/i.exec(url);
  const ext = extMatch ? (extMatch[1].toLowerCase() === 'jpeg' ? 'jpg' : extMatch[1].toLowerCase()) : 'jpg';
  const link = document.createElement('a');
  link.href = url;
  link.download = `preuve-${safeRef || 'litige'}-${index + 1}.${ext}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function DisputesPage() {
  const { t } = useTranslation();
  const user = useAppStore((s) => s.currentUser);
  const currency = useAppStore((s) => s.currency);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const showToast = useAppStore((s) => s.showToast);

  const { data: disputes = [], isLoading, isError, refetch } = useDisputes();
  const addEvidence = useAddEvidenceMutation();
  const replaceEvidence = useReplaceEvidenceMutation();
  const deleteEvidence = useDeleteEvidenceMutation();
  const resolveMutation = useResolveDisputeMutation();

  const [activeTab, setActiveTab] = useState<DisputeTab>('all');
  const [decisionNoteByDispute, setDecisionNoteByDispute] = useState<Record<number, string>>({});
  const [decisionErrorByDispute, setDecisionErrorByDispute] = useState<Record<number, string | null>>(
    {}
  );
  const [evidenceNoteByDispute, setEvidenceNoteByDispute] = useState<Record<number, string>>({});
  const [pendingDecision, setPendingDecision] = useState<PendingDecision | null>(null);
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget | null>(null);
  const [backupMission, setBackupMission] = useState<{ id: number; reference: string } | null>(null);

  const searchFiltered = disputes.filter((d) =>
    matchesSearch(
      searchQuery,
      d.mission_reference,
      d.reason,
      d.status,
      searchKeywordsForStatus(d.status),
      ...d.timeline_notes
    )
  );
  const openCount = searchFiltered.filter((d) => d.status === 'open').length;
  const resolvedCount = searchFiltered.filter((d) => d.status === 'resolved').length;
  const filteredDisputes = searchFiltered.filter((d) =>
    activeTab === 'all' ? true : d.status === activeTab
  );

  const canDecide = user?.role === 'admin' || user?.role === 'responsable';

  const handleEvidenceFile = async (disputeId: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressAndStripExif(file);
      const note = (evidenceNoteByDispute[disputeId] ?? '').trim();
      await addEvidence.mutateAsync({
        disputeId,
        evidence_url: compressed.previewUrl,
        note: note || undefined,
      });
      setEvidenceNoteByDispute((prev) => ({ ...prev, [disputeId]: '' }));
      showToast(t('extra.disputeEvidenceLabel'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  const handleAddNoteOnly = async (disputeId: number) => {
    const note = (evidenceNoteByDispute[disputeId] ?? '').trim();
    if (!note) return;
    try {
      await addEvidence.mutateAsync({ disputeId, note });
      setEvidenceNoteByDispute((prev) => ({ ...prev, [disputeId]: '' }));
      showToast(t('admin.disputeNoteAdded'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  const handleReplaceEvidence = async (
    disputeId: number,
    index: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressAndStripExif(file);
      await replaceEvidence.mutateAsync({
        disputeId,
        index,
        evidence_url: compressed.previewUrl,
      });
      showToast(t('extra.photoUpdated'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  const handleDeleteEvidence = async (disputeId: number, index: number) => {
    try {
      await deleteEvidence.mutateAsync({ disputeId, index });
      showToast(t('extra.photoDeleted'), 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  const requestDecision = (
    dispute: DisputeItem,
    decision: 'release_to_intervenant' | 'refund_to_client'
  ) => {
    const note = (decisionNoteByDispute[dispute.id] ?? '').trim();
    if (note.length < 3) {
      setDecisionErrorByDispute((prev) => ({
        ...prev,
        [dispute.id]: t('extra.disputeDecisionNoteRequired'),
      }));
      return;
    }
    setDecisionErrorByDispute((prev) => ({ ...prev, [dispute.id]: null }));
    setPendingDecision({ dispute, decision, note });
  };

  const confirmDecision = async () => {
    if (!pendingDecision) return;
    try {
      await resolveMutation.mutateAsync({
        disputeId: pendingDecision.dispute.id,
        decision: pendingDecision.decision,
        decision_note: pendingDecision.note,
      });
      setDecisionNoteByDispute((prev) => ({ ...prev, [pendingDecision.dispute.id]: '' }));
      setPendingDecision(null);
      showToast(t('extra.disputeResolvedSuccess'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  const tabs: Array<{ key: DisputeTab; label: string; count: number }> = [
    { key: 'all', label: t('extra.disputeTabAll'), count: searchFiltered.length },
    { key: 'open', label: t('extra.disputeTabOpen'), count: openCount },
    { key: 'resolved', label: t('extra.disputeTabResolved'), count: resolvedCount },
  ];

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold">{t('admin.disputesTitle')}</h1>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label={t('admin.disputesTitle')}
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

            <Link to="/moderation">
              <Button size="sm" variant="outline">
                <ShieldAlert className="h-4 w-4" />
                {t('nav.alerts')}
              </Button>
            </Link>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3" aria-label={t('admin.loadingDisputes')}>
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : isError ? (
          <Card className="flex flex-wrap items-center justify-between gap-3 border-red-200 dark:border-red-900/50">
            <p className="text-sm font-medium text-red-700 dark:text-red-300">
              {t('admin.loadDisputesError')}
            </p>
            <Button size="sm" variant="outline" onClick={() => void refetch()}>
              {t('common.retry')}
            </Button>
          </Card>
        ) : filteredDisputes.length === 0 ? (
          <Card className="text-center text-sm text-neutral-600 dark:text-neutral-300">
            {t('common.noResults')}
          </Card>
        ) : (
          filteredDisputes.map((d) => (
            <Card key={d.id} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="dark">{d.mission_reference}</Badge>
                  <Badge tone={d.status === 'open' ? 'danger' : 'success'}>
                    {d.status === 'open' ? t('extra.disputeTabOpen') : t('extra.disputeTabResolved')}
                  </Badge>
                  {d.decision && (
                    <Badge tone={d.decision === 'release_to_intervenant' ? 'success' : 'warning'}>
                      {d.decision === 'release_to_intervenant'
                        ? t('admin.releaseToProvider')
                        : t('admin.refundClient')}
                    </Badge>
                  )}
                  {d.over_72h && d.status === 'open' && (
                    <Badge tone="warning">
                      <ClockAlert className="h-3 w-3" />
                      &gt; {d.timeout_hours ?? 72}h
                    </Badge>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`/missions/${d.mission_id}`}>
                    <Button size="sm" variant="outline">
                      {t('offers.seeMission')}
                    </Button>
                  </Link>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setBackupMission({ id: d.mission_id, reference: d.mission_reference })
                    }
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-[#f94e06]" />
                    {t('extra.messageBackupBtn')}
                  </Button>
                  <span className="text-lg font-extrabold text-[#f94e06]">
                    {formatCurrency(d.amount_xof, currency)}
                  </span>
                </div>
              </div>

              <p className="text-sm font-medium">{d.reason}</p>

              <ul className="space-y-1 rounded-xl bg-black/5 p-3 text-xs dark:bg-white/5">
                {d.timeline_notes.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>

              {d.evidence_urls.length > 0 && (
                <div className="flex flex-wrap gap-3">
                  {d.evidence_urls.map((url, idx) => (
                    <div key={idx} className="flex flex-col items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewTarget({
                            reference: d.mission_reference,
                            urls: d.evidence_urls,
                            index: idx,
                          })
                        }
                        title={t('extra.zoomPhoto')}
                        aria-label={`${t('extra.zoomPhoto')} ${idx + 1}`}
                        className="group relative cursor-pointer overflow-hidden rounded-xl border border-black/15 dark:border-white/15"
                      >
                        <img
                          src={url}
                          alt={`${d.mission_reference}-${idx}`}
                          className="h-20 w-20 object-cover transition group-hover:scale-105"
                        />
                        <span className="absolute right-1 bottom-1 rounded-md bg-black/65 p-1 text-white opacity-0 transition group-hover:opacity-100">
                          <ZoomIn className="h-3 w-3" />
                        </span>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          title={t('extra.downloadPhoto')}
                          aria-label={`${t('extra.downloadPhoto')} ${idx + 1}`}
                          onClick={() => downloadEvidenceImage(url, d.mission_reference, idx)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-black/15 bg-white px-2 py-0.5 text-[11px] font-semibold hover:border-[#f94e06] dark:border-white/15 dark:bg-[#151e18]"
                        >
                          <Download className="h-3 w-3 text-[#f94e06]" />
                          <span>{t('extra.downloadPhoto')}</span>
                        </button>

                        {d.status === 'open' && (
                          <>
                            <label
                              title={t('extra.replacePhoto')}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-black/15 bg-white px-2 py-0.5 text-[11px] font-semibold hover:border-[#f94e06] dark:border-white/15 dark:bg-[#151e18]"
                            >
                              <Pencil className="h-3 w-3 text-[#f94e06]" />
                              <span>{t('extra.replacePhoto')}</span>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                className="sr-only"
                                onChange={(e) => void handleReplaceEvidence(d.id, idx, e)}
                              />
                            </label>
                            <button
                              type="button"
                              title={t('extra.deletePhoto')}
                              aria-label={`${t('extra.deletePhoto')} ${idx + 1}`}
                              disabled={deleteEvidence.isPending || replaceEvidence.isPending}
                              onClick={() => void handleDeleteEvidence(d.id, idx)}
                              className="inline-flex cursor-pointer items-center rounded-lg border border-red-300 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-800 dark:bg-[#151e18] dark:text-red-300 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-3 border-t border-black/10 pt-3 dark:border-white/10">
                {d.status === 'resolved' && (
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                    <Lock className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                    <span>{t('extra.disputeAuditLocked')}</span>
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    value={evidenceNoteByDispute[d.id] ?? ''}
                    onChange={(e) =>
                      setEvidenceNoteByDispute((prev) => ({ ...prev, [d.id]: e.target.value }))
                    }
                    placeholder={
                      d.status === 'resolved'
                        ? t('extra.disputeArchiveNotePlaceholder')
                        : t('extra.disputeReasonLabel')
                    }
                    className="max-w-xs"
                  />
                  {(evidenceNoteByDispute[d.id] ?? '').trim().length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      loading={addEvidence.isPending}
                      onClick={() => void handleAddNoteOnly(d.id)}
                    >
                      {t('admin.addDisputeNoteBtn')}
                    </Button>
                  )}
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-black/20 px-3 py-2 text-xs font-semibold hover:border-[#f94e06] dark:border-white/20">
                    <Camera className="h-4 w-4 text-[#f94e06]" />
                    <span>
                      {d.status === 'resolved'
                        ? t('extra.disputeArchiveLabel')
                        : t('extra.disputeEvidenceLabel')}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => void handleEvidenceFile(d.id, e)}
                    />
                  </label>
                </div>

                {d.status === 'open' && canDecide && (
                  <div className="space-y-3 rounded-xl border border-[#f94e06]/30 bg-[#f94e06]/5 p-3">
                    <Input
                      label={t('admin.decisionNote')}
                      value={decisionNoteByDispute[d.id] ?? ''}
                      onChange={(e) => {
                        setDecisionNoteByDispute((prev) => ({ ...prev, [d.id]: e.target.value }));
                        if (decisionErrorByDispute[d.id]) {
                          setDecisionErrorByDispute((prev) => ({ ...prev, [d.id]: null }));
                        }
                      }}
                      error={decisionErrorByDispute[d.id] ?? undefined}
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        loading={resolveMutation.isPending}
                        onClick={() => requestDecision(d, 'release_to_intervenant')}
                      >
                        {t('admin.releaseToProvider')}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={resolveMutation.isPending}
                        onClick={() => requestDecision(d, 'refund_to_client')}
                      >
                        {t('admin.refundClient')}
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {d.decision_note && (
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  {d.decision_note}
                </p>
              )}
            </Card>
          ))
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDecision)}
        title={t('extra.disputeConfirmTitle')}
        description={
          pendingDecision
            ? pendingDecision.decision === 'release_to_intervenant'
              ? t('extra.disputeConfirmRelease', {
                  amount: formatCurrency(pendingDecision.dispute.amount_xof, currency),
                  ref: pendingDecision.dispute.mission_reference,
                })
              : t('extra.disputeConfirmRefund', {
                  amount: formatCurrency(pendingDecision.dispute.amount_xof, currency),
                  ref: pendingDecision.dispute.mission_reference,
                })
            : ''
        }
        confirmLabel={
          pendingDecision?.decision === 'release_to_intervenant'
            ? t('admin.releaseToProvider')
            : t('admin.refundClient')
        }
        danger={pendingDecision?.decision === 'refund_to_client'}
        loading={resolveMutation.isPending}
        onCancel={() => {
          if (!resolveMutation.isPending) setPendingDecision(null);
        }}
        onConfirm={() => void confirmDecision()}
      />

      <Modal
        open={Boolean(previewTarget)}
        onClose={() => setPreviewTarget(null)}
        title={
          previewTarget
            ? t('extra.disputeEvidencePreviewTitle', { ref: previewTarget.reference })
            : ''
        }
      >
        {previewTarget && (
          <div className="space-y-4">
            <div className="flex items-center justify-center rounded-xl bg-black/5 p-2 dark:bg-white/5">
              <img
                src={previewTarget.urls[previewTarget.index]}
                alt={`${previewTarget.reference}-${previewTarget.index}`}
                className="max-h-[60vh] w-auto rounded-lg object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {previewTarget.urls.length > 1 && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setPreviewTarget((prev) =>
                          prev
                            ? {
                                ...prev,
                                index: (prev.index - 1 + prev.urls.length) % prev.urls.length,
                              }
                            : null
                        )
                      }
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="text-xs font-semibold">
                      {previewTarget.index + 1} / {previewTarget.urls.length}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setPreviewTarget((prev) =>
                          prev ? { ...prev, index: (prev.index + 1) % prev.urls.length } : null
                        )
                      }
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </>
                )}
              </div>

              <Button
                size="sm"
                onClick={() =>
                  downloadEvidenceImage(
                    previewTarget.urls[previewTarget.index],
                    previewTarget.reference,
                    previewTarget.index
                  )
                }
              >
                <Download className="h-4 w-4" />
                {t('extra.downloadPhoto')}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <MessageBackupModal
        open={Boolean(backupMission)}
        onClose={() => setBackupMission(null)}
        missionId={backupMission?.id}
        missionReference={backupMission?.reference ?? ''}
      />
    </AppShell>
  );
}
