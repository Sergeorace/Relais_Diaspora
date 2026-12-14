import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../../services/api';
import type { ContactAlertItem, DisputeItem } from '../types';

export function useModerationAlerts() {
  return useQuery<ContactAlertItem[]>({
    queryKey: ['moderation', 'alerts'],
    queryFn: async () => {
      const res = await apiRequest<{ data: ContactAlertItem[] }>('/moderation/alerts');
      return res.data;
    },
  });
}

export function useAlertActionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      alertId: number;
      action: 'open' | 'warned' | 'dismissed' | 'restricted';
    }) => {
      const res = await apiRequest<{ data: ContactAlertItem }>(
        `/moderation/alerts/${payload.alertId}/action`,
        {
          method: 'POST',
          body: JSON.stringify({ action: payload.action }),
        }
      );
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['moderation', 'alerts'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useDisputes() {
  return useQuery<DisputeItem[]>({
    queryKey: ['moderation', 'disputes'],
    queryFn: async () => {
      const res = await apiRequest<{ data: DisputeItem[] }>('/moderation/disputes');
      return res.data;
    },
  });
}

export function useOpenDisputeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      payment_id?: number;
      mission_id?: number;
      reason: string;
      evidence_urls?: string[];
    }) => {
      const res = await apiRequest<{ data: DisputeItem }>('/moderation/disputes', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['moderation', 'disputes'] });
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useAddEvidenceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { disputeId: number; note?: string; evidence_url?: string }) => {
      const res = await apiRequest<{ data: DisputeItem }>(
        `/moderation/disputes/${payload.disputeId}/evidence`,
        {
          method: 'POST',
          body: JSON.stringify({
            note: payload.note,
            evidence_url: payload.evidence_url,
          }),
        }
      );
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['moderation', 'disputes'] });
    },
  });
}

export function useReplaceEvidenceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { disputeId: number; index: number; evidence_url: string }) => {
      const res = await apiRequest<{ data: DisputeItem }>(
        `/moderation/disputes/${payload.disputeId}/evidence/${payload.index}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ evidence_url: payload.evidence_url }),
        }
      );
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['moderation', 'disputes'] });
    },
  });
}

export function useDeleteEvidenceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { disputeId: number; index: number }) => {
      const res = await apiRequest<{ data: DisputeItem }>(
        `/moderation/disputes/${payload.disputeId}/evidence/${payload.index}`,
        {
          method: 'DELETE',
        }
      );
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['moderation', 'disputes'] });
    },
  });
}

export function useResolveDisputeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      disputeId: number;
      decision: 'release_to_intervenant' | 'refund_to_client';
      decision_note: string;
    }) => {
      const res = await apiRequest<{ data: DisputeItem }>(
        `/moderation/disputes/${payload.disputeId}/resolve`,
        {
          method: 'POST',
          body: JSON.stringify({
            decision: payload.decision,
            decision_note: payload.decision_note,
          }),
        }
      );
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['moderation', 'disputes'] });
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'ledger'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}
