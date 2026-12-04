import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Camera, MessageSquare, Phone, Video, CheckCircle2, Star, KeyRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { CardSkeleton } from '../../../components/ui/Skeleton';
import { StatusTimeline } from '../../../components/shared/StatusTimeline';
import { ZoneMap } from '../../../components/shared/ZoneMap';
import { compressAndStripExif } from '../../../lib/imageCompression';
import { formatCurrency, formatShortDate } from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import {
  useAdvanceStepMutation,
  useConfirmDeliveryMutation,
  useMissionDetail,
  useSubmitReviewMutation,
  useValidateMilestoneMutation,
} from '../api/useMissionsQueries';

export function MissionDetailPage() {
  const { id } = useParams();
  const missionId = Number(id);
  const { t } = useTranslation();
  const user = useAppStore((s) => s.currentUser);
  const currency = useAppStore((s) => s.currency);
  const showToast = useAppStore((s) => s.showToast);

  const { data: mission, isLoading } = useMissionDetail(missionId);
  const stepMutation = useAdvanceStepMutation(missionId);
  const confirmMutation = useConfirmDeliveryMutation(missionId);
  const milestoneMutation = useValidateMilestoneMutation(missionId);
  const reviewMutation = useSubmitReviewMutation(missionId);

  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  const timelineSteps = [
    { key: 'published', label: t('extra.statusPublished') },
    { key: 'assigned', label: t('extra.statusAssigned') },
    { key: 'in_progress', label: t('extra.statusInProgress') },
    { key: 'proof_submitted', label: t('extra.statusProofSubmitted') },
    { key: 'en_route', label: t('extra.statusEnRoute') },
    { key: 'delivered', label: t('extra.statusDelivered') },
    { key: 'confirmed', label: t('extra.statusConfirmed') },
  ];

  const handleUploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressAndStripExif(file);
    await stepMutation.mutateAsync({
      step_status: 'proof_submitted',
      comment: t('missions.exifNotice'),
      proof_url: compressed.previewUrl,
    });
    showToast(t('extra.statusProofSubmitted'), 'success');
  };

  const handleConfirmCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError(null);
    try {
      await confirmMutation.mutateAsync(codeInput);
      showToast(t('extra.statusConfirmed'), 'success');
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : t('common.retry'));
    }
  };

  const handleReview = async (e: React.FormEvent) => {
    e.preventDefault();
    await reviewMutation.mutateAsync({ rating, comment: reviewComment });
    showToast(t('missions.submitReview'), 'success');
  };

  return (
    <AppShell>
      {isLoading || !mission ? (
        <CardSkeleton />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Badge tone="dark">{mission.reference}</Badge>
                <Badge tone="accent">{mission.request.type}</Badge>
              </div>
              <h1 className="mt-1 text-2xl font-extrabold">
                {mission.request.type === 'construction'
                  ? t('missions.constructionTitle')
                  : t('missions.trackingTitle')}{' '}
                · {mission.request.title}
              </h1>
            </div>
            <span className="text-xl font-extrabold text-[#f94e06]">
              {formatCurrency(mission.amount_xof, currency)}
            </span>
          </div>

          <Card className="space-y-4">
            <StatusTimeline steps={timelineSteps} activeKey={mission.status} />
            <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
              <div
                className="h-full rounded-full bg-[#f94e06] transition-all"
                style={{ width: `${mission.progress_percent}%` }}
              />
            </div>
          </Card>

          <ZoneMap
            mode="route"
            zoneLabel={mission.request.public_zone}
            secondaryLabel={mission.current_zone}
          />

          {/* Quick communication & delivery code row */}
          <div className="grid gap-4 md:grid-cols-2">
            {mission.delivery_code_preview &&
              user?.role === 'client' &&
              mission.status !== 'confirmed' && (
                <Card className="flex items-center justify-between gap-3 bg-[#0b0b0b] text-white dark:bg-[#151e18]">
                  <div>
                    <p className="text-xs font-medium text-neutral-300">
                      {t('missions.deliveryCodeTitle')}
                    </p>
                    <p className="mt-1 font-mono text-2xl font-black tracking-widest text-[#f94e06]">
                      {mission.delivery_code_preview}
                    </p>
                  </div>
                  <Badge tone="accent">
                    <KeyRound className="h-3 w-3" />
                    {t('missions.singleUse')}
                  </Badge>
                </Card>
              )}

            <Card className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs text-neutral-500">
                  {user?.role === 'intervenant'
                    ? mission.client.pseudonym
                    : mission.intervenant.pseudonym}
                </p>
                <p className="text-sm font-bold">{mission.current_zone}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to={`/messages/${mission.id}`}>
                  <Button size="sm" variant="secondary">
                    <MessageSquare className="h-4 w-4" />
                    {t('missions.chatBtn')}
                  </Button>
                </Link>
                <Link to={`/call/${mission.id}?kind=audio`}>
                  <Button size="sm" variant="outline">
                    <Phone className="h-4 w-4" />
                    {t('missions.callAudioBtn')}
                  </Button>
                </Link>
                <Link to={`/call/${mission.id}?kind=video`}>
                  <Button size="sm" variant="outline">
                    <Video className="h-4 w-4" />
                    {t('missions.callVideoBtn')}
                  </Button>
                </Link>
              </div>
            </Card>
          </div>

          {/* Construction Milestones (if applicable) */}
          {mission.milestones.length > 0 && (
            <Card className="space-y-3">
              <h2 className="text-base font-bold">{t('missions.constructionTitle')}</h2>
              <div className="space-y-3">
                {mission.milestones.map((ms) => (
                  <div
                    key={ms.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/10 p-3 dark:border-white/10"
                  >
                    <div>
                      <p className="text-sm font-bold">
                        {ms.sequence_order}. {ms.title}
                      </p>
                      <p className="text-xs text-neutral-600 dark:text-neutral-300">
                        {formatCurrency(ms.amount_xof, currency)} · {ms.status}
                      </p>
                    </div>
                    {ms.status === 'completed' && user?.role !== 'intervenant' && (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          loading={milestoneMutation.isPending}
                          onClick={() =>
                            void milestoneMutation.mutateAsync({
                              milestoneId: ms.id,
                              action: 'validate',
                            })
                          }
                        >
                          {t('missions.validateMilestone', { num: ms.sequence_order })}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void milestoneMutation.mutateAsync({
                              milestoneId: ms.id,
                              action: 'correction',
                            })
                          }
                        >
                          {t('missions.requestCorrection')}
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Intervenant workflow actions */}
          {user?.role === 'intervenant' && mission.status !== 'confirmed' && (
            <Card className="space-y-4">
              <h2 className="text-base font-bold">{t('missions.declareStep')}</h2>
              <p className="text-xs text-neutral-600 dark:text-neutral-300">
                {t('missions.exifNotice')}
              </p>

              <div className="flex flex-wrap gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-black/20 px-3.5 py-2 text-xs font-semibold hover:border-[#f94e06]">
                  <Camera className="h-4 w-4 text-[#f94e06]" />
                  <span>{t('missions.uploadReceipt')}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={handleUploadProof}
                  />
                </label>

                <Button
                  size="sm"
                  variant="outline"
                  loading={stepMutation.isPending}
                  onClick={() =>
                    void stepMutation.mutateAsync({
                      step_status: 'en_route',
                      comment: t('missions.enRouteBtn'),
                    })
                  }
                >
                  {t('missions.enRouteBtn')}
                </Button>

                <Button
                  size="sm"
                  variant="secondary"
                  loading={stepMutation.isPending}
                  onClick={() =>
                    void stepMutation.mutateAsync({
                      step_status: 'delivered',
                      comment: t('missions.deliveredBtn'),
                    })
                  }
                >
                  {t('missions.deliveredBtn')}
                </Button>
              </div>

              <form onSubmit={handleConfirmCode} className="flex flex-wrap items-end gap-2 pt-2">
                <div className="min-w-52 flex-1">
                  <Input
                    label={t('missions.enterDeliveryCode')}
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value)}
                    placeholder="••••••"
                    maxLength={6}
                    error={codeError ?? undefined}
                  />
                </div>
                <Button type="submit" loading={confirmMutation.isPending}>
                  <CheckCircle2 className="h-4 w-4" />
                  {t('missions.confirmDelivery')}
                </Button>
              </form>
            </Card>
          )}

          {/* Client confirm delivery or review */}
          {mission.status === 'confirmed' && !mission.review && user?.role !== 'intervenant' && (
            <Card className="space-y-3">
              <h2 className="text-base font-bold">{t('missions.rateMission')}</h2>
              <form onSubmit={handleReview} className="space-y-3">
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRating(n)}
                      aria-label={`${n} / 5`}
                      className="cursor-pointer p-1"
                    >
                      <Star
                        className={`h-6 w-6 ${
                          n <= rating ? 'fill-[#f94e06] text-[#f94e06]' : 'text-neutral-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <Input
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="..."
                />
                <Button type="submit" size="sm" loading={reviewMutation.isPending}>
                  {t('missions.submitReview')}
                </Button>
              </form>
            </Card>
          )}

          {/* Step Journal */}
          <Card className="space-y-3">
            <h2 className="text-base font-bold">{t('admin.ledgerTitle')}</h2>
            <ul className="space-y-2.5">
              {mission.steps.map((s) => (
                <li
                  key={s.id}
                  className="flex flex-wrap items-start justify-between gap-2 border-b border-black/5 pb-2 text-xs last:border-0 dark:border-white/5"
                >
                  <div>
                    <span className="font-bold">{s.step_status}</span> · {s.comment} (
                    {s.actor.pseudonym})
                  </div>
                  <span className="text-neutral-500">{formatShortDate(s.created_at)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
