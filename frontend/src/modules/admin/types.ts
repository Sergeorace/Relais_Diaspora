import type {
  LedgerEntryItem,
  MessageBackupItem,
  PlatformSettingsItem,
  PublicUser,
} from '../../types/domain';

export interface AdminOverviewData {
  kpis: {
    open_alerts: number;
    open_disputes: number;
    pending_providers: number;
    restricted_users: number;
  };
  detections_7d: number[];
}

export interface LedgerSummary {
  collected_fees_xof: number;
  escrowed_volume_xof: number;
  released_volume_xof: number;
  commission_percent: number;
}

export type { LedgerEntryItem, MessageBackupItem, PlatformSettingsItem, PublicUser };
