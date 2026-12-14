import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Download, LogOut, Settings, ShieldAlert, ShieldCheck, Star, UploadCloud } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/shared/ConfirmDialog';
import { compressAndStripExif } from '../../../lib/imageCompression';
import { useAppStore } from '../../../lib/store';
import { downloadPersonalDataPdf } from '../../../lib/receiptExport';
import {
  useKycUploadMutation,
  useLogoutMutation,
  usePrivacyActions,
} from '../api/useAuthQueries';

/**
 * Dedicated profile identity and data-privacy page (/profile).
 * Account preferences (language, currency, theme, push, password) live on /settings.
 */
export function ProfilePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAppStore((s) => s.currentUser);
  const showToast = useAppStore((s) => s.showToast);

  const logoutMutation = useLogoutMutation();
  const kycMutation = useKycUploadMutation();
  const { exportData, anonymizeAccount } = usePrivacyActions();
  const [confirmAnonymize, setConfirmAnonymize] = useState(false);

  const settingsPath = user?.role === 'admin' ? '/admin/settings' : '/settings';

  const handleKycUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const compressed = await compressAndStripExif(file);
      await kycMutation.mutateAsync({
        documentPreview: compressed.previewUrl,
        fileName: compressed.file.name,
      });
      showToast(t('auth.kycSubmittedSuccess'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  const handleExport = async () => {
    try {
      const data = await exportData.mutateAsync();
      downloadPersonalDataPdf(data, user?.id ?? 'me');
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
    try {
      await logoutMutation.mutateAsync();
    } finally {
      navigate('/login');
    }
  };

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">{t('auth.profileTitle')}</h1>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
              {t('auth.profileSubtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={settingsPath}
              className="inline-flex items-center gap-2 rounded-full border border-black/15 bg-white px-4 py-2 text-xs font-bold text-[#0b0b0b] transition-colors hover:bg-neutral-50 dark:border-white/15 dark:bg-[#151e18] dark:text-white dark:hover:bg-white/10"
            >
              <Settings className="h-4 w-4" />
              {t('auth.openSettings')}
            </Link>
            <Button variant="outline" size="sm" onClick={() => void handleLogout()}>
              <LogOut className="h-4 w-4" />
              {t('auth.logout')}
            </Button>
          </div>
        </div>

        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f94e06] text-lg font-black text-white">
                {(user?.pseudonym ?? 'A')[0]}
              </span>
              <div>
                <p className="text-lg font-bold">{user?.pseudonym ?? '—'}</p>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  <span className="capitalize">{user?.role ?? 'client'}</span> ·{' '}
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Star className="h-3.5 w-3.5 fill-[#f94e06] text-[#f94e06]" />
                    {user?.rating_average?.toFixed(1) ?? '5.0'}
                  </span>{' '}
                  ·{' '}
                  {t('auth.missionsCompletedCount', { count: user?.completed_missions_count ?? 0 })}
                </p>
              </div>
            </div>
            <Badge
              tone={
                user?.verification_status === 'approved'
                  ? 'success'
                  : user?.verification_status === 'rejected' ||
                      user?.verification_status === 'restricted'
                    ? 'danger'
                    : 'warning'
              }
            >
              {user?.verification_status === 'approved'
                ? t('extra.verifiedBadge')
                : user?.verification_status === 'restricted'
                  ? t('extra.restrictedBadge')
                  : user?.verification_status === 'rejected'
                    ? user.pseudonym.startsWith('Anonyme')
                      ? t('auth.anonymizedBadge')
                      : t('admin.statusRejected')
                    : t('extra.pendingBadge')}
            </Badge>
          </div>
          <p className="border-t border-black/10 pt-3 text-xs text-neutral-600 dark:border-white/10 dark:text-neutral-400">
            {t('auth.publicIdentityHint')}
          </p>
        </Card>

        {user?.role === 'intervenant' && (
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold">{t('auth.kycSectionTitle')}</h2>
              <Badge tone={user.id_document_uploaded ? 'success' : 'warning'}>
                {user.id_document_uploaded ? t('admin.docUploaded') : t('admin.docMissing')}
              </Badge>
            </div>

            <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
              {user.is_restricted || user.verification_status === 'restricted'
                ? t('auth.kycStatusRestricted')
                : user.verification_status === 'approved'
                  ? t('auth.kycStatusApproved')
                  : user.verification_status === 'rejected'
                    ? t('auth.kycStatusRejected')
                    : user.id_document_uploaded
                      ? t('auth.kycStatusPendingUploaded')
                      : t('auth.kycStatusPendingMissing')}
            </p>

            {user.verification_status !== 'approved' && !user.is_restricted && (
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-black/20 px-3.5 py-2 text-xs font-semibold hover:border-[#f94e06] dark:border-white/20">
                  <UploadCloud className="h-4 w-4 text-[#f94e06]" />
                  <span>
                    {user.id_document_uploaded ? t('auth.kycResubmit') : t('auth.kycUpload')}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={kycMutation.isPending}
                    className="sr-only"
                    onChange={(e) => void handleKycUpload(e)}
                  />
                </label>
                {user.id_document_uploaded && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    {t('admin.docUploaded')}
                  </span>
                )}
              </div>
            )}
          </Card>
        )}

        {/* Dedicated bottom card for privacy & personal data (separate from everyday preferences) */}
        <Card className="space-y-4 border border-black/12 dark:border-white/12">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-neutral-700 dark:text-neutral-300" />
            <div>
              <h2 className="font-bold">{t('auth.privacyTitle')}</h2>
              <p className="mt-1 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                {t('auth.privacyDesc')}
              </p>
            </div>
          </div>

          <div className="grid gap-3 border-t border-black/10 pt-4 sm:grid-cols-2 dark:border-white/10">
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-black/10 bg-neutral-50/70 p-3.5 dark:border-white/10 dark:bg-white/5">
              <div>
                <p className="text-xs font-bold text-[#0b0b0b] dark:text-white">
                  {t('auth.privacyExportTitle')}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                  {t('auth.privacyExportDesc')}
                </p>
              </div>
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
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-xl border border-red-200/80 bg-red-50/50 p-3.5 dark:border-red-900/50 dark:bg-red-950/20">
              <div>
                <p className="text-xs font-bold text-red-900 dark:text-red-200">
                  {t('auth.privacyAnonymizeTitle')}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-red-800/80 dark:text-red-300/80">
                  {t('auth.privacyAnonymizeDesc')}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950/40"
                onClick={() => setConfirmAnonymize(true)}
              >
                <ShieldAlert className="h-4 w-4" />
                {t('auth.privacyAnonymize')}
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmAnonymize}
        title={t('auth.privacyAnonymize')}
        description={t('auth.anonymizeConfirmDesc')}
        confirmLabel={t('auth.privacyAnonymize')}
        danger
        loading={anonymizeAccount.isPending}
        onCancel={() => {
          if (!anonymizeAccount.isPending) setConfirmAnonymize(false);
        }}
        onConfirm={() => void handleAnonymize()}
      />
    </AppShell>
  );
}
