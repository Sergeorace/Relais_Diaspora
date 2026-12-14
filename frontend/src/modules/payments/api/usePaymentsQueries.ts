import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../../services/api';
import type { PaymentItem } from '../types';

export function usePayments() {
  return useQuery<PaymentItem[]>({
    queryKey: ['payments'],
    queryFn: async () => {
      const res = await apiRequest<{ data: PaymentItem[] }>('/payments');
      return res.data;
    },
  });
}

export function useInitiatePaymentMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { paymentId: number; method: 'mobile_money' | 'card' }) => {
      const res = await apiRequest<{ data: PaymentItem }>(
        `/payments/${payload.paymentId}/initiate`,
        {
          method: 'POST',
          body: JSON.stringify({ method: payload.method }),
        }
      );
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'ledger'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useConfirmReleaseMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { paymentId: number; otp: string }) => {
      const res = await apiRequest<{ data: PaymentItem }>(
        `/payments/${payload.paymentId}/confirm-release`,
        {
          method: 'POST',
          body: JSON.stringify({ otp: payload.otp }),
        }
      );
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'ledger'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useConfirmReceiptMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (paymentId: number) => {
      const res = await apiRequest<{ data: PaymentItem }>(
        `/payments/${paymentId}/confirm-receipt`,
        { method: 'POST' }
      );
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'ledger'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}
