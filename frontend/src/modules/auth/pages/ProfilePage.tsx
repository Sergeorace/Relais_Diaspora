import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Download, KeyRound, LogOut, ShieldAlert, Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { ConfirmDialog } from '../../../components/shared/ConfirmDialog';
import { useAppStore } from '../../../lib/store';
import { triggerBlobDownload } from '../../../lib/receiptExport';
import { usePushNotifications } from '../../../hooks/usePushNotifications';
import { useLogoutMutation, usePrivacyActions } from '../api/useAuthQueries';
import type { CurrencyCode } from '../../../types/domain';

export function ProfilePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAppStore((s) => s.currentUser);
  const currency = useAppStore((s) => s.currency);
  const setCurrency = useAppStore((s) => s.setCurrency);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const showToast = useAppStore((s) => s.showToast);

  const { pushEnabled, subscribing, subscribe } = usePushNotifications();
  const logoutMutation = useLogoutMutation();
  const { exportData, anonymizeAccount, changePassword } = usePrivacyActions();
  const [confirmAnonymize, setConfirmAnonymize] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');

  const handleExport = async () => {
    try {
      const data = await exportData.mutateAsync();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      triggerBlobDownload(blob, `relais-diaspora-export-${user?.id ?? 'me'}.json`);
      showToast(t('auth.privacyExport'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  const handleAnonymize = async () => {
    try {
      await anonymizeAccount.mutateAsync();
      setConfirmAnonymize(false);
      showToast(t('auth.anonymizeDone'), 'success');
      navigate('/login');
    } catch (err) {
      setConfirmAnonymize(false);
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  const handleLogout = async () => {
    await logoutMutation.mutateAsync();
    navigate('/login');
  };

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold">{t('auth.profileTitle')}</h1>
          <Button variant="outline" size="sm" onClick={() => void handleLogout()}>
            <LogOut className="h-4 w-4" />
            {t('auth.logout')}
          </Button>
        </div>

        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f94e06] text-lg font-black text-white">
              {(user?.pseudonym ?? 'A')[0]}
            </span>
            <div>
              <p className="text-lg font-bold">{user?.pseudonym ?? 'Akouvi D.'}</p>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 capitalize">
                {user?.role ?? 'client'} ·{' '}
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Star className="h-3.5 w-3.5 fill-[#f94e06] text-[#f94e06]" />
                  {user?.rating_average?.toFixed(1) ?? '5.0'}
                </span>
              </p>
            </div>
          </div>
          <Badge tone={user?.verification_status === 'approved' ? 'success' : 'warning'}>
            {user?.verification_status === 'approved'
              ? t('extra.verifiedBadge')
              : t('extra.pendingBadge')}
          </Badge>
        </Card>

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

          <Card className="space-y-4">
            <div className="flex items-start gap-3">
              <Bell className="mt-0.5 h-5 w-5 text-[#f94e06]" />
              <div>
                <h2 className="font-bold">{t('auth.pushTitle')}</h2>
                <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                  {t('auth.pushDesc')}
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant={pushEnabled ? 'outline' : 'primary'}
              disabled={pushEnabled}
              loading={subscribing}
              onClick={() => void subscribe()}
            >
              {pushEnabled ? t('auth.pushEnabled') : t('auth.enablePush')}
            </Button>

            <div className="flex flex-wrap gap-2 border-t border-black/10 pt-4 dark:border-white/10">
              <Button
                type="button"
                size="sm"
                variant="outline"
                loading={exportData.isPending}
                onClick={() => void handleExport()}
              >
                <Download className="h-4 w-4" />
                {t('auth.privacyExport')}
              </Button>

              <Button
                type="button"
                size="sm"
                variant="danger"
                onClick={() => setConfirmAnonymize(true)}
              >
                <ShieldAlert className="h-4 w-4" />
                {t('auth.privacyAnonymize')}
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

      <ConfirmDialog
        open={confirmAnonymize}
        title={t('auth.privacyAnonymize')}
        description={t('auth.anonymizeConfirmDesc')}
        confirmLabel={t('auth.privacyAnonymize')}
        danger
        loading={anonymizeAccount.isPending}
        onCancel={() => setConfirmAnonymize(false)}
        onConfirm={() => void handleAnonymize()}
      />
    </AppShell>
  );
}
