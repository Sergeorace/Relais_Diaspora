import React from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Bell, KeyRound, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { useAppStore } from '../../../lib/store';
import { usePushNotifications } from '../../../hooks/usePushNotifications';
import { ApiError } from '../../../services/api';
import { usePrivacyActions } from '../api/useAuthQueries';
import { passwordChangeSchema, type PasswordChangeValues } from '../schemas/authSchemas';
import type { CurrencyCode } from '../../../types/domain';

/**
 * Dedicated account settings page (/settings) for client, provider and moderator accounts:
 * language, currency, theme, Web Push notifications, and password change.
 */
export function UserSettingsPage() {
  const { t } = useTranslation();
  const currency = useAppStore((s) => s.currency);
  const setCurrency = useAppStore((s) => s.setCurrency);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const showToast = useAppStore((s) => s.showToast);

  const { pushEnabled, subscribing, subscribe } = usePushNotifications();
  const { changePassword } = usePrivacyActions();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PasswordChangeValues>({
    resolver: zodResolver(passwordChangeSchema),
    defaultValues: {
      current_password: '',
      new_password: '',
      confirm_password: '',
    },
  });

  const onSubmitPassword = async (values: PasswordChangeValues) => {
    try {
      const res = await changePassword.mutateAsync({
        current_password: values.current_password,
        new_password: values.new_password,
      });
      reset();
      showToast(res.message, 'success');
    } catch (err) {
      const message =
        err instanceof ApiError && err.status === 404
          ? t('auth.passwordUnavailableApi')
          : err instanceof Error
            ? err.message
            : t('common.retry');
      showToast(message, 'error');
    }
  };

  const handleEnablePush = async () => {
    const ok = await subscribe();
    showToast(ok ? t('auth.pushEnabled') : t('common.retry'), ok ? 'success' : 'warning');
  };

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">{t('nav.settings')}</h1>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
              {t('auth.settingsSubtitle')}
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

        <div className="grid gap-4 md:grid-cols-2">
          <Card className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-semibold">{t('auth.language')}</label>
              <div className="flex gap-2">
                {(['fr', 'en'] as const).map((lng) => (
                  <Button
                    key={lng}
                    type="button"
                    size="sm"
                    variant={language === lng ? 'secondary' : 'outline'}
                    onClick={() => setLanguage(lng)}
                  >
                    {lng === 'fr' ? t('common.french') : t('common.english')}
                  </Button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold">{t('auth.currency')}</label>
              <div className="flex flex-wrap gap-2">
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
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold">{t('auth.theme')}</label>
              <Button type="button" size="sm" variant="outline" onClick={toggleTheme}>
                {theme === 'light' ? t('common.darkMode') : t('common.lightMode')}
              </Button>
            </div>
          </Card>

          <Card className="flex flex-col justify-between space-y-4">
            <div className="flex items-start gap-3">
              <Bell className="mt-0.5 h-5 w-5 text-[#f94e06]" />
              <div>
                <h2 className="font-bold">{t('auth.pushTitle')}</h2>
                <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                  {t('auth.pushDesc')}
                </p>
              </div>
            </div>

            <div>
              <Button
                type="button"
                variant={pushEnabled ? 'outline' : 'primary'}
                disabled={pushEnabled}
                loading={subscribing}
                onClick={() => void handleEnablePush()}
              >
                {pushEnabled ? t('auth.pushEnabled') : t('auth.enablePush')}
              </Button>
            </div>
          </Card>
        </div>

        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[#f94e06]" />
            <h2 className="font-bold">{t('admin.myPasswordTitle')}</h2>
          </div>
          <form onSubmit={handleSubmit(onSubmitPassword)} className="space-y-4">
            <div className="grid gap-3 md:grid-cols-3">
              <Input
                type="password"
                passwordToggle
                label={t('admin.currentPassword')}
                error={errors.current_password?.message}
                {...register('current_password')}
              />
              <Input
                type="password"
                passwordToggle
                label={t('admin.newPassword')}
                hint={t('auth.passwordRuleHint')}
                error={errors.new_password?.message}
                {...register('new_password')}
              />
              <Input
                type="password"
                passwordToggle
                label={t('admin.confirmPassword')}
                error={errors.confirm_password?.message}
                {...register('confirm_password')}
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" variant="secondary" loading={changePassword.isPending}>
                {t('admin.updatePasswordBtn')}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
