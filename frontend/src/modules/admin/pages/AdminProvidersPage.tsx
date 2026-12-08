import React, { useState } from 'react';
import { Check, X, Eye, Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import { ConfirmDialog } from '../../../components/shared/ConfirmDialog';
import { matchesSearch } from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import { useAdminUsers, useUpdateUserMutation } from '../api/useAdminQueries';
import type {
  PublicUser,
  VerificationStatus,
  UserRole,
} from '../../../types/domain';

type StatusFilter = 'all' | VerificationStatus;

export function AdminProvidersPage() {
  const { t } = useTranslation();
  const searchQuery = useAppStore((s) => s.searchQuery);

  const { data: users = [], isLoading, isError } = useAdminUsers();
  const updateUser = useUpdateUserMutation();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedProvider, setSelectedProvider] = useState<PublicUser | null>(null);
  const [editingProvider, setEditingProvider] = useState<PublicUser | null>(null);
  const [providerToRestrict, setProviderToRestrict] = useState<PublicUser | null>(null);

  const [editRole, setEditRole] = useState<UserRole>('intervenant');
  const [editStatus, setEditStatus] = useState<VerificationStatus>('pending');

  const providers = users.filter((u) => {
    const isProvider = u.role === 'intervenant';

    const matches = matchesSearch(
      searchQuery,
      u.pseudonym,
      u.verification_status,
      u.id
    );

    const matchesStatus =
      statusFilter === 'all' || u.verification_status === statusFilter;

    return isProvider && matches && matchesStatus;
  });

  const getStatusTone = (status: VerificationStatus) => {
    if (status === 'approved') return 'success';
    if (status === 'pending') return 'warning';
    return 'danger';
  };

  const openEditModal = (provider: PublicUser) => {
    setEditingProvider(provider);
    setEditRole(provider.role);
    setEditStatus(provider.verification_status);
  };

  const saveProviderChanges = async () => {
    if (!editingProvider) return;

    try {
      await updateUser.mutateAsync({
        userId: editingProvider.id,
        role: editRole,
        verification_status: editStatus,
      });

      setEditingProvider(null);
    } catch {
      // La fenêtre reste ouverte en cas d'erreur.
    }
  };

  const toggleProviderRestriction = async () => {
    if (!providerToRestrict) return;

    try {
      await updateUser.mutateAsync({
        userId: providerToRestrict.id,
        is_restricted: !providerToRestrict.is_restricted,
      });

      setProviderToRestrict(null);
    } catch {
      // La fenêtre reste ouverte en cas d'erreur.
    }
  };

  return (
    <AppShell>
      <div className="space-y-5">
        <h1 className="text-2xl font-extrabold">
          {t('nav.providers')}
        </h1>

        {/* Filtre par statut */}
        <Card>
          <label
            htmlFor="provider-status-filter"
            className="mb-2 block text-sm font-semibold"
          >
            Filtrer par statut
          </label>

          <select
            id="provider-status-filter"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as StatusFilter)
            }
            className="w-full max-w-xs rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-[#0c120e]"
          >
            <option value="all">Tous les statuts</option>
            <option value="pending">En attente</option>
            <option value="approved">Approuvés</option>
            <option value="rejected">Rejetés</option>
            <option value="restricted">Restreints</option>
          </select>
        </Card>

        {/* Liste des intervenants */}
        <div className="space-y-3">
          {isLoading ? (
            <Card className="text-center text-sm text-neutral-600">
              Chargement des intervenants...
            </Card>
          ) : isError ? (
            <Card className="text-center text-sm text-red-600">
              Impossible de charger les intervenants.
            </Card>
          ) : providers.length === 0 ? (
            <Card className="text-center text-sm text-neutral-600">
              {t('common.noResults')}
            </Card>
          ) : (
            providers.map((p) => (
              <Card
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{p.pseudonym}</span>

                    <Badge tone={getStatusTone(p.verification_status)}>
                      {p.verification_status}
                    </Badge>

                    {p.is_restricted && (
                      <Badge tone="danger">
                        Compte suspendu
                      </Badge>
                    )}
                  </div>

                  <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
                    {p.completed_missions_count ?? 0} missions · ★{' '}
                    {p.rating_average.toFixed(1)}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {/* Voir les détails */}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSelectedProvider(p)}
                  >
                    <Eye className="h-4 w-4" />
                    Voir les détails
                  </Button>

                  {/* Modifier */}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openEditModal(p)}
                  >
                    <Pencil className="h-4 w-4" />
                    Modifier
                  </Button>

                  {/* Suspendre ou réactiver */}
                  <Button
                    size="sm"
                    variant={p.is_restricted ? 'outline' : 'danger'}
                    loading={
                      updateUser.isPending &&
                      providerToRestrict?.id === p.id
                    }
                    disabled={updateUser.isPending}
                    onClick={() => setProviderToRestrict(p)}
                  >
                    {p.is_restricted ? 'Réactiver' : 'Suspendre'}
                  </Button>

                  {/* Approuver ou rejeter */}
                  {p.verification_status === 'pending' && (
                    <>
                      <Button
                        size="sm"
                        loading={updateUser.isPending}
                        disabled={updateUser.isPending}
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
                        loading={updateUser.isPending}
                        disabled={updateUser.isPending}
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
                    </>
                  )}
                </div>
              </Card>
            ))
          )}
        </div>

        {/* Fenêtre de détails */}
        <Modal
          open={selectedProvider !== null}
          onClose={() => setSelectedProvider(null)}
          title="Détails de l'intervenant"
        >
          {selectedProvider && (
            <div className="space-y-4">
              <div>
                <p className="text-xs text-neutral-500">Pseudonyme</p>
                <p className="font-bold">
                  {selectedProvider.pseudonym}
                </p>
              </div>

              <div>
                <p className="text-xs text-neutral-500">Identifiant</p>
                <p className="font-semibold">
                  #{selectedProvider.id}
                </p>
              </div>

              <div>
                <p className="text-xs text-neutral-500">
                  Statut de vérification
                </p>
                <Badge
                  tone={getStatusTone(selectedProvider.verification_status)}
                >
                  {selectedProvider.verification_status}
                </Badge>
              </div>

              <div>
                <p className="text-xs text-neutral-500">
                  Missions terminées
                </p>
                <p className="font-semibold">
                  {selectedProvider.completed_missions_count ?? 0}
                </p>
              </div>

              <div>
                <p className="text-xs text-neutral-500">
                  Note moyenne
                </p>
                <p className="font-semibold">
                  ★ {selectedProvider.rating_average.toFixed(1)} (
                  {selectedProvider.rating_count} avis)
                </p>
              </div>

              <div>
                <p className="text-xs text-neutral-500">
                  Document d'identité
                </p>
                <p className="font-semibold">
                  {selectedProvider.id_document_uploaded
                    ? 'Document fourni'
                    : 'Aucun document fourni'}
                </p>
              </div>

              <div>
                <p className="text-xs text-neutral-500">
                  Accès au compte
                </p>
                <p className="font-semibold">
                  {selectedProvider.is_restricted
                    ? 'Accès restreint'
                    : 'Accès non restreint'}
                </p>
              </div>

              <div className="flex justify-end pt-2">
                <Button
                  variant="outline"
                  onClick={() => setSelectedProvider(null)}
                >
                  Fermer
                </Button>
              </div>
            </div>
          )}
        </Modal>

        {/* Fenêtre de modification */}
        <Modal
          open={editingProvider !== null}
          onClose={() => {
            if (!updateUser.isPending) {
              setEditingProvider(null);
            }
          }}
          title="Modifier l'intervenant"
        >
          {editingProvider && (
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-semibold">
                  Pseudonyme
                </label>

                <input
                  type="text"
                  value={editingProvider.pseudonym}
                  disabled
                  className="w-full rounded-xl border border-neutral-300 bg-neutral-100 px-3 py-2 text-sm text-neutral-500 dark:border-neutral-700 dark:bg-neutral-800"
                />

                <p className="mt-1 text-xs text-neutral-500">
                  La modification du pseudonyme nécessite une prise en charge côté backend.
                </p>
              </div>

              <div>
                <label
                  htmlFor="edit-provider-role"
                  className="mb-1 block text-sm font-semibold"
                >
                  Rôle
                </label>

                <select
                  id="edit-provider-role"
                  value={editRole}
                  onChange={(e) =>
                    setEditRole(e.target.value as UserRole)
                  }
                  className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-[#0c120e]"
                >
                  <option value="intervenant">Intervenant</option>
                  <option value="client">Client</option>
                  <option value="responsable">Responsable</option>
                  <option value="admin">Administrateur</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="edit-provider-status"
                  className="mb-1 block text-sm font-semibold"
                >
                  Statut de vérification
                </label>

                <select
                  id="edit-provider-status"
                  value={editStatus}
                  onChange={(e) =>
                    setEditStatus(
                      e.target.value as VerificationStatus
                    )
                  }
                  className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-[#0c120e]"
                >
                  <option value="pending">En attente</option>
                  <option value="approved">Approuvé</option>
                  <option value="rejected">Rejeté</option>
                  <option value="restricted">Restreint</option>
                </select>
              </div>

              {updateUser.isError && (
                <p className="text-sm text-red-600">
                  Impossible d'enregistrer les modifications.
                  Vérifie la connexion et réessaie.
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="outline"
                  disabled={updateUser.isPending}
                  onClick={() => setEditingProvider(null)}
                >
                  Annuler
                </Button>

                <Button
                  loading={updateUser.isPending}
                  onClick={() => void saveProviderChanges()}
                >
                  Enregistrer
                </Button>
              </div>
            </div>
          )}
        </Modal>

        {/* Confirmation de suspension ou réactivation */}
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
              ? 'Réactiver cet intervenant ?'
              : 'Suspendre cet intervenant ?'
          }
          description={
            providerToRestrict?.is_restricted
              ? 'Cet intervenant retrouvera accès à son compte et pourra recevoir de nouvelles missions.'
              : 'Cet intervenant perdra accès à son compte et ne pourra plus recevoir de nouvelles missions.'
          }
          confirmLabel={
            providerToRestrict?.is_restricted
              ? 'Confirmer la réactivation'
              : 'Confirmer la suspension'
          }
          danger={!providerToRestrict?.is_restricted}
          loading={updateUser.isPending}
        />
      </div>
    </AppShell>
  );
}