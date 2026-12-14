import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Camera } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Button } from '../../../components/ui/Button';
import { ContactGuardNotice } from '../../../components/shared/ContactGuardNotice';
import { ZoneMap } from '../../../components/shared/ZoneMap';
import { compressAndStripExif } from '../../../lib/imageCompression';
import { inspectMessageLocally } from '../../../lib/contactFilter';
import { useOfflineQueue } from '../../../hooks/useOfflineQueue';
import { useAppStore } from '../../../lib/store';
import { createRequestSchema, type CreateRequestValues } from '../schemas/requestSchemas';
import { useCreateRequestMutation } from '../api/useRequestsQueries';
import type { RequestType } from '../types';

export function NewRequestPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { online, queueAction } = useOfflineQueue();
  const showToast = useAppStore((s) => s.showToast);
  const createMutation = useCreateRequestMutation();

  const [photos, setPhotos] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    watch,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateRequestValues>({
    resolver: zodResolver(createRequestSchema),
    defaultValues: {
      type: 'course',
      title: '',
      description: '',
      public_zone: 'Lomé · Adawlato',
      private_location: '',
      budget_max_xof: 35000,
      deadline_at: new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10),
      items_or_period: '',
      frequency: '',
    },
  });

  const activeType = watch('type');
  const publicZone = watch('public_zone');

  const categories: Array<{ id: RequestType; labelKey: string }> = [
    { id: 'course', labelKey: 'requests.catCourse' },
    { id: 'service', labelKey: 'requests.catService' },
    { id: 'maison', labelKey: 'requests.catMaison' },
    { id: 'construction', labelKey: 'requests.catConstruction' },
  ];

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const compressed = await compressAndStripExif(file);
      setPhotos((prev) => [...prev.slice(0, 3), compressed.previewUrl]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('common.retry'));
    }
  };

  const onSubmit = async (values: CreateRequestValues) => {
    setFormError(null);
    const inspection = inspectMessageLocally(`${values.title} ${values.description}`);
    if (inspection.action !== 'allowed') {
      setFormError(inspection.reason ?? t('messaging.blockedReason'));
      return;
    }

    const payload = {
      type: values.type,
      title: values.title,
      description: values.description,
      public_zone: values.public_zone,
      private_location: values.private_location,
      budget_max_xof: values.budget_max_xof,
      deadline_at: `${values.deadline_at}T18:00:00Z`,
      details: {
        items_or_period: values.items_or_period ?? '',
        frequency: values.frequency ?? '',
      },
      photos,
    };

    if (!online) {
      await queueAction('create_request', payload);
      showToast(t('common.offlineActionQueued'), 'warning');
      navigate('/requests');
      return;
    }

    try {
      const created = await createMutation.mutateAsync(payload);
      navigate(`/requests/${created.id}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('common.retry'));
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-5">
        <h1 className="text-2xl font-extrabold">
          {activeType === 'maison' ? t('requests.watchHouseTitle') : t('requests.newTitle')}
        </h1>

        <ContactGuardNotice />

        <Card className="space-y-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {categories.map((cat) => {
              const selected = activeType === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setValue('type', cat.id)}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#f94e06] bg-[#f94e06] text-white'
                      : 'border-black/15 bg-white text-[#0b0b0b] dark:border-white/15 dark:bg-[#0c120e] dark:text-neutral-200'
                  }`}
                >
                  {t(cat.labelKey)}
                </button>
              );
            })}
          </div>

          {activeType === 'maison' && <ZoneMap mode="fuzzy" zoneLabel={publicZone || 'Kpalimé'} />}

          {formError && (
            <div
              role="alert"
              className="rounded-xl bg-red-100 px-3.5 py-2.5 text-xs font-semibold text-red-900"
            >
              {formError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <Input
              label={t('requests.titleLabel')}
              error={errors.title?.message}
              {...register('title')}
            />

            <div className="space-y-1.5">
              <label className="block text-sm font-medium">{t('requests.descriptionLabel')}</label>
              <textarea
                rows={3}
                className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm dark:border-neutral-700 dark:bg-[#0c120e]"
                {...register('description')}
              />
              {errors.description && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {errors.description.message}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={t('requests.zoneLabel')}
                error={errors.public_zone?.message}
                {...register('public_zone')}
              />
              <Input label={t('requests.privateLocationLabel')} {...register('private_location')} />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                type="number"
                label={t('requests.budgetLabel')}
                error={errors.budget_max_xof?.message}
                {...register('budget_max_xof', { valueAsNumber: true })}
              />
              <Input
                type="date"
                label={t('requests.deadlineLabel')}
                error={errors.deadline_at?.message}
                {...register('deadline_at')}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={
                  activeType === 'maison' ? t('requests.periodLabel') : t('requests.itemsLabel')
                }
                {...register('items_or_period')}
              />
              {activeType === 'maison' && (
                <Input label={t('requests.frequencyLabel')} {...register('frequency')} />
              )}
            </div>

            <div className="space-y-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-neutral-400 px-3.5 py-2 text-xs font-semibold hover:border-[#f94e06]">
                <Camera className="h-4 w-4 text-[#f94e06]" />
                <span>{t('requests.photosLabel')}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={handlePhotoUpload}
                />
              </label>
              {photos.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {photos.map((src, idx) => (
                    <div key={idx} className="relative">
                      <img
                        src={src}
                        alt={`${idx + 1}`}
                        className="h-14 w-14 rounded-lg object-cover border border-black/10"
                      />
                      <button
                        type="button"
                        aria-label={`${t('extra.deletePhoto')} ${idx + 1}`}
                        onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute -top-1.5 -right-1.5 cursor-pointer rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white shadow"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Button type="submit" className="w-full" loading={createMutation.isPending}>
              {activeType === 'maison' ? t('requests.publishHouse') : t('requests.publish')}
            </Button>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
