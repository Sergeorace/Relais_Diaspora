import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { MapPin, Calendar } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { CardSkeleton } from '../../../components/ui/Skeleton';
import { ZoneMap } from '../../../components/shared/ZoneMap';
import { formatCurrency, formatShortDate } from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import { useCancelRequestMutation, useRequestDetail } from '../api/useRequestsQueries';

export function RequestDetailPage() {
  const { id } = useParams();
  const requestId = Number(id);
  const { t } = useTranslation();
  const user = useAppStore((s) => s.currentUser);
  const currency = useAppStore((s) => s.currency);
  const showToast = useAppStore((s) => s.showToast);
  const { data: req, isLoading, isError, refetch } = useRequestDetail(requestId);
  const cancelMutation = useCancelRequestMutation();
  const isProvider = user?.role === 'intervenant';
  const canCancel = Boolean(
    req &&
      req.status === 'published' &&
      !isProvider &&
      (user?.role === 'admin' || req.client.id === user?.id)
  );

  const handleCancel = async () => {
    if (!req) return;
    try {
      await cancelMutation.mutateAsync(req.id);
      showToast(t('extra.statusCancelled'), 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  return (
    <AppShell>
      {isLoading ? (
        <CardSkeleton />
      ) : isError || !req ? (
        <Card className="mx-auto max-w-md space-y-3 text-center">
          <p className="text-sm font-medium">{t('common.noResults')}</p>
          <div className="flex justify-center gap-2">
            <Button size="sm" variant="outline" onClick={() => void refetch()}>
              {t('common.retry')}
            </Button>
            <Link to="/requests">
              <Button size="sm" variant="secondary">
                {t('requests.myRequestsTitle')}
              </Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="mx-auto max-w-2xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <Badge tone="accent">{req.reference}</Badge>
              <h1 className="mt-1 text-2xl font-extrabold">{req.title}</h1>
            </div>
            <span className="text-lg font-extrabold text-[#f94e06]">
              {formatCurrency(req.budget_max_xof, currency)}
            </span>
          </div>

          <ZoneMap mode="fuzzy" zoneLabel={req.public_zone} />

          <Card className="space-y-4">
            <p className="text-sm leading-relaxed">{req.description}</p>

            <div className="flex flex-wrap gap-4 text-xs text-neutral-600 dark:text-neutral-300">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-[#f94e06]" />
                {req.public_zone}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-[#f94e06]" />
                {formatShortDate(req.deadline_at)}
              </span>
            </div>

            {req.private_location && (
              <p className="rounded-xl bg-neutral-100 px-3 py-2 text-xs font-medium dark:bg-white/5">
                {req.private_location}
              </p>
            )}

            <div className="flex flex-wrap justify-between gap-2 border-t border-black/10 pt-4 dark:border-white/10">
              {canCancel && (
                <Button
                  variant="outline"
                  size="sm"
                  loading={cancelMutation.isPending}
                  onClick={() => void handleCancel()}
                >
                  {t('requests.cancelRequest')}
                </Button>
              )}

              {req.mission_id ? (
                <Link to={`/missions/${req.mission_id}`}>
                  <Button size="sm">{t('offers.seeMission')}</Button>
                </Link>
              ) : isProvider ? (
                <Link to="/provider/missions">
                  <Button size="sm">{t('offers.availableTitle')}</Button>
                </Link>
              ) : (
                <Link to={`/offers/${req.id}`}>
                  <Button size="sm">
                    {t('offers.receivedCount', { count: req.offers_count })}
                  </Button>
                </Link>
              )}
            </div>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
