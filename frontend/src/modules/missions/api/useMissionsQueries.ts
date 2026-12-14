import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiRequest } from '../../../services/api';
import { cacheMissions, readCachedMissions } from '../../../lib/offlineStore';
import type { MissionItem, MissionStatus } from '../types';

export function useMissions() {
  return useQuery<MissionItem[]>({
    queryKey: ['missions'],
    queryFn: async () => {
      try {
        const res = await apiRequest<{ data: MissionItem[] }>('/missions');
        await cacheMissions(res.data);
        return res.data;
      } catch (err) {
        if (err instanceof ApiError) throw err;
        const cached = await readCachedMissions();
        if (cached.length > 0) return cached;
        throw err;
      }
    },
  });
}

export function useMissionDetail(missionId: number | undefined) {
  return useQuery<MissionItem>({
    queryKey: ['mission', missionId],
    enabled: Boolean(missionId),
    queryFn: async () => {
      try {
        const res = await apiRequest<{ data: MissionItem }>(`/missions/${missionId}`);
        return res.data;
      } catch (err) {
        if (err instanceof ApiError) throw err;
        const cached = await readCachedMissions();
        const found = cached.find((m) => m.id === missionId);
        if (found) return found;
        throw err;
      }
    },
  });
}

export function useAdvanceStepMutation(missionId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      step_status: MissionStatus;
      comment?: string;
      proof_url?: string;
      current_zone?: string;
    }) => {
      const res = await apiRequest<{ data: MissionItem }>(`/missions/${missionId}/steps`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['mission', missionId], updated);
      void queryClient.invalidateQueries({ queryKey: ['missions'] });
    },
  });
}

export function useConfirmDeliveryMutation(missionId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (delivery_code: string) => {
      const res = await apiRequest<{ data: MissionItem }>(
        `/missions/${missionId}/confirm-delivery`,
        {
          method: 'POST',
          body: JSON.stringify({ delivery_code }),
        }
      );
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['mission', missionId], updated);
      void queryClient.invalidateQueries({ queryKey: ['missions'] });
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useValidateMilestoneMutation(missionId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      milestoneId: number;
      action: 'validate' | 'correction' | 'complete';
    }) => {
      const res = await apiRequest<{ data: MissionItem }>(
        `/missions/${missionId}/milestones/${payload.milestoneId}/validate`,
        {
          method: 'POST',
          body: JSON.stringify({ action: payload.action }),
        }
      );
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['mission', missionId], updated);
      void queryClient.invalidateQueries({ queryKey: ['missions'] });
    },
  });
}

export function useSubmitReviewMutation(missionId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { rating: number; comment: string }) => {
      const res = await apiRequest<{ data: MissionItem }>(`/missions/${missionId}/review`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['mission', missionId], updated);
    },
  });
}
