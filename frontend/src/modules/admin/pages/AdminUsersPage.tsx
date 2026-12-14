import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { ConfirmDialog } from '../../../components/shared/ConfirmDialog';
import { ContactGuardNotice } from '../../../components/shared/ContactGuardNotice';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { CardSkeleton } from '../../../components/ui/Skeleton';
import {
  matchesSearch,
  searchKeywordsForRole,
  searchKeywordsForStatus,
} from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import type { PublicUser, UserRole } from '../../../types/domain';
import { useAdminUsers, useUpdateUserMutation } from '../api/useAdminQueries';

type RoleFilter = 'all' | UserRole;

const ROLE_I18N: Record<UserRole, string> = {
  client: 'admin.roleClient',
  intervenant: 'admin.roleIntervenant',
  responsable: 'admin.roleResponsable',
  admin: 'admin.roleAdmin',
};

export function AdminUsersPage() {
  const { t } = useTranslation();
  const currentUser = useAppStore((s) => s.currentUser);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const showToast = useAppStore((s) => s.showToast);

  const { data: users = [], isLoading, isError, refetch } = useAdminUsers();
  const updateUser = useUpdateUserMutation();

  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [pendingUserId, setPendingUserId] = useState<number | null>(null);
  const [userToToggleRestrict, setUserToToggleRestrict] = useState<PublicUser | null>(null);

  const filteredUsers = users.filter((u) => {
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    const matchesQuery = matchesSearch(
      searchQuery,
      u.pseudonym,
      u.role,
      t(ROLE_I18N[u.role]),
      searchKeywordsForRole(u.role),
      u.verification_status,
      searchKeywordsForStatus(u.verification_status),
      u.id,
      u.is_restricted ? 'restreint restricted suspendu suspended' : ''
    );
    return matchesRole && matchesQuery;
  });

  const roles: UserRole[] = ['client', 'intervenant', 'responsable', 'admin'];

  const handleRoleChange = async (userId: number, role: UserRole) => {
    setPendingUserId(userId);
    try {
      await updateUser.mutateAsync({ userId, role });
      showToast(t('admin.userUpdated'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('admin.saveError'), 'error');
    } finally {
      setPendingUserId(null);
    }
  };

  const handleConfirmRestrictToggle = async () => {
    if (!userToToggleRestrict) return;
    setPendingUserId(userToToggleRestrict.id);
    try {
      await updateUser.mutateAsync({
        userId: userToToggleRestrict.id,
        is_restricted: !userToToggleRestrict.is_restricted,
      });
      setUserToToggleRestrict(null);
      showToast(t('admin.userUpdated'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('admin.saveError'), 'error');
    } finally {
      setPendingUserId(null);
    }
  };

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold">{t('admin.usersTitle')}</h1>

          <div className="flex items-center gap-2">
            <label htmlFor="users-role-filter" className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
              {t('admin.filterByRole')}
            </label>
            <select
              id="users-role-filter"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
              className="rounded-xl border border-black/15 bg-white px-3 py-1.5 text-xs font-semibold dark:border-white/15 dark:bg-[#0c120e]"
            >
              <option value="all">{t('admin.allRoles')}</option>
              {roles.map((r) => (
                <option key={r} value={r}>
                  {t(ROLE_I18N[r])}
                </option>
              ))}
            </select>
          </div>
        </div>

        <ContactGuardNotice message={t('admin.noPiiAdmin')} />

        <div className="space-y-3">
          {isLoading ? (
            <div className="space-y-3" aria-label={t('admin.loadingUsers')}>
              <CardSkeleton />
              <CardSkeleton />
            </div>
          ) : isError ? (
            <Card className="flex flex-wrap items-center justify-between gap-3 border-red-200 dark:border-red-900/50">
              <p className="text-sm font-medium text-red-700 dark:text-red-300">
                {t('admin.loadUsersError')}
              </p>
              <Button size="sm" variant="outline" onClick={() => void refetch()}>
                {t('common.retry')}
              </Button>
            </Card>
          ) : filteredUsers.length === 0 ? (
            <Card className="text-center text-sm text-neutral-600 dark:text-neutral-300">
              {t('common.noResults')}
            </Card>
          ) : (
            filteredUsers.map((u) => {
              const isSelf = currentUser?.id === u.id;
              const isRowBusy = updateUser.isPending && pendingUserId === u.id;
              return (
                <Card key={u.id} className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">{u.pseudonym}</span>
                      <Badge tone={u.is_restricted ? 'danger' : 'neutral'}>
                        {t(ROLE_I18N[u.role])}
                      </Badge>
                      {isSelf && <Badge tone="accent">{t('admin.selfAccountBadge')}</Badge>}
                      {u.is_restricted && <Badge tone="danger">{t('extra.restrictedBadge')}</Badge>}
                      {!u.is_restricted && u.role === 'intervenant' && u.verification_status !== 'approved' && (
                        <Badge tone={u.verification_status === 'pending' ? 'warning' : 'danger'}>
                          {u.verification_status === 'pending'
                            ? t('admin.statusPending')
                            : t('admin.statusRejected')}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-neutral-500">
                      ID #{u.id} · ★ {u.rating_average.toFixed(1)} ·{' '}
                      {t('admin.missionsCount', { count: u.completed_missions_count ?? 0 })}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`${t('admin.changeRole')} ${u.pseudonym}`}
                      value={u.role}
                      disabled={isSelf || isRowBusy || updateUser.isPending}
                      title={isSelf ? t('admin.selfGuardHint') : undefined}
                      onChange={(e) => void handleRoleChange(u.id, e.target.value as UserRole)}
                      className="rounded-xl border border-black/15 bg-white px-2.5 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/15 dark:bg-[#0c120e]"
                    >
                      {roles.map((r) => (
                        <option key={r} value={r}>
                          {t(ROLE_I18N[r])}
                        </option>
                      ))}
                    </select>

                    {!isSelf && (
                      <Button
                        size="sm"
                        variant={u.is_restricted ? 'outline' : 'danger'}
                        loading={isRowBusy}
                        disabled={updateUser.isPending}
                        onClick={() => setUserToToggleRestrict(u)}
                      >
                        {u.is_restricted ? t('admin.liftRestriction') : t('admin.restrict')}
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })
          )}
        </div>
      </div>

      <ConfirmDialog
        open={userToToggleRestrict !== null}
        onCancel={() => {
          if (!updateUser.isPending) setUserToToggleRestrict(null);
        }}
        onConfirm={() => void handleConfirmRestrictToggle()}
        title={
          userToToggleRestrict?.is_restricted
            ? t('admin.reactivateUserTitle')
            : t('admin.suspendUserTitle')
        }
        description={
          userToToggleRestrict?.is_restricted
            ? t('admin.reactivateUserDesc')
            : t('admin.suspendUserDesc')
        }
        confirmLabel={
          userToToggleRestrict?.is_restricted
            ? t('admin.confirmReactivate')
            : t('admin.confirmSuspend')
        }
        danger={!userToToggleRestrict?.is_restricted}
        loading={updateUser.isPending && pendingUserId === userToToggleRestrict?.id}
      />
    </AppShell>
  );
}
