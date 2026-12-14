import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Coins, KeyRound, PenTool, Scale, ShieldAlert, ShieldCheck, Trash2, UploadCloud } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { CardSkeleton } from '../../../components/ui/Skeleton';
import { compressAndStripExif } from '../../../lib/imageCompression';
import { useAppStore } from '../../../lib/store';
import { apiRequest } from '../../../services/api';
import type { CurrencyCode } from '../../../types/domain';
import {
  useAdminResetUserPasswordMutation,
  useAdminSettings,
  useAdminUsers,
  useUpdateSettingsMutation,
} from '../api/useAdminQueries';
import {
  passwordChangeSchema,
  platformSettingsSchema,
  type PasswordChangeValues,
  type PlatformSettingsValues,
} from '../schemas/adminSchemas';

export function AdminSettingsPage() {
  const { t } = useTranslation();
  const showToast = useAppStore((s) => s.showToast);
  const currency = useAppStore((s) => s.currency);
  const setCurrency = useAppStore((s) => s.setCurrency);

  const { data: settings, isLoading, isError, refetch } = useAdminSettings();
  const { data: users = [] } = useAdminUsers();
  const updateSettings = useUpdateSettingsMutation();
  const resetUserPassword = useAdminResetUserPasswordMutation();

  const [signatureUrl, setSignatureUrl] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [userNewPwd, setUserNewPwd] = useState('');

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
      receipt_signer_name: 'Amélé Rolande GOLI',
      receipt_signer_title: 'Direction · diaspo',
    },
  });

  const pwdForm = useForm<PasswordChangeValues>({
    resolver: zodResolver(passwordChangeSchema),
    defaultValues: {
      current_password: '',
      new_password: '',
      confirm_password: '',
    },
  });

  useEffect(() => {
    if (settings) {
      reset({
        recidive_threshold: settings.recidive_threshold,
        recidive_window_days: settings.recidive_window_days,
        dispute_timeout_hours: settings.dispute_timeout_hours,
        retention_months: settings.retention_months,
        commission_percent: Math.round(settings.commission_percent),
        receipt_signer_name: settings.receipt_signer_name ?? 'Amélé Rolande GOLI',
        receipt_signer_title: settings.receipt_signer_title ?? 'Direction · diaspo',
      });
      setSignatureUrl(settings.receipt_signature_data_url ?? null);
    }
  }, [settings, reset]);

  useEffect(() => {
    if (users.length > 0 && (selectedUserId === null || !users.some((u) => u.id === selectedUserId))) {
      setSelectedUserId(users[0].id);
    }
  }, [users, selectedUserId]);

  const handleSignatureUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressAndStripExif(file);
      setSignatureUrl(compressed.previewUrl);
      showToast(t('admin.signatureReadyToast'), 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  const onSaveSettings = async (values: PlatformSettingsValues) => {
    try {
      await updateSettings.mutateAsync({
        ...values,
        receipt_signature_data_url: signatureUrl,
      });
      showToast(t('common.save'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('admin.saveError'), 'error');
    }
  };

  const onSaveMyPassword = async (values: PasswordChangeValues) => {
    try {
      const res = await apiRequest<{ message: string }>('/auth/password', {
        method: 'POST',
        body: JSON.stringify({
          current_password: values.current_password,
          new_password: values.new_password,
        }),
      });
      pwdForm.reset();
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  const onResetUserPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) return;
    if (userNewPwd.length < 8) {
      showToast(t('admin.userPasswordMinError'), 'error');
      return;
    }
    try {
      const res = await resetUserPassword.mutateAsync({
        userId: selectedUserId,
        new_password: userNewPwd,
      });
      setUserNewPwd('');
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">{t('admin.settingsTitle')}</h1>
            <p className="mt-1 text-sm text-neutral-700 dark:text-neutral-300">
              {t('admin.settingsSubtitle')}
            </p>
          </div>
          <Link
            to="/profile"
            className="inline-flex items-center gap-2 rounded-full border border-black/15 bg-white px-4 py-2 text-xs font-bold text-[#0b0b0b] transition-colors hover:bg-neutral-50 dark:border-white/15 dark:bg-[#151e18] dark:text-white dark:hover:bg-white/10"
          >
            <ShieldCheck className="h-4 w-4 text-[#f94e06]" />
            {t('auth.openProfilePrivacy')}
          </Link>
        </div>

        {isLoading ? (
          <div className="grid gap-6 lg:grid-cols-12" aria-label={t('admin.loadingSettings')}>
            <div className="space-y-6 lg:col-span-7">
              <CardSkeleton />
              <CardSkeleton />
            </div>
            <div className="lg:col-span-5">
              <CardSkeleton />
            </div>
          </div>
        ) : isError ? (
          <Card className="flex flex-wrap items-center justify-between gap-3 border-red-200 dark:border-red-900/50">
            <p className="text-sm font-medium text-red-700 dark:text-red-300">
              {t('admin.loadSettingsError')}
            </p>
            <Button size="sm" variant="outline" onClick={() => void refetch()}>
              {t('common.retry')}
            </Button>
          </Card>
        ) : (
          /* 1. Paramètres plateforme & reçus (grille 2 colonnes) */
          <form onSubmit={handleSubmit(onSaveSettings)} className="space-y-5">
            <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
              <div className="space-y-6 lg:col-span-7">
                <Card className="space-y-4">
                  <div className="flex items-center gap-2.5 border-b border-black/8 pb-3 dark:border-white/10">
                    <ShieldAlert className="h-5 w-5 text-[#f94e06]" />
                    <h2 className="text-base font-extrabold">
                      {t('admin.settingsModerationSection')}
                    </h2>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      type="number"
                      step="1"
                      label={t('admin.recidiveThreshold')}
                      error={errors.recidive_threshold?.message}
                      {...register('recidive_threshold', { valueAsNumber: true })}
                    />
                    <Input
                      type="number"
                      step="1"
                      label={t('admin.recidiveWindowDays')}
                      error={errors.recidive_window_days?.message}
                      {...register('recidive_window_days', { valueAsNumber: true })}
                    />
                  </div>
                </Card>

                <Card className="space-y-4">
                  <div className="flex items-center gap-2.5 border-b border-black/8 pb-3 dark:border-white/10">
                    <Scale className="h-5 w-5 text-[#f94e06]" />
                    <h2 className="text-base font-extrabold">
                      {t('admin.settingsEscrowSection')}
                    </h2>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      type="number"
                      step="1"
                      label={t('admin.disputeTimeoutHours')}
                      error={errors.dispute_timeout_hours?.message}
                      {...register('dispute_timeout_hours', { valueAsNumber: true })}
                    />
                    <Input
                      type="number"
                      step="1"
                      label={t('admin.retentionMonths')}
                      error={errors.retention_months?.message}
                      {...register('retention_months', { valueAsNumber: true })}
                    />
                  </div>
                  <div className="sm:max-w-xs">
                    <Input
                      type="number"
                      step="1"
                      label={t('admin.commissionPercent')}
                      error={errors.commission_percent?.message}
                      {...register('commission_percent', { valueAsNumber: true })}
                    />
                  </div>
                </Card>
              </div>

              <Card className="space-y-4 lg:col-span-5">
                <div className="flex items-center gap-2.5 border-b border-black/8 pb-3 dark:border-white/10">
                  <PenTool className="h-5 w-5 text-[#f94e06]" />
                  <h2 className="text-base font-extrabold">{t('admin.receiptBrandingTitle')}</h2>
                </div>

                <div className="space-y-4">
                  <Input
                    label={t('admin.receiptSignerName')}
                    error={errors.receipt_signer_name?.message}
                    {...register('receipt_signer_name')}
                  />
                  <Input
                    label={t('admin.receiptSignerTitle')}
                    error={errors.receipt_signer_title?.message}
                    {...register('receipt_signer_title')}
                  />
                </div>

                <div className="space-y-3 pt-1">
                  <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-neutral-400 px-3.5 py-3 text-xs font-semibold transition-colors hover:border-[#f94e06] hover:bg-[#f94e06]/5">
                    <UploadCloud className="h-4 w-4 text-[#f94e06]" />
                    <span>{t('admin.receiptSignatureUpload')}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={handleSignatureUpload}
                    />
                  </label>

                  {signatureUrl && (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-black/10 bg-neutral-50 p-3 dark:border-white/10 dark:bg-white/5">
                      <img
                        src={signatureUrl}
                        alt={t('admin.receiptBrandingTitle')}
                        className="h-14 max-w-44 object-contain"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setSignatureUrl(null)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {t('admin.receiptSignatureRemove')}
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            </div>

            <Card className="flex flex-wrap items-center justify-between gap-3 py-4">
              <p className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
                {t('admin.settingsSaveHint')}
              </p>
              <Button type="submit" loading={updateSettings.isPending}>
                {t('common.save')}
              </Button>
            </Card>
          </form>
        )}

        {/* 2. Préférences & Sécurité (grille 2 colonnes) */}
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          <Card className="space-y-4 lg:col-span-4">
            <div className="flex items-center gap-2.5 border-b border-black/8 pb-3 dark:border-white/10">
              <Coins className="h-5 w-5 text-[#f94e06]" />
              <h2 className="text-base font-extrabold">{t('auth.currency')}</h2>
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-300">
              {t('admin.settingsCurrencyHint')}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(['XOF', 'EUR', 'USD', 'CAD'] as CurrencyCode[]).map((cur) => (
                <Button
                  key={cur}
                  type="button"
                  size="sm"
                  variant={currency === cur ? 'secondary' : 'outline'}
                  onClick={() => setCurrency(cur)}
                >
                  {cur}
                </Button>
              ))}
            </div>
          </Card>

          <Card className="space-y-5 lg:col-span-8">
            <div className="flex items-center gap-2.5 border-b border-black/8 pb-3 dark:border-white/10">
              <KeyRound className="h-5 w-5 text-[#f94e06]" />
              <h2 className="text-base font-extrabold">{t('admin.passwordsTitle')}</h2>
            </div>

            <form onSubmit={pwdForm.handleSubmit(onSaveMyPassword)} className="space-y-3">
              <h3 className="text-sm font-bold">{t('admin.myPasswordTitle')}</h3>
              <Input
                type="password"
                passwordToggle
                label={t('admin.currentPassword')}
                error={pwdForm.formState.errors.current_password?.message}
                {...pwdForm.register('current_password')}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  type="password"
                  passwordToggle
                  label={t('admin.newPassword')}
                  error={pwdForm.formState.errors.new_password?.message}
                  {...pwdForm.register('new_password')}
                />
                <Input
                  type="password"
                  passwordToggle
                  label={t('admin.confirmPassword')}
                  error={pwdForm.formState.errors.confirm_password?.message}
                  {...pwdForm.register('confirm_password')}
                />
              </div>
              <Button
                type="submit"
                size="sm"
                variant="secondary"
                loading={pwdForm.formState.isSubmitting}
              >
                {t('admin.updatePasswordBtn')}
              </Button>
            </form>

            <form
              onSubmit={onResetUserPassword}
              className="space-y-3 border-t border-black/10 pt-4 dark:border-white/10"
            >
              <h3 className="text-sm font-bold">{t('admin.userPasswordTitle')}</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="admin-reset-pwd-user" className="block text-sm font-medium">
                    {t('admin.selectUser')}
                  </label>
                  <select
                    id="admin-reset-pwd-user"
                    aria-label={t('admin.selectUser')}
                    value={selectedUserId ?? ''}
                    disabled={users.length === 0}
                    onChange={(e) => setSelectedUserId(Number(e.target.value))}
                    className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm disabled:opacity-60 dark:border-neutral-700 dark:bg-[#0c120e]"
                  >
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.pseudonym} ({u.role})
                      </option>
                    ))}
                  </select>
                </div>
                <Input
                  type="password"
                  passwordToggle
                  label={t('admin.newPassword')}
                  value={userNewPwd}
                  onChange={(e) => setUserNewPwd(e.target.value)}
                  minLength={8}
                  required
                />
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={!selectedUserId}
                loading={resetUserPassword.isPending}
              >
                {t('admin.resetUserPasswordBtn')}
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
