import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../../services/api';
import type { CreateRequestPayload, ServiceRequestItem } from '../types';

export function useRequests(scope: 'mine' | 'available' | 'all' = 'all') {
  return useQuery<ServiceRequestItem[]>({
    queryKey: ['requests', scope],
    queryFn: async () => {
      const qs = scope === 'all' ? '' : `?scope=${scope}`;
      const res = await apiRequest<{ data: ServiceRequestItem[] }>(`/requests${qs}`);
      return res.data;
    },
  });
}

export function useRequestDetail(requestId: number | undefined) {
  return useQuery<ServiceRequestItem>({
    queryKey: ['request', requestId],
    enabled: Boolean(requestId),
    queryFn: async () => {
      const res = await apiRequest<{ data: ServiceRequestItem }>(`/requests/${requestId}`);
      return res.data;
    },
  });
}

export function useCreateRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CreateRequestPayload) => {
      const res = await apiRequest<{ data: ServiceRequestItem }>('/requests', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['requests'] });
    },
  });
}

export function useCancelRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (requestId: number) => {
      const res = await apiRequest<{ data: ServiceRequestItem }>(`/requests/${requestId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'cancelled' }),
      });
      return res.data;
    },
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['requests'] });
      queryClient.setQueryData(['request', updated.id], updated);
    },
  });
}
