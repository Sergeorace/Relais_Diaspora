import React, { useState } from 'react';
import { Check, Eye, Pencil, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { ConfirmDialog } from '../../../components/shared/ConfirmDialog';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Modal } from '../../../components/ui/Modal';
import { CardSkeleton } from '../../../components/ui/Skeleton';
import { matchesSearch, searchKeywordsForStatus } from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import type { PublicUser, UserRole, VerificationStatus } from '../../../types/domain';
import { useAdminUsers, useUpdateUserMutation } from '../api/useAdminQueries';

type StatusFilter = 'all' | VerificationStatus;

const STATUS_I18N: Record<VerificationStatus, string> = {
  pending: 'admin.statusPending',
  approved: 'admin.statusApproved',
  rejected: 'admin.statusRejected',
  restricted: 'admin.statusRestricted',
};

export function AdminProvidersPage() {
  const { t } = useTranslation();
  const searchQuery = useAppStore((s) => s.searchQuery);
  const showToast = useAppStore((s) => s.showToast);

  const { data: users = [], isLoading, isError, refetch } = useAdminUsers();
  const updateUser = useUpdateUserMutation();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedProvider, setSelectedProvider] = useState<PublicUser | null>(null);
  const [editingProvider, setEditingProvider] = useState<PublicUser | null>(null);
  const [providerToRestrict, setProviderToRestrict] = useState<PublicUser | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    id: number;
    kind: 'approved' | 'rejected' | 'restrict' | 'edit';
  } | null>(null);

  const [editRole, setEditRole] = useState<UserRole>('intervenant');
  const [editStatus, setEditStatus] = useState<VerificationStatus>('pending');

  const providers = users.filter((u) => {
    const isProvider = u.role === 'intervenant';

    const matches = matchesSearch(
      searchQuery,
      u.pseudonym,
      u.verification_status,
      t(STATUS_I18N[u.verification_status]),
      searchKeywordsForStatus(u.verification_status),
      u.is_restricted ? 'restreint restricted suspendu suspended' : '',
      u.id
    );

    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'restricted'
        ? u.verification_status === 'restricted' || u.is_restricted
        : u.verification_status === statusFilter);

    return isProvider && matches && matchesStatus;
  });

  const getStatusTone = (status: VerificationStatus) => {
    if (status === 'approved') return 'success';
    if (status === 'pending') return 'warning';
    return 'danger';
  };

  const openEditModal = (provider: PublicUser) => {
    updateUser.reset();
    setEditingProvider(provider);
    setEditRole(provider.role);
    setEditStatus(provider.verification_status);
  };

  const handleQuickDecision = async (providerId: number, status: 'approved' | 'rejected') => {
    setPendingAction({ id: providerId, kind: status });
    try {
      await updateUser.mutateAsync({
        userId: providerId,
        verification_status: status,
      });
      showToast(
        status === 'approved' ? t('admin.providerApproved') : t('admin.providerRejected'),
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    } finally {
      setPendingAction(null);
    }
  };

  const saveProviderChanges = async () => {
    if (!editingProvider) return;
    setPendingAction({ id: editingProvider.id, kind: 'edit' });
    try {
      await updateUser.mutateAsync({
        userId: editingProvider.id,
        role: editRole,
        verification_status: editStatus,
      });
      setEditingProvider(null);
      showToast(t('admin.providerUpdated'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('admin.saveError'), 'error');
    } finally {
      setPendingAction(null);
    }
  };

  const toggleProviderRestriction = async () => {
    if (!providerToRestrict) return;
    setPendingAction({ id: providerToRestrict.id, kind: 'restrict' });
    try {
      await updateUser.mutateAsync({
        userId: providerToRestrict.id,
        is_restricted: !providerToRestrict.is_restricted,
      });
      setProviderToRestrict(null);
      showToast(t('admin.providerUpdated'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('admin.saveError'), 'error');
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <AppShell>
      <div className="space-y-5">
        <h1 className="text-2xl font-extrabold">{t('nav.providers')}</h1>

        <Card>
          <label htmlFor="provider-status-filter" className="mb-2 block text-sm font-semibold">
            {t('admin.filterByStatus')}
          </label>

          <select
            id="provider-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="w-full max-w-xs rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-[#0c120e]"
          >
            <option value="all">{t('admin.allStatuses')}</option>
            <option value="pending">{t('admin.statusPending')}</option>
            <option value="approved">{t('admin.statusApproved')}</option>
            <option value="rejected">{t('admin.statusRejected')}</option>
            <option value="restricted">{t('admin.statusRestricted')}</option>
          </select>
        </Card>

        <div className="space-y-3">
          {isLoading ? (
            <div className="space-y-3" aria-label={t('admin.loadingProviders')}>
              <CardSkeleton />
              <CardSkeleton />
            </div>
          ) : isError ? (
            <Card className="flex flex-wrap items-center justify-between gap-3 border-red-200 dark:border-red-900/50">
              <p className="text-sm font-medium text-red-700 dark:text-red-300">
                {t('admin.loadProvidersError')}
              </p>
              <Button size="sm" variant="outline" onClick={() => void refetch()}>
                {t('common.retry')}
              </Button>
            </Card>
          ) : providers.length === 0 ? (
            <Card className="text-center text-sm text-neutral-600 dark:text-neutral-300">
              {t('common.noResults')}
            </Card>
          ) : (
            providers.map((p) => {
              const isRowBusy = updateUser.isPending && pendingAction?.id === p.id;
              return (
                <Card key={p.id} className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">{p.pseudonym}</span>

                      <Badge tone={getStatusTone(p.verification_status)}>
                        {t(STATUS_I18N[p.verification_status])}
                      </Badge>

                      {p.is_restricted && (
                        <Badge tone="danger">{t('admin.suspendedBadge')}</Badge>
                      )}
                    </div>

                    <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
                      {t('admin.missionsCount', { count: p.completed_missions_count ?? 0 })} · ★{' '}
                      {p.rating_average.toFixed(1)}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => setSelectedProvider(p)}>
                      <Eye className="h-4 w-4" />
                      {t('admin.viewDetails')}
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      disabled={updateUser.isPending}
                      onClick={() => openEditModal(p)}
                    >
                      <Pencil className="h-4 w-4" />
                      {t('admin.edit')}
                    </Button>

                    <Button
                      size="sm"
                      variant={p.is_restricted ? 'outline' : 'danger'}
                      loading={isRowBusy && pendingAction?.kind === 'restrict'}
                      disabled={updateUser.isPending}
                      onClick={() => setProviderToRestrict(p)}
                    >
                      {p.is_restricted ? t('admin.reactivate') : t('admin.suspend')}
                    </Button>

                    {p.verification_status === 'pending' && (
                      <>
                        <Button
                          size="sm"
                          loading={isRowBusy && pendingAction?.kind === 'approved'}
                          disabled={updateUser.isPending}
                          onClick={() => void handleQuickDecision(p.id, 'approved')}
                        >
                          <Check className="h-4 w-4" />
                          {t('admin.approve')}
                        </Button>

                        <Button
                          size="sm"
                          variant="danger"
                          loading={isRowBusy && pendingAction?.kind === 'rejected'}
                          disabled={updateUser.isPending}
                          onClick={() => void handleQuickDecision(p.id, 'rejected')}
                        >
                          <X className="h-4 w-4" />
                          {t('admin.reject')}
                        </Button>
                      </>
                    )}
                  </div>
                </Card>
              );
            })
          )}
        </div>

        {/* Details Modal */}
        <Modal
          open={selectedProvider !== null}
          onClose={() => setSelectedProvider(null)}
          title={t('admin.detailsTitle')}
        >
          {selectedProvider && (
            <div className="space-y-4">
              <div>
                <p className="text-xs text-neutral-500">{t('admin.pseudonym')}</p>
                <p className="font-bold">{selectedProvider.pseudonym}</p>
              </div>

              <div>
                <p className="text-xs text-neutral-500">{t('admin.identifier')}</p>
                <p className="font-semibold">#{selectedProvider.id}</p>
              </div>

              <div>
                <p className="text-xs text-neutral-500">{t('admin.verificationStatus')}</p>
                <Badge tone={getStatusTone(selectedProvider.verification_status)}>
                  {t(STATUS_I18N[selectedProvider.verification_status])}
                </Badge>
              </div>

              <div>
                <p className="text-xs text-neutral-500">{t('admin.completedMissions')}</p>
                <p className="font-semibold">{selectedProvider.completed_missions_count ?? 0}</p>
              </div>

              <div>
                <p className="text-xs text-neutral-500">{t('admin.averageRating')}</p>
                <p className="font-semibold">
                  ★ {selectedProvider.rating_average.toFixed(1)} (
                  {t('admin.reviewsCount', { count: selectedProvider.rating_count })})
                </p>
              </div>

              <div>
                <p className="text-xs text-neutral-500">{t('admin.identityDocument')}</p>
                <Badge tone={selectedProvider.id_document_uploaded ? 'success' : 'warning'}>
                  {selectedProvider.id_document_uploaded
                    ? t('admin.docUploaded')
                    : t('admin.docMissing')}
                </Badge>
              </div>

              <div>
                <p className="text-xs text-neutral-500">{t('admin.accountAccess')}</p>
                <p className="font-semibold">
                  {selectedProvider.is_restricted
                    ? t('admin.accessRestricted')
                    : t('admin.accessNormal')}
                </p>
              </div>

              <div className="flex justify-end pt-2">
                <Button variant="outline" onClick={() => setSelectedProvider(null)}>
                  {t('common.close')}
                </Button>
              </div>
            </div>
          )}
        </Modal>

        {/* Edit Modal */}
        <Modal
          open={editingProvider !== null}
          onClose={() => {
            if (!updateUser.isPending) {
              setEditingProvider(null);
            }
          }}
          title={
            editingProvider
              ? `${t('admin.editProviderTitle')} · ${editingProvider.pseudonym}`
              : t('admin.editProviderTitle')
          }
        >
          {editingProvider && (
            <div className="space-y-4">
              <div>
                <label htmlFor="edit-provider-role" className="mb-1 block text-sm font-semibold">
                  {t('admin.roleLabel')}
                </label>

                <select
                  id="edit-provider-role"
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-[#0c120e]"
                >
                  <option value="intervenant">{t('admin.roleIntervenant')}</option>
                  <option value="client">{t('admin.roleClient')}</option>
                  <option value="responsable">{t('admin.roleResponsable')}</option>
                  <option value="admin">{t('admin.roleAdmin')}</option>
                </select>
              </div>

              <div>
                <label htmlFor="edit-provider-status" className="mb-1 block text-sm font-semibold">
                  {t('admin.verificationStatus')}
                </label>

                <select
                  id="edit-provider-status"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as VerificationStatus)}
                  className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-[#0c120e]"
                >
                  <option value="pending">{t('admin.statusPending')}</option>
                  <option value="approved">{t('admin.statusApproved')}</option>
                  <option value="rejected">{t('admin.statusRejected')}</option>
                  <option value="restricted">{t('admin.statusRestricted')}</option>
                </select>
              </div>

              {updateUser.isError && (
                <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                  {t('admin.saveError')}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="outline"
                  disabled={updateUser.isPending}
                  onClick={() => setEditingProvider(null)}
                >
                  {t('common.cancel')}
                </Button>

                <Button
                  loading={updateUser.isPending && pendingAction?.kind === 'edit'}
                  onClick={() => void saveProviderChanges()}
                >
                  {t('common.save')}
                </Button>
              </div>
            </div>
          )}
        </Modal>

        {/* Suspend / Reactivate Confirmation */}
        <ConfirmDialog
          open={providerToRestrict !== null}
          onCancel={() => {
            if (!updateUser.isPending) {
              setProviderToRestrict(null);
            }
          }}
          onConfirm={() => void toggleProviderRestriction()}
          title={
            providerToRestrict?.is_restricted
              ? t('admin.reactivateProviderTitle')
              : t('admin.suspendProviderTitle')
          }
          description={
            providerToRestrict?.is_restricted
              ? t('admin.reactivateProviderDesc')
              : t('admin.suspendProviderDesc')
          }
          confirmLabel={
            providerToRestrict?.is_restricted
              ? t('admin.confirmReactivate')
              : t('admin.confirmSuspend')
          }
          danger={!providerToRestrict?.is_restricted}
          loading={updateUser.isPending && pendingAction?.kind === 'restrict'}
        />
      </div>
    </AppShell>
  );
}
