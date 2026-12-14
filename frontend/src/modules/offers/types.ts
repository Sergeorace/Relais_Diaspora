import type { OfferItem } from '../../types/domain';

export interface ProviderOfferSummary extends OfferItem {
  request_title: string;
  public_zone: string;
  mission_id?: number | null;
  budget_max_xof?: number;
}

export interface SubmitOfferPayload {
  requestId: number;
  amount_xof: number;
  estimated_delay_hours: number;
  proposal_note: string;
}

export interface UpdateOfferPayload {
  offerId: number;
  amount_xof: number;
  estimated_delay_hours: number;
  proposal_note: string;
}

export type { OfferItem };
