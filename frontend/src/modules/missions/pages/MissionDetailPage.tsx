import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Camera, CheckCircle2, KeyRound, MapPin, MessageSquare, Phone, Star, Video } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { StatusTimeline } from '../../../components/shared/StatusTimeline';
import { ZoneMap } from '../../../components/shared/ZoneMap';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { CardSkeleton } from '../../../components/ui/Skeleton';
import {
  formatCurrency,
  formatShortDate,
  matchesSearch,
  sanitizeSafeUrl,
  searchKeywordsForStatus,
} from '../../../lib/format';
import { compressAndStripExif } from '../../../lib/imageCompression';
import { useAppStore } from '../../../lib/store';
import type { MilestoneItem, MissionStatus, RequestType } from '../../../types/domain';
import {
  useAdvanceStepMutation,
  useConfirmDeliveryMutation,
  useMissionDetail,
  useSubmitReviewMutation,
  useValidateMilestoneMutation,
} from '../api/useMissionsQueries';

const REQUEST_TYPE_I18N: Record<RequestType, string> = {
  course: 'requests.catCourse',
  service: 'requests.catService',
  maison: 'requests.catMaison',
  construction: 'requests.catConstruction',
};

const MILESTONE_STATUS_I18N: Record<MilestoneItem['status'], string> = {
  pending: 'missions.milestonePending',
  funded: 'missions.milestoneFunded',
  completed: 'missions.milestoneCompleted',
  paid: 'missions.milestonePaid',
  correction_requested: 'missions.milestoneCorrection',
};

export function MissionDetailPage() {
  const { id } = useParams();
  const missionId = Number(id);
  const { t } = useTranslation();
  const user = useAppStore((s) => s.currentUser);
  const currency = useAppStore((s) => s.currency);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const showToast = useAppStore((s) => s.showToast);

  const { data: mission, isLoading, isError, refetch } = useMissionDetail(missionId);
  const stepMutation = useAdvanceStepMutation(missionId);
  const confirmMutation = useConfirmDeliveryMutation(missionId);
  const milestoneMutation = useValidateMilestoneMutation(missionId);
  const reviewMutation = useSubmitReviewMutation(missionId);

  const [pendingStep, setPendingStep] = useState<MissionStatus | null>(null);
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

  const statusLabel = (status: MissionStatus): string => {
    const map: Record<MissionStatus, string> = {
      published: t('extra.statusPublished'),
      assigned: t('extra.statusAssigned'),
      in_progress: t('extra.statusInProgress'),
      proof_submitted: t('extra.statusProofSubmitted'),
      en_route: t('extra.statusEnRoute'),
      delivered: t('extra.statusDelivered'),
      confirmed: t('extra.statusConfirmed'),
      cancelled: t('extra.statusCancelled'),
    };
    return map[status] ?? status;
  };

  const handleAdvanceStep = async (step_status: MissionStatus, comment: string) => {
    setPendingStep(step_status);
    try {
      await stepMutation.mutateAsync({ step_status, comment });
      showToast(statusLabel(step_status), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    } finally {
      setPendingStep(null);
    }
  };

  const handleUploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setPendingStep('proof_submitted');
    try {
      const compressed = await compressAndStripExif(file);
      await stepMutation.mutateAsync({
        step_status: 'proof_submitted',
        comment: t('missions.exifNotice'),
        proof_url: compressed.previewUrl,
      });
      showToast(t('extra.statusProofSubmitted'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    } finally {
      setPendingStep(null);
    }
  };

  const handleConfirmCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setCodeError(t('missions.enterValidCode'));
      return;
    }
    setCodeError(null);
    try {
      await confirmMutation.mutateAsync(cleaned);
      setCodeInput('');
      showToast(t('extra.statusConfirmed'), 'success');
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : t('common.retry'));
    }
  };

  const handleReview = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await reviewMutation.mutateAsync({ rating, comment: reviewComment });
      showToast(t('missions.submitReview'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  const handleMilestoneAction = async (
    milestoneId: number,
    action: 'validate' | 'correction' | 'complete',
    sequenceOrder: number
  ) => {
    try {
      await milestoneMutation.mutateAsync({ milestoneId, action });
      showToast(
        action === 'validate'
          ? t('missions.validateMilestone', { num: sequenceOrder })
          : action === 'complete'
            ? t('missions.completeMilestone', { num: sequenceOrder })
            : t('missions.requestCorrection'),
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  return (
    <AppShell>
      {isLoading ? (
        <CardSkeleton />
      ) : isError || !mission ? (
        <Card className="mx-auto max-w-md space-y-3 text-center">
          <p className="text-sm font-medium">{t('common.noResults')}</p>
          <div className="flex justify-center gap-2">
            <Button size="sm" variant="outline" onClick={() => void refetch()}>
              {t('common.retry')}
            </Button>
            <Link to="/missions">
              <Button size="sm" variant="secondary">
                {t('nav.missions')}
              </Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Badge tone="dark">{mission.reference}</Badge>
                <Badge tone="accent">{t(REQUEST_TYPE_I18N[mission.request.type])}</Badge>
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

          {/* Quick communication, confidential address & delivery code row */}
          <div className="grid gap-4 md:grid-cols-2">
            {mission.delivery_code_preview &&
              user?.role === 'client' &&
              mission.status !== 'confirmed' &&
              mission.status !== 'cancelled' && (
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
              <div className="space-y-1">
                <p className="text-xs text-neutral-500">
                  {user?.role === 'intervenant'
                    ? mission.client.pseudonym
                    : user?.role === 'responsable' || user?.role === 'admin'
                      ? `${mission.client.pseudonym} ↔ ${mission.intervenant.pseudonym}`
                      : mission.intervenant.pseudonym}
                </p>
                <p className="text-sm font-bold">{mission.current_zone}</p>
                {mission.request.private_location && (
                  <p className="inline-flex items-center gap-1 rounded-lg bg-[#cce5cf]/60 px-2 py-1 text-xs font-semibold text-[#0b0b0b] dark:bg-white/10 dark:text-neutral-100">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#f94e06]" />
                    <span>
                      {t('missions.exactAddressLabel')} : {mission.request.private_location}
                    </span>
                  </p>
                )}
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
                {mission.milestones
                  .filter((ms) =>
                    matchesSearch(
                      searchQuery,
                      ms.title,
                      ms.status,
                      t(MILESTONE_STATUS_I18N[ms.status]),
                      searchKeywordsForStatus(ms.status),
                      ms.sequence_order
                    )
                  )
                  .map((ms) => (
                    <div
                      key={ms.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/10 p-3 dark:border-white/10"
                    >
                      <div>
                        <p className="text-sm font-bold">
                          {ms.sequence_order}. {ms.title}
                        </p>
                        <p className="text-xs text-neutral-600 dark:text-neutral-300">
                          {formatCurrency(ms.amount_xof, currency)} ·{' '}
                          {t(MILESTONE_STATUS_I18N[ms.status])}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {ms.status === 'completed' &&
                          (user?.role === 'client' || user?.role === 'admin') && (
                            <>
                              <Button
                                size="sm"
                                loading={milestoneMutation.isPending}
                                onClick={() =>
                                  void handleMilestoneAction(ms.id, 'validate', ms.sequence_order)
                                }
                              >
                                {t('missions.validateMilestone', { num: ms.sequence_order })}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  void handleMilestoneAction(ms.id, 'correction', ms.sequence_order)
                                }
                              >
                                {t('missions.requestCorrection')}
                              </Button>
                            </>
                          )}
                        {(ms.status === 'funded' ||
                          ms.status === 'pending' ||
                          ms.status === 'correction_requested') &&
                          mission.status !== 'confirmed' &&
                          mission.status !== 'cancelled' &&
                          (user?.role === 'intervenant' || user?.role === 'admin') && (
                            <Button
                              size="sm"
                              variant="outline"
                              loading={milestoneMutation.isPending}
                              onClick={() =>
                                void handleMilestoneAction(ms.id, 'complete', ms.sequence_order)
                              }
                            >
                              {t('missions.completeMilestone', { num: ms.sequence_order })}
                            </Button>
                          )}
                      </div>
                    </div>
                  ))}
              </div>
            </Card>
          )}

          {/* Intervenant workflow actions */}
          {user?.role === 'intervenant' &&
            mission.status !== 'confirmed' &&
            mission.status !== 'cancelled' && (
              <Card className="space-y-4">
                <h2 className="text-base font-bold">{t('missions.declareStep')}</h2>
                <p className="text-xs text-neutral-600 dark:text-neutral-300">
                  {t('missions.exifNotice')}
                </p>

                <div className="flex flex-wrap gap-2">
                  {mission.status === 'assigned' && (
                    <Button
                      size="sm"
                      variant="outline"
                      loading={stepMutation.isPending && pendingStep === 'in_progress'}
                      disabled={stepMutation.isPending}
                      onClick={() =>
                        void handleAdvanceStep('in_progress', t('missions.startMissionBtn'))
                      }
                    >
                      {t('missions.startMissionBtn')}
                    </Button>
                  )}

                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-black/20 px-3.5 py-2 text-xs font-semibold hover:border-[#f94e06]">
                    <Camera className="h-4 w-4 text-[#f94e06]" />
                    <span>{t('missions.uploadReceipt')}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={stepMutation.isPending}
                      className="sr-only"
                      onChange={handleUploadProof}
                    />
                  </label>

                  <Button
                    size="sm"
                    variant="outline"
                    loading={stepMutation.isPending && pendingStep === 'en_route'}
                    disabled={stepMutation.isPending}
                    onClick={() => void handleAdvanceStep('en_route', t('missions.enRouteBtn'))}
                  >
                    {t('missions.enRouteBtn')}
                  </Button>

                  <Button
                    size="sm"
                    variant="secondary"
                    loading={stepMutation.isPending && pendingStep === 'delivered'}
                    disabled={stepMutation.isPending}
                    onClick={() => void handleAdvanceStep('delivered', t('missions.deliveredBtn'))}
                  >
                    {t('missions.deliveredBtn')}
                  </Button>
                </div>

                <form onSubmit={handleConfirmCode} className="flex flex-wrap items-end gap-2 pt-2">
                  <div className="min-w-52 flex-1">
                    <Input
                      label={t('missions.enterDeliveryCode')}
                      value={codeInput}
                      onChange={(e) => {
                        setCodeInput(e.target.value);
                        if (codeError) setCodeError(null);
                      }}
                      placeholder="••••••"
                      inputMode="numeric"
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

          {/* Client review */}
          {mission.status === 'confirmed' && !mission.review && user?.role === 'client' && (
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
            <h2 className="text-base font-bold">{t('missions.stepsHistoryTitle')}</h2>
            {(() => {
              const filteredSteps = mission.steps.filter((s) =>
                matchesSearch(
                  searchQuery,
                  s.step_status,
                  statusLabel(s.step_status),
                  searchKeywordsForStatus(s.step_status),
                  s.comment,
                  s.actor.pseudonym,
                  mission.reference,
                  mission.request.title
                )
              );
              if (filteredSteps.length === 0) {
                return <p className="text-xs text-neutral-500">{t('common.noResults')}</p>;
              }
              return (
                <ul className="space-y-2.5">
                  {filteredSteps.map((s) => (
                    <li
                      key={s.id}
                      className="flex flex-wrap items-start justify-between gap-2 border-b border-black/5 pb-2 text-xs last:border-0 dark:border-white/5"
                    >
                      <div className="space-y-1.5">
                        <div>
                          <span className="font-bold">{statusLabel(s.step_status)}</span> ·{' '}
                          {s.comment} ({t('extra.byActor', { name: s.actor.pseudonym })})
                        </div>
                        {(() => {
                          const safeProofUrl = sanitizeSafeUrl(s.proof_url);
                          if (!safeProofUrl) return null;
                          return (
                            <a
                              href={safeProofUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-block"
                            >
                              <img
                                src={safeProofUrl}
                                alt={s.proof_label ?? s.step_status}
                                className="h-16 w-16 rounded-lg border border-black/10 object-cover dark:border-white/10"
                              />
                            </a>
                          );
                        })()}
                      </div>
                      <span className="text-neutral-500">{formatShortDate(s.created_at)}</span>
                    </li>
                  ))}
                </ul>
              );
            })()}
          </Card>
        </div>
      )}
    </AppShell>
  );
}
