import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, PenTool, Trash2, UploadCloud } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Button } from '../../../components/ui/Button';
import { compressAndStripExif } from '../../../lib/imageCompression';
import { useAppStore } from '../../../lib/store';
import { apiRequest } from '../../../services/api';
import {
  passwordChangeSchema,
  platformSettingsSchema,
  type PasswordChangeValues,
  type PlatformSettingsValues,
} from '../schemas/adminSchemas';
import {
  useAdminResetUserPasswordMutation,
  useAdminSettings,
  useAdminUsers,
  useUpdateSettingsMutation,
} from '../api/useAdminQueries';

export function AdminSettingsPage() {
  const { t } = useTranslation();
  const showToast = useAppStore((s) => s.showToast);

  const { data: settings } = useAdminSettings();
  const { data: users = [] } = useAdminUsers();
  const updateSettings = useUpdateSettingsMutation();
  const resetUserPassword = useAdminResetUserPasswordMutation();

  const [signatureUrl, setSignatureUrl] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<number>(1);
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
        commission_percent: settings.commission_percent,
        receipt_signer_name: settings.receipt_signer_name ?? 'Amélé Rolande GOLI',
        receipt_signer_title: settings.receipt_signer_title ?? 'Direction · diaspo',
      });
      setSignatureUrl(settings.receipt_signature_data_url ?? null);
    }
  }, [settings, reset]);

  useEffect(() => {
    if (users.length > 0 && !users.some((u) => u.id === selectedUserId)) {
      setSelectedUserId(users[0].id);
    }
  }, [users, selectedUserId]);

  const handleSignatureUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressAndStripExif(file);
      setSignatureUrl(compressed.previewUrl);
      showToast(t('common.save'), 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  const onSaveSettings = async (values: PlatformSettingsValues) => {
    await updateSettings.mutateAsync({
      ...values,
      receipt_signature_data_url: signatureUrl,
    });
    showToast(t('common.save'), 'success');
  };

  const onSaveMyPassword = async (values: PasswordChangeValues) => {
    try {
      const res = await apiRequest<{ message: string }>('/auth/password', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      pwdForm.reset();
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  const onResetUserPassword = async (e: React.FormEvent) => {
    e.preventDefault();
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
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="text-2xl font-extrabold">{t('admin.settingsTitle')}</h1>

        {/* 1. Paramètres plateforme & reçus (signature + nom) */}
        <form onSubmit={handleSubmit(onSaveSettings)} className="space-y-6">
          <Card className="space-y-4">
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
          </Card>

          <Card className="space-y-4">
            <div className="flex items-center gap-2">
              <PenTool className="h-5 w-5 text-[#f94e06]" />
              <h2 className="text-base font-extrabold">{t('admin.receiptBrandingTitle')}</h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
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

            <div className="space-y-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-neutral-400 px-3.5 py-2.5 text-xs font-semibold hover:border-[#f94e06]">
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
                    className="h-14 max-w-48 object-contain"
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

            <Button type="submit" className="w-full" loading={updateSettings.isPending}>
              {t('common.save')}
            </Button>
          </Card>
        </form>

        {/* 2. Sécurité et gestion des mots de passe */}
        <Card className="space-y-5">
          <div className="flex items-center gap-2">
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
            <Button type="submit" size="sm" variant="secondary">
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
                <label className="block text-sm font-medium">{t('admin.selectUser')}</label>
                <select
                  aria-label={t('admin.selectUser')}
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(Number(e.target.value))}
                  className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm dark:border-neutral-700 dark:bg-[#0c120e]"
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
                label={t('admin.newPassword')}
                value={userNewPwd}
                onChange={(e) => setUserNewPwd(e.target.value)}
                minLength={8}
                required
              />
            </div>
            <Button type="submit" size="sm" loading={resetUserPassword.isPending}>
              {t('admin.resetUserPasswordBtn')}
            </Button>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
