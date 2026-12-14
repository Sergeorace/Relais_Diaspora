import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import type { PublicUser } from '../../types/domain';

export function isProviderApproved(user: PublicUser | null | undefined): boolean {
  if (!user) return false;
  if (user.is_restricted || user.verification_status === 'restricted') return false;
  if (user.role === 'intervenant') {
    return user.verification_status === 'approved';
  }
  return true;
}

export function ProviderVerificationBanner({
  user,
  showProfileLink = true,
}: {
  user: PublicUser | null | undefined;
  showProfileLink?: boolean;
}) {
  const { t } = useTranslation();

  if (!user || user.role !== 'intervenant') {
    return null;
  }

  if (user.is_restricted || user.verification_status === 'restricted') {
    return (
      <Card
        role="status"
        className="border-red-300 bg-red-50/70 text-xs font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/30 dark:text-red-200"
      >
        {t('offers.restrictedWarning')}
      </Card>
    );
  }

  if (user.verification_status === 'rejected') {
    return (
      <Card
        role="status"
        className="flex flex-wrap items-center justify-between gap-3 border-red-300 bg-red-50/70 text-xs font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/30 dark:text-red-200"
      >
        <span>{t('offers.rejectedVerificationWarning')}</span>
        {showProfileLink && (
          <Link to="/profile">
            <Button size="sm" variant="outline">
              {t('offers.goToKycProfile')}
            </Button>
          </Link>
        )}
      </Card>
    );
  }

  if (user.verification_status === 'pending') {
    return (
      <Card
        role="status"
        className="flex flex-wrap items-center justify-between gap-3 border-amber-300 bg-amber-50/70 text-xs font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
      >
        <span>
          {user.id_document_uploaded
            ? t('offers.pendingVerificationWarning')
            : t('offers.missingKycWarning')}
        </span>
        {showProfileLink && (
          <Link to="/profile">
            <Button size="sm" variant="outline">
              {user.id_document_uploaded ? t('nav.profile') : t('offers.goToKycProfile')}
            </Button>
          </Link>
        )}
      </Card>
    );
  }

  return null;
}
