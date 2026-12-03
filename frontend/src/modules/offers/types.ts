import type { OfferItem } from '../../types/domain';

export interface ProviderOfferSummary extends OfferItem {
  request_title: string;
  public_zone: string;
}

export interface SubmitOfferPayload {
  requestId: number;
  amount_xof: number;
  estimated_delay_hours: number;
  proposal_note: string;
}

export type { OfferItem };
