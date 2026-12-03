import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Button } from '../../../components/ui/Button';
import { useAppStore } from '../../../lib/store';
import { platformSettingsSchema, type PlatformSettingsValues } from '../schemas/adminSchemas';
import { useAdminSettings, useUpdateSettingsMutation } from '../api/useAdminQueries';

export function AdminSettingsPage() {
  const { t } = useTranslation();
  const showToast = useAppStore((s) => s.showToast);
  const { data: settings } = useAdminSettings();
  const updateSettings = useUpdateSettingsMutation();

  const {
    register,
    reset,
    handleSubmit,
    formState: { errors },
  } = useForm<PlatformSettingsValues>({
    resolver: zodResolver(platformSettingsSchema),
    defaultValues: {
      recidive_threshold: 3,
      recidive_window_days: 7,
      dispute_timeout_hours: 72,
      retention_months: 12,
      commission_percent: 5,
    },
  });

  useEffect(() => {
    if (settings) reset(settings);
  }, [settings, reset]);

  const onSubmit = async (values: PlatformSettingsValues) => {
    await updateSettings.mutateAsync(values);
    showToast(t('common.save'), 'success');
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-xl space-y-5">
        <h1 className="text-2xl font-extrabold">{t('admin.settingsTitle')}</h1>
        <Card>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <Input
              type="number"
              label={t('admin.recidiveThreshold')}
              error={errors.recidive_threshold?.message}
              {...register('recidive_threshold', { valueAsNumber: true })}
            />
            <Input
              type="number"
              label={t('admin.recidiveWindowDays')}
              error={errors.recidive_window_days?.message}
              {...register('recidive_window_days', { valueAsNumber: true })}
            />
            <Input
              type="number"
              label={t('admin.disputeTimeoutHours')}
              error={errors.dispute_timeout_hours?.message}
              {...register('dispute_timeout_hours', { valueAsNumber: true })}
            />
            <Input
              type="number"
              label={t('admin.retentionMonths')}
              error={errors.retention_months?.message}
              {...register('retention_months', { valueAsNumber: true })}
            />
            <Input
              type="number"
              step="0.5"
              label={t('admin.commissionPercent')}
              error={errors.commission_percent?.message}
              {...register('commission_percent', { valueAsNumber: true })}
            />

            <Button type="submit" className="w-full" loading={updateSettings.isPending}>
              {t('common.save')}
            </Button>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
