import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { ZoneMap } from '../../../components/shared/ZoneMap';
import { ContactGuardNotice } from '../../../components/shared/ContactGuardNotice';
import { formatCurrency, matchesSearch } from '../../../lib/format';
import { inspectMessageLocally } from '../../../lib/contactFilter';
import { useAppStore } from '../../../lib/store';
import { useRequests } from '../../requests';
import { submitOfferSchema, type SubmitOfferValues } from '../schemas/offerSchemas';
import { useSubmitOfferMutation } from '../api/useOffersQueries';
import type { ServiceRequestItem } from '../../../types/domain';

export function ProviderMissionsPage() {
  const { t } = useTranslation();
  const currency = useAppStore((s) => s.currency);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const showToast = useAppStore((s) => s.showToast);
  const { data: requests } = useRequests('available');
  const submitOffer = useSubmitOfferMutation();

  const [selectedReq, setSelectedReq] = useState<ServiceRequestItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<SubmitOfferValues>({
    resolver: zodResolver(submitOfferSchema),
    defaultValues: { amount_xof: 25000, estimated_delay_hours: 4, proposal_note: '' },
  });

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
    matchesSearch(searchQuery, r.reference, r.title, r.description, r.public_zone, r.type)
  );

  const pins = filteredRequests.map((r) => ({
    id: r.id,
    label: r.public_zone,
    amountLabel: formatCurrency(r.budget_max_xof, currency),
  }));

  return (
    <AppShell>
      <div className="space-y-5">
        <h1 className="text-2xl font-extrabold">{t('offers.availableTitle')}</h1>
        <ContactGuardNotice message={t('offers.noContactClients')} />

        <ZoneMap
          mode="missions"
          zoneLabel="Lomé · Kpalimé"
          pins={pins}
          onSelectPin={(id) => {
            const found = requests?.find((r) => r.id === id);
            if (found) openModalFor(found);
          }}
        />

        {filteredRequests.length === 0 ? (
          <Card className="text-center text-sm text-neutral-600">{t('common.noResults')}</Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredRequests.map((req) => (
              <Card key={req.id} className="flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="accent">{req.type}</Badge>
                    <span className="text-sm font-extrabold text-[#f94e06]">
                      {formatCurrency(req.budget_max_xof, currency)}
                    </span>
                  </div>
                  <h2 className="font-bold">{req.title}</h2>
                  <p className="text-xs text-neutral-600 dark:text-neutral-300">
                    {req.description}
                  </p>
                  <p className="inline-flex items-center gap-1 text-xs font-medium">
                    <MapPin className="h-3.5 w-3.5 text-[#f94e06]" />
                    {req.public_zone}
                  </p>
                </div>
                <Button size="sm" onClick={() => openModalFor(req)}>
                  {t('offers.makeOffer')}
                </Button>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(selectedReq)}
        onClose={() => setSelectedReq(null)}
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
            label={t('offers.amountLabel')}
            error={form.formState.errors.amount_xof?.message}
            {...form.register('amount_xof', { valueAsNumber: true })}
          />
          <Input
            type="number"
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
          <Button type="submit" className="w-full" loading={submitOffer.isPending}>
            {t('offers.sendOffer')}
          </Button>
        </form>
      </Modal>
    </AppShell>
  );
}
