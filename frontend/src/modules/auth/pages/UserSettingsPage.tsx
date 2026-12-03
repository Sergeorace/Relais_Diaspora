import React, { useState } from 'react';
import { Bell, KeyRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { useAppStore } from '../../../lib/store';
import { usePushNotifications } from '../../../hooks/usePushNotifications';
import { usePrivacyActions } from '../api/useAuthQueries';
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
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');

  return (
    <AppShell>
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold">{t('nav.settings')}</h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
            {t('auth.settingsSubtitle')}
          </p>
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
                onClick={() => void subscribe()}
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
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void changePassword
                .mutateAsync({ current_password: currentPwd, new_password: newPwd })
                .then((res) => {
                  setCurrentPwd('');
                  setNewPwd('');
                  showToast(res.message, 'success');
                })
                .catch((err: unknown) => {
                  showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
                });
            }}
            className="grid gap-3 sm:grid-cols-3 sm:items-end"
          >
            <Input
              type="password"
              label={t('admin.currentPassword')}
              value={currentPwd}
              onChange={(e) => setCurrentPwd(e.target.value)}
              minLength={6}
              required
            />
            <Input
              type="password"
              label={t('admin.newPassword')}
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              minLength={8}
              required
            />
            <Button type="submit" variant="secondary" loading={changePassword.isPending}>
              {t('admin.updatePasswordBtn')}
            </Button>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
