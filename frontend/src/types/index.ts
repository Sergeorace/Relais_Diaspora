export type UserRole = 'client' | 'intervenant' | 'responsable' | 'admin';

export type RequestType = 'course' | 'service' | 'maison' | 'construction';

export type MissionStatus =
  | 'published'
  | 'assigned'
  | 'in_progress'
  | 'proof_submitted'
  | 'en_route'
  | 'delivered'
  | 'confirmed'
  | 'cancelled';

export type PaymentState =
  | 'initiated'
  | 'awaiting_funds'
  | 'escrowed'
  | 'payout_sent'
  | 'awaiting_confirmation'
  | 'closed'
  | 'disputed'
  | 'refunded';

export interface PublicUser {
  id: number;
  pseudonym: string;
  role: UserRole;
  verification_status: 'pending' | 'approved' | 'rejected' | 'restricted';
  rating_average?: number;
  is_restricted?: boolean;
}

export interface OfferItem {
  id: number;
  request_id: number;
  amount_xof: number;
  estimated_delay_hours: number;
  proposal_note: string | null;
  status: 'pending' | 'accepted' | 'rejected';
  intervenant: PublicUser;
}

export interface ServiceRequestItem {
  id: number;
  reference: string;
  type: RequestType;
  title: string;
  description: string;
  public_zone: string;
  private_location?: string | null;
  budget_max_xof: number;
  deadline_at: string;
  details: Record<string, unknown>;
  status: string;
  client: PublicUser;
  offers?: OfferItem[];
  mission?: MissionSummary | null;
}

export interface MissionStepItem {
  id: number;
  step_status: MissionStatus;
  comment: string | null;
  proof_file_id: number | null;
  actor: PublicUser;
  created_at: string;
}

export interface MilestoneItem {
  id: number;
  title: string;
  sequence_order: number;
  amount_xof: number;
  status: 'pending' | 'funded' | 'completed' | 'paid';
}

export interface PaymentItem {
  id: number;
  mission_id: number;
  milestone_id: number | null;
  amount_xof: number;
  state: PaymentState;
  payout_reference: string | null;
  created_at: string;
}

export interface MissionSummary {
  id: number;
  status: MissionStatus;
  delivery_code_preview?: string | null;
  client: PublicUser;
  intervenant: PublicUser;
  request: ServiceRequestItem;
  steps?: MissionStepItem[];
  payments?: PaymentItem[];
  milestones?: MilestoneItem[];
}

export interface ChatMessageItem {
  id: number;
  mission_id: number;
  body_filtered: string;
  moderation_action: 'allowed' | 'masked' | 'blocked' | 'alert_only';
  risk_score: number;
  sender: PublicUser;
  created_at: string;
}
