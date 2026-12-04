import React from 'react';
import { Check, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { matchesSearch } from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import { useAdminUsers, useUpdateUserMutation } from '../api/useAdminQueries';

export function AdminProvidersPage() {
  const { t } = useTranslation();
  const searchQuery = useAppStore((s) => s.searchQuery);
  const { data: users = [] } = useAdminUsers();
  const updateUser = useUpdateUserMutation();

  const providers = users.filter(
    (u) =>
      u.role === 'intervenant' &&
      matchesSearch(searchQuery, u.pseudonym, u.verification_status, u.id)
  );

  return (
    <AppShell>
      <div className="space-y-5">
        <h1 className="text-2xl font-extrabold">{t('nav.providers')}</h1>

        <div className="space-y-3">
          {providers.length === 0 ? (
            <Card className="text-center text-sm text-neutral-600">{t('common.noResults')}</Card>
          ) : (
            providers.map((p) => (
              <Card key={p.id} className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{p.pseudonym}</span>
                    <Badge
                      tone={
                        p.verification_status === 'approved'
                          ? 'success'
                          : p.verification_status === 'pending'
                            ? 'warning'
                            : 'danger'
                      }
                    >
                      {p.verification_status}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
                    {p.completed_missions_count ?? 0} missions · ★ {p.rating_average.toFixed(1)}
                  </p>
                </div>

                {p.verification_status === 'pending' && (
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      loading={updateUser.isPending}
                      onClick={() =>
                        void updateUser.mutateAsync({
                          userId: p.id,
                          verification_status: 'approved',
                        })
                      }
                    >
                      <Check className="h-4 w-4" />
                      {t('admin.approve')}
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() =>
                        void updateUser.mutateAsync({
                          userId: p.id,
                          verification_status: 'rejected',
                        })
                      }
                    >
                      <X className="h-4 w-4" />
                      {t('admin.reject')}
                    </Button>
                  </div>
                )}
              </Card>
            ))
          )}
        </div>
      </div>
    </AppShell>
  );
}
