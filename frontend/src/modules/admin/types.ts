import type { LedgerEntryItem, PlatformSettingsItem, PublicUser } from '../../types/domain';

export interface AdminOverviewData {
  kpis: {
    open_alerts: number;
    open_disputes: number;
    pending_providers: number;
    restricted_users: number;
  };
  detections_7d: number[];
}

export type { LedgerEntryItem, PlatformSettingsItem, PublicUser };
