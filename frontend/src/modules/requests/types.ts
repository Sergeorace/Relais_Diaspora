import type { RequestType, ServiceRequestItem } from '../../types/domain';

export interface CreateRequestPayload {
  type: RequestType;
  title: string;
  description: string;
  public_zone: string;
  private_location?: string;
  budget_max_xof: number;
  deadline_at: string;
  details: Record<string, unknown>;
  photos: string[];
}

export type { ServiceRequestItem, RequestType };
