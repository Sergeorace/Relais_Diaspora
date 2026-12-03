import { useQuery } from '@tanstack/react-query';
import { getPersistedReceiptBranding } from '../lib/offlineStore';
import { apiRequest } from '../services/api';
import type { ReceiptBranding } from '../types/domain';

export function useReceiptBranding() {
  return useQuery<ReceiptBranding>({
    queryKey: ['receipt', 'branding'],
    queryFn: async () => {
      const local = await getPersistedReceiptBranding();
      try {
        const res = await apiRequest<{ data: ReceiptBranding }>('/settings/receipt');
        return {
          receipt_signer_name: res.data.receipt_signer_name || local.receipt_signer_name,
          receipt_signer_title: res.data.receipt_signer_title || local.receipt_signer_title,
          receipt_signature_data_url:
            res.data.receipt_signature_data_url ?? local.receipt_signature_data_url ?? null,
        };
      } catch {
        return local;
      }
    },
    staleTime: 30_000,
  });
}
