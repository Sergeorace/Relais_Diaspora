export type UserRole = 'client' | 'intervenant' | 'responsable' | 'admin';

export type VerificationStatus = 'pending' | 'approved' | 'rejected' | 'restricted';

export type RequestType = 'course' | 'service' | 'maison' | 'construction';

export type CurrencyCode = 'XOF' | 'EUR' | 'USD' | 'CAD';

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

/**
 * Représentation strictement publique (aucun téléphone ni email exposé aux tiers).
 */
export interface PublicUser {
  id: number;
  pseudonym: string;
  role: UserRole;
  verification_status: VerificationStatus;
  rating_average: number;
  rating_count: number;
  completed_missions_count?: number;
  is_restricted: boolean;
  id_document_uploaded?: boolean;
}

export interface OfferItem {
  id: number;
  request_id: number;
  amount_xof: number;
  estimated_delay_hours: number;
  proposal_note: string | null;
  status: 'pending' | 'accepted' | 'rejected';
  created_at: string;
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
  photos?: string[];
  status: 'published' | 'assigned' | 'cancelled' | 'completed';
  client: PublicUser;
  offers_count: number;
  offers?: OfferItem[];
  mission_id?: number | null;
  created_at: string;
}

export interface MissionStepItem {
  id: number;
  step_status: MissionStatus;
  comment: string | null;
  proof_url?: string | null;
  proof_label?: string | null;
  actor: PublicUser;
  created_at: string;
}

export interface MilestoneItem {
  id: number;
  title: string;
  sequence_order: number;
  amount_xof: number;
  status: 'pending' | 'funded' | 'completed' | 'paid' | 'correction_requested';
  proof_urls?: string[];
}

export interface MissionItem {
  id: number;
  reference: string;
  status: MissionStatus;
  progress_percent: number;
  current_zone: string;
  delivery_code_preview?: string | null;
  client: PublicUser;
  intervenant: PublicUser;
  request: {
    id: number;
    reference: string;
    type: RequestType;
    title: string;
    public_zone: string;
    private_location?: string | null;
    budget_max_xof: number;
  };
  amount_xof: number;
  steps: MissionStepItem[];
  milestones: MilestoneItem[];
  review?: { rating: number; comment: string | null } | null;
}

export interface ChatMessageItem {
  id: number | string;
  mission_id: number;
  body_filtered: string;
  moderation_action: 'allowed' | 'masked' | 'blocked' | 'alert_only';
  moderation_reason?: string | null;
  risk_score: number;
  attachment_url?: string | null;
  sender: PublicUser;
  status?: 'sent' | 'read' | 'queued';
  edited_at?: string | null;
  deleted_at?: string | null;
  created_at: string;
}

export interface MessageBackupItem {
  id: number;
  message_id: number | string | null;
  mission_id: number;
  mission_reference: string;
  event_type: 'created' | 'edited' | 'deleted';
  original_body: string;
  raw_body?: string | null;
  attachment_url?: string | null;
  moderation_action: 'allowed' | 'masked' | 'blocked' | 'alert_only';
  sender: PublicUser | null;
  actor_pseudonym?: string | null;
  created_at: string;
}

export interface PaymentItem {
  id: number;
  mission_id: number;
  mission_reference: string;
  mission_title: string;
  client_pseudonym?: string;
  intervenant_pseudonym?: string;
  amount_xof: number;
  fee_xof: number;
  total_xof: number;
  exchange_rate_note: string;
  method: 'mobile_money' | 'card';
  state: PaymentState;
  payout_reference: string | null;
  created_at: string;
  closed_at?: string | null;
}

export interface LedgerEntryItem {
  id: number;
  payment_id: number;
  mission_reference: string;
  from_state: PaymentState | null;
  to_state: PaymentState;
  event_type: string;
  amount_xof: number;
  external_event_id: string | null;
  direction: 'credit' | 'debit' | 'ignored';
  created_at: string;
}

export interface ContactAlertItem {
  id: number;
  user_id: number;
  user_pseudonym: string;
  mission_reference: string;
  category: 'phone' | 'email_link_social' | 'manager_contact' | 'bypass';
  excerpt: string;
  score: number;
  alert_status: 'open' | 'warned' | 'dismissed' | 'restricted';
  created_at: string;
}

export interface DisputeItem {
  id: number;
  payment_id: number;
  mission_id: number;
  mission_reference: string;
  amount_xof: number;
  origin_state: PaymentState;
  reason: string;
  evidence_urls: string[];
  timeline_notes: string[];
  status: 'open' | 'resolved';
  decision?: 'release_to_intervenant' | 'refund_to_client';
  decision_note?: string | null;
  over_72h: boolean;
  timeout_hours?: number;
}

export interface ReceiptBranding {
  receipt_signer_name: string;
  receipt_signer_title: string;
  receipt_signature_data_url?: string | null;
}

export interface PlatformSettingsItem extends ReceiptBranding {
  recidive_threshold: number;
  recidive_window_days: number;
  dispute_timeout_hours: number;
  retention_months: number;
  commission_percent: number;
}

export interface QueuedOfflineAction {
  id: string;
  kind: 'send_message' | 'create_request';
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface AppNotificationItem {
  id: number;
  title: string;
  body: string;
  category: 'offer' | 'mission' | 'message' | 'payment' | 'moderation';
  target_url: string;
  read: boolean;
  created_at: string;
}