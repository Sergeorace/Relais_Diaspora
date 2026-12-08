import React from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { ContactGuardNotice } from '../../../components/shared/ContactGuardNotice';
import { matchesSearch } from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import { useAdminUsers, useUpdateUserMutation } from '../api/useAdminQueries';
import type { UserRole } from '../../../types/domain';

export function AdminUsersPage() {
  const { t } = useTranslation();
  const searchQuery = useAppStore((s) => s.searchQuery);
  const { data: users = [] } = useAdminUsers();
  const updateUser = useUpdateUserMutation();

  const filteredUsers = users.filter((u) =>
    matchesSearch(
      searchQuery,
      u.pseudonym,
      u.role,
      u.id,
      u.is_restricted ? 'restreint restricted' : ''
    )
  );

  const roles: UserRole[] = ['client', 'intervenant', 'responsable', 'admin'];

  return (
    <AppShell>
      <div className="space-y-5">
        <h1 className="text-2xl font-extrabold">{t('admin.usersTitle')}</h1>
        <ContactGuardNotice message={t('admin.noPiiAdmin')} />

        <div className="space-y-3">
          {filteredUsers.length === 0 ? (
            <Card className="text-center text-sm text-neutral-600">{t('common.noResults')}</Card>
          ) : (
            filteredUsers.map((u) => (
              <Card key={u.id} className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{u.pseudonym}</span>
                    <Badge tone={u.is_restricted ? 'danger' : 'neutral'}>{u.role}</Badge>
                    {u.is_restricted && <Badge tone="danger">{t('extra.restrictedBadge')}</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-neutral-500">
                    ID #{u.id} · ★ {u.rating_average.toFixed(1)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`${t('admin.changeRole')} ${u.pseudonym}`}
                    value={u.role}
                    onChange={(e) =>
                      void updateUser.mutateAsync({
                        userId: u.id,
                        role: e.target.value as UserRole,
                      })
                    }
                    className="rounded-xl border border-black/15 bg-white px-2.5 py-1.5 text-xs font-semibold dark:border-white/15 dark:bg-[#0c120e]"
                  >
                    {roles.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>

                  {u.is_restricted && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void updateUser.mutateAsync({ userId: u.id, is_restricted: false })
                      }
                    >
                      {t('admin.liftRestriction')}
                    </Button>
                  )}
                </div>
              </Card>
            ))
          )}
        </div>
      </div>
    </AppShell>
  );
}
