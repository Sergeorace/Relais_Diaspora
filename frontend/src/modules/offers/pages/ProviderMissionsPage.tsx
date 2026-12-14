import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Calendar, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { ContactGuardNotice } from '../../../components/shared/ContactGuardNotice';
import {
  ProviderVerificationBanner,
  isProviderApproved,
} from '../../../components/shared/ProviderVerificationBanner';
import { ZoneMap } from '../../../components/shared/ZoneMap';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { CardSkeleton } from '../../../components/ui/Skeleton';
import { inspectMessageLocally } from '../../../lib/contactFilter';
import {
  formatCurrency,
  formatShortDate,
  matchesSearch,
  searchKeywordsForStatus,
  searchKeywordsForType,
} from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import type { RequestType, ServiceRequestItem } from '../../../types/domain';
import { useRequests } from '../../requests';
import { useOffersList, useSubmitOfferMutation } from '../api/useOffersQueries';
import { submitOfferSchema, type SubmitOfferValues } from '../schemas/offerSchemas';

const REQUEST_TYPE_I18N: Record<RequestType, string> = {
  course: 'requests.catCourse',
  service: 'requests.catService',
  maison: 'requests.catMaison',
  construction: 'requests.catConstruction',
};

export function ProviderMissionsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAppStore((s) => s.currentUser);
  const currency = useAppStore((s) => s.currency);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const showToast = useAppStore((s) => s.showToast);

  const { data: requests, isLoading, isError, refetch } = useRequests('available');
  const { data: myOffers = [] } = useOffersList();
  const submitOffer = useSubmitOfferMutation();

  const [selectedReq, setSelectedReq] = useState<ServiceRequestItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const canSubmitOffer = isProviderApproved(user);

  const form = useForm<SubmitOfferValues>({
    resolver: zodResolver(submitOfferSchema),
    defaultValues: { amount_xof: 25000, estimated_delay_hours: 4, proposal_note: '' },
  });

  const offerByRequestId = new Map(myOffers.map((o) => [o.request_id, o]));

  const openModalFor = (req: ServiceRequestItem) => {
    setSelectedReq(req);
    setFormError(null);
    form.reset({
      amount_xof: req.budget_max_xof,
      estimated_delay_hours: 4,
      proposal_note: '',
    });
  };

  const onSubmit = async (values: SubmitOfferValues) => {
    if (!selectedReq) return;
    setFormError(null);
    const inspection = inspectMessageLocally(values.proposal_note);
    if (inspection.action !== 'allowed') {
      setFormError(inspection.reason ?? t('messaging.blockedReason'));
      return;
    }

    try {
      await submitOffer.mutateAsync({ requestId: selectedReq.id, ...values });
      setSelectedReq(null);
      showToast(t('offers.sendOffer'), 'success');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('common.retry'));
    }
  };

  const filteredRequests = (requests ?? []).filter((r) =>
    matchesSearch(
      searchQuery,
      r.reference,
      r.title,
      r.description,
      r.public_zone,
      r.type,
      t(REQUEST_TYPE_I18N[r.type]),
      searchKeywordsForType(r.type),
      r.status,
      searchKeywordsForStatus(r.status),
      r.client?.pseudonym
    )
  );

  const pins = filteredRequests.map((r) => ({
    id: r.id,
    label: r.public_zone,
    amountLabel: formatCurrency(r.budget_max_xof, currency),
  }));

  const uniqueZones = Array.from(
    new Set(filteredRequests.map((r) => r.public_zone.trim()).filter(Boolean))
  );
  const mapZoneLabel =
    uniqueZones.length > 0 ? uniqueZones.slice(0, 3).join(' · ') : t('extra.noActiveZones');

  return (
    <AppShell>
      <div className="space-y-5">
        <h1 className="text-2xl font-extrabold">{t('offers.availableTitle')}</h1>
        <ContactGuardNotice message={t('offers.noContactClients')} />

        <ProviderVerificationBanner user={user} />

        <ZoneMap
          mode="missions"
          zoneLabel={mapZoneLabel}
          pins={pins}
          onSelectPin={(id) => {
            if (offerByRequestId.has(id)) {
              navigate('/provider/offers');
              return;
            }
            const found = requests?.find((r) => r.id === id);
            if (found && canSubmitOffer) openModalFor(found);
          }}
        />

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
        ) : filteredRequests.length === 0 ? (
          <Card className="text-center text-sm text-neutral-600 dark:text-neutral-300">
            {t('common.noResults')}
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredRequests.map((req) => {
              const existingOffer = offerByRequestId.get(req.id);
              return (
                <Card key={req.id} className="flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="dark">{req.reference}</Badge>
                        <Badge tone="accent">{t(REQUEST_TYPE_I18N[req.type])}</Badge>
                        {existingOffer && (
                          <Badge tone="success">{t('offers.offerAlreadySent')}</Badge>
                        )}
                      </div>
                      <span className="text-sm font-extrabold text-[#f94e06]">
                        {formatCurrency(req.budget_max_xof, currency)}
                      </span>
                    </div>
                    <h2 className="font-bold">{req.title}</h2>
                    <p className="text-xs text-neutral-600 dark:text-neutral-300">
                      {req.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-neutral-600 dark:text-neutral-300">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[#f94e06]" />
                        {req.public_zone}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[#f94e06]" />
                        {formatShortDate(req.deadline_at)}
                      </span>
                    </div>
                  </div>
                  {existingOffer ? (
                    <Link to="/provider/offers" className="block">
                      <Button size="sm" variant="outline" className="w-full">
                        {t('offers.modifyOffer')}
                      </Button>
                    </Link>
                  ) : (
                    <Button
                      size="sm"
                      disabled={!canSubmitOffer}
                      onClick={() => openModalFor(req)}
                    >
                      {t('offers.makeOffer')}
                    </Button>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(selectedReq)}
        onClose={() => {
          if (!submitOffer.isPending) setSelectedReq(null);
        }}
        title={
          selectedReq ? `${t('offers.makeOffer')} · ${selectedReq.title}` : t('offers.makeOffer')
        }
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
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
            <label htmlFor="provider-offer-note" className="block text-sm font-medium">
              {t('offers.noteLabel')}
            </label>
            <textarea
              id="provider-offer-note"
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
          <Button type="submit" className="w-full" loading={submitOffer.isPending}>
            {t('offers.sendOffer')}
          </Button>
        </form>
      </Modal>
    </AppShell>
  );
}
