import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Clock, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { ProviderVerificationBanner } from '../../../components/shared/ProviderVerificationBanner';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { CardSkeleton } from '../../../components/ui/Skeleton';
import { inspectMessageLocally } from '../../../lib/contactFilter';
import { formatCurrency, matchesSearch, searchKeywordsForStatus } from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import { submitOfferSchema, type SubmitOfferValues } from '../schemas/offerSchemas';
import { useOffersList, useUpdateOfferMutation } from '../api/useOffersQueries';
import type { ProviderOfferSummary } from '../types';

export function MyOffersPage() {
  const { t } = useTranslation();
  const user = useAppStore((s) => s.currentUser);
  const currency = useAppStore((s) => s.currency);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const showToast = useAppStore((s) => s.showToast);
  const { data: offers = [], isLoading, isError, refetch } = useOffersList();
  const updateOffer = useUpdateOfferMutation();

  const [filter, setFilter] = useState<'all' | 'pending' | 'accepted'>('all');
  const [editingOffer, setEditingOffer] = useState<ProviderOfferSummary | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<SubmitOfferValues>({
    resolver: zodResolver(submitOfferSchema),
    defaultValues: { amount_xof: 25000, estimated_delay_hours: 24, proposal_note: '' },
  });

  const openEditModal = (offer: ProviderOfferSummary) => {
    setEditingOffer(offer);
    setFormError(null);
    form.reset({
      amount_xof: offer.amount_xof,
      estimated_delay_hours: offer.estimated_delay_hours,
      proposal_note: offer.proposal_note ?? '',
    });
  };

  const onSaveEdit = async (values: SubmitOfferValues) => {
    if (!editingOffer) return;
    setFormError(null);
    const inspection = inspectMessageLocally(values.proposal_note);
    if (inspection.action !== 'allowed') {
      setFormError(inspection.reason ?? t('messaging.blockedReason'));
      return;
    }

    try {
      await updateOffer.mutateAsync({ offerId: editingOffer.id, ...values });
      setEditingOffer(null);
      showToast(t('common.save'), 'success');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('common.retry'));
    }
  };

  const filtered = offers.filter(
    (o) =>
      (filter === 'all' || o.status === filter) &&
      matchesSearch(
        searchQuery,
        o.request_title,
        o.public_zone,
        o.proposal_note,
        o.status,
        searchKeywordsForStatus(o.status),
        o.amount_xof
      )
  );
  const pendingCount = offers.filter((o) => o.status === 'pending').length;
  const acceptedCount = offers.filter((o) => o.status === 'accepted').length;

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold">{t('offers.myOffersTitle')}</h1>
          <Link to="/provider/missions">
            <Button size="sm">{t('offers.availableTitle')}</Button>
          </Link>
        </div>

        <ProviderVerificationBanner user={user} />

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={filter === 'all' ? 'secondary' : 'outline'}
            onClick={() => setFilter('all')}
          >
            {t('extra.filterAll')} · {offers.length}
          </Button>
          <Button
            size="sm"
            variant={filter === 'pending' ? 'secondary' : 'outline'}
            onClick={() => setFilter('pending')}
          >
            {t('extra.filterPending')} · {pendingCount}
          </Button>
          <Button
            size="sm"
            variant={filter === 'accepted' ? 'secondary' : 'outline'}
            onClick={() => setFilter('accepted')}
          >
            {t('extra.filterAccepted')} · {acceptedCount}
          </Button>
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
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
        ) : filtered.length === 0 ? (
          <Card className="text-center text-sm text-neutral-600 dark:text-neutral-300">
            {t('common.noResults')}
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.map((offer) => (
              <Card key={offer.id} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-bold">{offer.request_title}</h2>
                  <Badge
                    tone={
                      offer.status === 'accepted'
                        ? 'dark'
                        : offer.status === 'rejected'
                          ? 'neutral'
                          : 'accent'
                    }
                  >
                    {offer.status === 'accepted'
                      ? t('offers.offerSelected')
                      : offer.status === 'rejected'
                        ? t('offers.offerNotSelected')
                        : t('extra.pendingBadge')}
                  </Badge>
                </div>
                <p className="flex items-center gap-3 text-xs text-neutral-600 dark:text-neutral-300">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#f94e06]" />
                    {offer.public_zone}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-[#f94e06]" />
                    {offer.estimated_delay_hours} h
                  </span>
                </p>
                {offer.proposal_note && (
                  <p className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
                    {offer.proposal_note}
                  </p>
                )}
                <p className="text-base font-extrabold text-[#f94e06]">
                  {formatCurrency(offer.amount_xof, currency)}
                </p>

                {offer.status === 'accepted' ? (
                  <Link to={offer.mission_id ? `/missions/${offer.mission_id}` : '/missions'}>
                    <Button size="sm" variant="primary">
                      {t('offers.seeMission')}
                    </Button>
                  </Link>
                ) : offer.status === 'pending' ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={Boolean(user?.is_restricted)}
                    onClick={() => openEditModal(offer)}
                  >
                    {t('offers.modifyOffer')}
                  </Button>
                ) : (
                  <span className="inline-block text-xs font-semibold text-neutral-500">
                    {t('offers.offerNotSelected')}
                  </span>
                )}
              </Card>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(editingOffer)}
        onClose={() => {
          if (!updateOffer.isPending) setEditingOffer(null);
        }}
        title={
          editingOffer
            ? `${t('offers.modifyOffer')} · ${editingOffer.request_title}`
            : t('offers.modifyOffer')
        }
      >
        <form onSubmit={form.handleSubmit(onSaveEdit)} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="rounded-xl bg-red-100 px-3 py-2 text-xs font-semibold text-red-900"
            >
              {formError}
            </div>
          )}
          <Input
            type="number"
            step="1"
            label={t('offers.amountLabel')}
            error={form.formState.errors.amount_xof?.message}
            {...form.register('amount_xof', { valueAsNumber: true })}
          />
          <Input
            type="number"
            step="1"
            label={t('offers.delayLabel')}
            error={form.formState.errors.estimated_delay_hours?.message}
            {...form.register('estimated_delay_hours', { valueAsNumber: true })}
          />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium">{t('offers.noteLabel')}</label>
            <textarea
              rows={3}
              className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-neutral-700 dark:bg-[#0c120e]"
              {...form.register('proposal_note')}
            />
            {form.formState.errors.proposal_note && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {form.formState.errors.proposal_note.message}
              </p>
            )}
          </div>
          <Button type="submit" className="w-full" loading={updateOffer.isPending}>
            {t('common.save')}
          </Button>
        </form>
      </Modal>
    </AppShell>
  );
}
