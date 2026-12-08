import React, { useState } from 'react';
import { Camera, ClockAlert, Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { compressAndStripExif } from '../../../lib/imageCompression';
import { formatCurrency, matchesSearch } from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import {
  useAddEvidenceMutation,
  useDeleteEvidenceMutation,
  useDisputes,
  useReplaceEvidenceMutation,
  useResolveDisputeMutation,
} from '../api/useModerationQueries';

export function DisputesPage() {
  const { t } = useTranslation();
  const user = useAppStore((s) => s.currentUser);
  const currency = useAppStore((s) => s.currency);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const showToast = useAppStore((s) => s.showToast);

  const { data: disputes = [] } = useDisputes();
  const filteredDisputes = disputes.filter((d) =>
    matchesSearch(searchQuery, d.mission_reference, d.reason, d.status, ...d.timeline_notes)
  );
  const addEvidence = useAddEvidenceMutation();
  const replaceEvidence = useReplaceEvidenceMutation();
  const deleteEvidence = useDeleteEvidenceMutation();
  const resolveMutation = useResolveDisputeMutation();

  const [decisionNote, setDecisionNote] = useState('');
  const [evidenceNote, setEvidenceNote] = useState('');

  const canDecide = user?.role === 'admin' || user?.role === 'responsable';

  const handleEvidenceFile = async (disputeId: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const compressed = await compressAndStripExif(file);
    await addEvidence.mutateAsync({
      disputeId,
      evidence_url: compressed.previewUrl,
      note: evidenceNote.trim() || undefined,
    });
    setEvidenceNote('');
    showToast(t('extra.disputeEvidenceLabel'), 'success');
  };

  const handleReplaceEvidence = async (
    disputeId: number,
    index: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const compressed = await compressAndStripExif(file);
    await replaceEvidence.mutateAsync({
      disputeId,
      index,
      evidence_url: compressed.previewUrl,
    });
    showToast(t('extra.photoUpdated'), 'success');
  };

  const handleDeleteEvidence = async (disputeId: number, index: number) => {
    await deleteEvidence.mutateAsync({ disputeId, index });
    showToast(t('extra.photoDeleted'), 'info');
  };

  return (
    <AppShell>
      <div className="space-y-5">
        <h1 className="text-2xl font-extrabold">{t('admin.disputesTitle')}</h1>

        {filteredDisputes.length === 0 ? (
          <Card className="text-center text-sm text-neutral-600">{t('common.noResults')}</Card>
        ) : (
          filteredDisputes.map((d) => (
            <Card key={d.id} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="dark">{d.mission_reference}</Badge>
                  <Badge tone={d.status === 'open' ? 'danger' : 'success'}>{d.status}</Badge>
                  {d.over_72h && d.status === 'open' && (
                    <Badge tone="warning">
                      <ClockAlert className="h-3 w-3" />
                      &gt; 72h
                    </Badge>
                  )}
                </div>
                <span className="text-lg font-extrabold text-[#f94e06]">
                  {formatCurrency(d.amount_xof, currency)}
                </span>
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
                      <img
                        src={url}
                        alt={`${d.mission_reference}-${idx}`}
                        className="h-20 w-20 rounded-xl border border-black/15 object-cover dark:border-white/15"
                      />
                      {d.status === 'open' && (
                        <div className="flex items-center gap-1">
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
                            onClick={() => void handleDeleteEvidence(d.id, idx)}
                            className="inline-flex cursor-pointer items-center rounded-lg border border-red-300 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-[#151e18] dark:text-red-300 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {d.status === 'open' && (
                <div className="space-y-3 border-t border-black/10 pt-3 dark:border-white/10">
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      value={evidenceNote}
                      onChange={(e) => setEvidenceNote(e.target.value)}
                      placeholder={t('extra.disputeReasonLabel')}
                      className="max-w-xs"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-black/20 px-3 py-2 text-xs font-semibold hover:border-[#f94e06]">
                      <Camera className="h-4 w-4 text-[#f94e06]" />
                      <span>{t('extra.disputeEvidenceLabel')}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={(e) => void handleEvidenceFile(d.id, e)}
                      />
                    </label>
                  </div>

                  {canDecide && (
                    <div className="space-y-3 rounded-xl border border-[#f94e06]/30 bg-[#f94e06]/5 p-3">
                      <Input
                        label={t('admin.decisionNote')}
                        value={decisionNote}
                        onChange={(e) => setDecisionNote(e.target.value)}
                      />
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          loading={resolveMutation.isPending}
                          onClick={() =>
                            void resolveMutation.mutateAsync({
                              disputeId: d.id,
                              decision: 'release_to_intervenant',
                              decision_note: decisionNote || t('admin.releaseToProvider'),
                            })
                          }
                        >
                          {t('admin.releaseToProvider')}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={resolveMutation.isPending}
                          onClick={() =>
                            void resolveMutation.mutateAsync({
                              disputeId: d.id,
                              decision: 'refund_to_client',
                              decision_note: decisionNote || t('admin.refundClient'),
                            })
                          }
                        >
                          {t('admin.refundClient')}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {d.decision_note && (
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  {d.decision_note}
                </p>
              )}
            </Card>
          ))
        )}
      </div>
    </AppShell>
  );
}
