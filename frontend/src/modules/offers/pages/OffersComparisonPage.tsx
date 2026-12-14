import React from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { Clock, Star, CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { CardSkeleton } from '../../../components/ui/Skeleton';
import { ContactGuardNotice } from '../../../components/shared/ContactGuardNotice';
import { formatCurrency, matchesSearch, searchKeywordsForStatus } from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import { useRequestDetail, useRequests } from '../../requests';
import { useAcceptOfferMutation } from '../api/useOffersQueries';

export function OffersComparisonPage() {
  const { requestId: rawId } = useParams();
  const requestId = Number(rawId);
  const { t } = useTranslation();
  const navigate = useNavigate();
  const currency = useAppStore((s) => s.currency);
  const user = useAppStore((s) => s.currentUser);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const showToast = useAppStore((s) => s.showToast);

  const { data: requests } = useRequests('all');
  const hasSearch = searchQuery.trim().length > 0;
  const requestMatchesSearch = (r: NonNullable<typeof requests>[number]) =>
    matchesSearch(searchQuery, r.reference, r.title, r.public_zone) ||
    (r.offers ?? []).some((o) =>
      matchesSearch(
        searchQuery,
        o.intervenant.pseudonym,
        o.proposal_note,
        o.amount_xof,
        o.status,
        searchKeywordsForStatus(o.status)
      )
    );
  const matchingReq = hasSearch
    ? (requests?.find(
        (r) =>
          r.status === 'published' && (r.offers?.length ?? 0) > 0 && requestMatchesSearch(r)
      ) ??
      requests?.find((r) => (r.offers?.length ?? 0) > 0 && requestMatchesSearch(r)))
    : (requests?.find((r) => r.status === 'published' && (r.offers?.length ?? 0) > 0) ??
      requests?.find((r) => (r.offers?.length ?? 0) > 0) ??
      requests?.[0]);
  const activeRequestId = Number.isFinite(requestId) && requestId > 0 ? requestId : matchingReq?.id;

  const { data: request, isLoading } = useRequestDetail(activeRequestId);
  const acceptMutation = useAcceptOfferMutation();

  const visibleOffers = (request?.offers ?? []).filter((offer) =>
    matchesSearch(
      searchQuery,
      offer.intervenant.pseudonym,
      offer.proposal_note,
      offer.amount_xof,
      offer.status,
      searchKeywordsForStatus(offer.status),
      request?.title,
      request?.public_zone,
      request?.reference
    )
  );

  const handleAccept = async (offerId: number) => {
    try {
      const result = await acceptMutation.mutateAsync(offerId);
      showToast(t('payments.escrowedBadge'), 'success');
      navigate(`/missions/${result.mission.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  if (user?.role === 'intervenant') {
    return <Navigate to="/provider/offers" replace />;
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">{t('nav.offers')}</h1>
            {request && (
              <p className="text-sm text-neutral-600 dark:text-neutral-300">
                {request.title} · {request.public_zone}
              </p>
            )}
          </div>
          {request && (
            <Badge tone="accent">
              {t('offers.receivedCount', { count: visibleOffers.length })}
            </Badge>
          )}
        </div>

        <ContactGuardNotice message={t('offers.verifiedNotice')} />

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-3">
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : !request || visibleOffers.length === 0 ? (
          <Card className="space-y-3 text-center">
            <p className="text-sm text-neutral-600">{t('common.noResults')}</p>
            <Link to="/requests">
              <Button size="sm" variant="outline">
                {t('requests.myRequestsTitle')}
              </Button>
            </Link>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {visibleOffers.map((offer) => {
              const p = offer.intervenant;
              const isAccepted = offer.status === 'accepted';
              const isClosedForOtherOffers = request.status !== 'published' && !isAccepted;

              return (
                <Card
                  key={offer.id}
                  className={`flex flex-col justify-between gap-4 ${
                    isAccepted
                      ? 'border-2 border-[#0b0b0b] dark:border-[#f94e06]'
                      : isClosedForOtherOffers
                        ? 'opacity-75'
                        : ''
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0b0b0b] text-xs font-bold text-white dark:bg-white dark:text-[#0b0b0b]">
                          {p.pseudonym[0]}
                        </span>
                        <div>
                          <p className="text-sm font-bold">{p.pseudonym}</p>
                          <p className="flex items-center gap-1 text-xs text-neutral-600 dark:text-neutral-300">
                            <Star className="h-3.5 w-3.5 fill-[#f94e06] text-[#f94e06]" />
                            {p.rating_average.toFixed(1)} · {p.completed_missions_count ?? 0}{' '}
                            missions
                          </p>
                        </div>
                      </div>
                      <Badge tone={p.verification_status === 'approved' ? 'success' : 'warning'}>
                        <CheckCircle2 className="h-3 w-3" />
                        {p.verification_status === 'approved'
                          ? t('extra.verifiedBadge')
                          : t('extra.pendingBadge')}
                      </Badge>
                    </div>

                    <div className="rounded-xl bg-[#cce5cf]/50 px-3 py-2 dark:bg-white/5">
                      <p className="text-lg font-extrabold text-[#0b0b0b] dark:text-white">
                        {formatCurrency(offer.amount_xof, currency)}
                      </p>
                      <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-neutral-700 dark:text-neutral-300">
                        <Clock className="h-3.5 w-3.5 text-[#f94e06]" />
                        {offer.estimated_delay_hours} h
                      </p>
                    </div>

                    {offer.proposal_note && (
                      <p className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
                        {offer.proposal_note}
                      </p>
                    )}
                  </div>

                  {isAccepted && request.mission_id ? (
                    <div className="space-y-2">
                      <p className="text-center text-[11px] font-bold tracking-wide text-emerald-700 uppercase dark:text-emerald-300">
                        {t('offers.offerSelected')}
                      </p>
                      <Link to={`/missions/${request.mission_id}`} className="block">
                        <Button className="w-full" variant="secondary">
                          {t('offers.seeMission')}
                        </Button>
                      </Link>
                    </div>
                  ) : isClosedForOtherOffers ? (
                    <div className="rounded-full border border-black/10 bg-neutral-100 py-2.5 text-center text-xs font-semibold text-neutral-500 dark:border-white/10 dark:bg-white/5 dark:text-neutral-400">
                      {t('offers.offerNotSelected')}
                    </div>
                  ) : (
                    <Button
                      className="w-full"
                      loading={acceptMutation.isPending}
                      onClick={() => void handleAccept(offer.id)}
                    >
                      {t('offers.chooseOffer')}
                    </Button>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
