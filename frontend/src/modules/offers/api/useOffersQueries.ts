import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../../services/api';
import type { MissionItem, OfferItem, PaymentItem } from '../../../types/domain';
import type { ProviderOfferSummary, SubmitOfferPayload, UpdateOfferPayload } from '../types';

export function useOffersList(enabled = true) {
  return useQuery<ProviderOfferSummary[]>({
    queryKey: ['offers'],
    enabled,
    queryFn: async () => {
      const res = await apiRequest<{ data: ProviderOfferSummary[] }>('/offers');
      return res.data;
    },
  });
}

export function useSubmitOfferMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ requestId, ...body }: SubmitOfferPayload) => {
      const res = await apiRequest<{ data: OfferItem }>(`/requests/${requestId}/offers`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      return res.data;
    },
    onSuccess: (_offer, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['offers'] });
      void queryClient.invalidateQueries({ queryKey: ['request', vars.requestId] });
      void queryClient.invalidateQueries({ queryKey: ['requests'] });
    },
  });
}

export function useUpdateOfferMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ offerId, ...body }: UpdateOfferPayload) => {
      const res = await apiRequest<{ data: OfferItem }>(`/offers/${offerId}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['offers'] });
      void queryClient.invalidateQueries({ queryKey: ['request'] });
      void queryClient.invalidateQueries({ queryKey: ['requests'] });
    },
  });
}

export function useAcceptOfferMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (offerId: number) => {
      return apiRequest<{ mission: MissionItem; payment: PaymentItem }>(
        `/offers/${offerId}/accept`,
        { method: 'POST' }
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['offers'] });
      void queryClient.invalidateQueries({ queryKey: ['request'] });
      void queryClient.invalidateQueries({ queryKey: ['requests'] });
      void queryClient.invalidateQueries({ queryKey: ['missions'] });
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}
