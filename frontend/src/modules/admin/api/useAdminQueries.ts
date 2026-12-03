import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../../services/api';
import type { UserRole, VerificationStatus } from '../../../types/domain';
import type {
  AdminOverviewData,
  LedgerEntryItem,
  PlatformSettingsItem,
  PublicUser,
} from '../types';

export function useAdminOverview() {
  return useQuery<AdminOverviewData>({
    queryKey: ['admin', 'overview'],
    queryFn: () => apiRequest<AdminOverviewData>('/admin/overview'),
  });
}

export function useAdminUsers() {
  return useQuery<PublicUser[]>({
    queryKey: ['admin', 'users'],
    queryFn: async () => {
      const res = await apiRequest<{ data: PublicUser[] }>('/admin/users');
      return res.data;
    },
  });
}

export function useUpdateUserMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      userId: number;
      role?: UserRole;
      verification_status?: VerificationStatus;
      is_restricted?: boolean;
    }) => {
      const { userId, ...body } = payload;
      const res = await apiRequest<{ data: PublicUser }>(`/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
    },
  });
}

export function useLedgerEntries() {
  return useQuery<LedgerEntryItem[]>({
    queryKey: ['admin', 'ledger'],
    queryFn: async () => {
      const res = await apiRequest<{ data: LedgerEntryItem[] }>('/admin/ledger');
      return res.data;
    },
  });
}

export function useAdminSettings() {
  return useQuery<PlatformSettingsItem>({
    queryKey: ['admin', 'settings'],
    queryFn: async () => {
      const res = await apiRequest<{ data: PlatformSettingsItem }>('/admin/settings');
      return res.data;
    },
  });
}

export function useUpdateSettingsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: PlatformSettingsItem) => {
      const res = await apiRequest<{ data: PlatformSettingsItem }>('/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(['admin', 'settings'], data);
    },
  });
}
