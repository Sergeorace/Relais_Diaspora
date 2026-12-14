import type { ChatMessageItem, MessageBackupItem } from '../../types/domain';

export interface CallTokenResponse {
  ws_url: string;
  room_name: string;
  token: string;
  kind: 'audio' | 'video';
}

export type { ChatMessageItem, MessageBackupItem };
