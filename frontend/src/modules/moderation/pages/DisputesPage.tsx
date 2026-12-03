import React, { useState } from 'react';
import { Camera, ClockAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { compressAndStripExif } from '../../../lib/imageCompression';
import { formatCurrency } from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import {
  useAddEvidenceMutation,
  useDisputes,
  useResolveDisputeMutation,
} from '../api/useModerationQueries';

export function DisputesPage() {
  const { t } = useTranslation();
  const user = useAppStore((s) => s.currentUser);
  const currency = useAppStore((s) => s.currency);
  const showToast = useAppStore((s) => s.showToast);

  const { data: disputes = [] } = useDisputes();
  const addEvidence = useAddEvidenceMutation();
  const resolveMutation = useResolveDisputeMutation();

  const [decisionNote, setDecisionNote] = useState('');
  const [evidenceNote, setEvidenceNote] = useState('');

  const canDecide = user?.role === 'admin' || user?.role === 'responsable';

  const handleEvidenceFile = async (disputeId: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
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

  return (
    <AppShell>
      <div className="space-y-5">
        <h1 className="text-2xl font-extrabold">{t('admin.disputesTitle')}</h1>

        {disputes.map((d) => (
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
              <div className="flex flex-wrap gap-2">
                {d.evidence_urls.map((url, idx) => (
                  <img
                    key={idx}
                    src={url}
                    alt={`${d.mission_reference}-${idx}`}
                    className="h-16 w-16 rounded-lg border border-black/10 object-cover"
                  />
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
        ))}
      </div>
    </AppShell>
  );
}
