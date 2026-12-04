import { openDB } from 'idb';
import type {
  ChatMessageItem,
  MissionItem,
  QueuedOfflineAction,
  ReceiptBranding,
} from '../types/domain';

const DB_NAME = 'relais-diaspora-offline';
const DB_VERSION = 2;

async function getDb() {
  if (typeof indexedDB === 'undefined') return null;
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('missions')) db.createObjectStore('missions');
      if (!db.objectStoreNames.contains('messages')) db.createObjectStore('messages');
      if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    },
  });
}

export interface PersistedNotificationReadState {
  readIds: number[];
  readAllBeforeMs: number;
}

export async function getPersistedNotificationReadState(): Promise<PersistedNotificationReadState> {
  const db = await getDb().catch(() => null);
  if (!db) return { readIds: [], readAllBeforeMs: 0 };
  const saved = await db.get('meta', 'notif_read_state').catch(() => null);
  return saved && typeof saved === 'object'
    ? (saved as PersistedNotificationReadState)
    : { readIds: [], readAllBeforeMs: 0 };
}

export async function savePersistedNotificationReadIds(ids: number[]): Promise<void> {
  const db = await getDb().catch(() => null);
  if (!db) return;
  const current = await getPersistedNotificationReadState();
  const merged = Array.from(new Set([...current.readIds, ...ids])).slice(-200);
  await db.put('meta', { ...current, readIds: merged }, 'notif_read_state');
}

export async function savePersistedNotificationReadAll(): Promise<void> {
  const db = await getDb().catch(() => null);
  if (!db) return;
  const current = await getPersistedNotificationReadState();
  await db.put(
    'meta',
    { readIds: current.readIds, readAllBeforeMs: Date.now() },
    'notif_read_state'
  );
}

export async function readOfflineMeta<T>(key: string): Promise<T | null> {
  const db = await getDb().catch(() => null);
  if (!db) return null;
  const saved = await db.get('meta', key).catch(() => null);
  return saved !== undefined && saved !== null ? (saved as T) : null;
}

export async function writeOfflineMeta(key: string, value: unknown): Promise<void> {
  const db = await getDb().catch(() => null);
  if (!db) return;
  await db.put('meta', value, key);
}

const DEFAULT_BRANDING: ReceiptBranding = {
  receipt_signer_name: 'Amélé Rolande GOLI',
  receipt_signer_title: 'Direction · Relais Diaspora',
  receipt_signature_data_url: null,
};

export async function getPersistedReceiptBranding(): Promise<ReceiptBranding> {
  const db = await getDb().catch(() => null);
  if (!db) return DEFAULT_BRANDING;
  const saved = await db.get('meta', 'receipt_branding').catch(() => null);
  return saved && typeof saved === 'object'
    ? { ...DEFAULT_BRANDING, ...(saved as ReceiptBranding) }
    : DEFAULT_BRANDING;
}

export async function savePersistedReceiptBranding(branding: ReceiptBranding): Promise<void> {
  const db = await getDb().catch(() => null);
  if (!db) return;
  await db.put('meta', branding, 'receipt_branding');
}

export async function cacheMissions(missions: MissionItem[]): Promise<void> {
  const db = await getDb().catch(() => null);
  if (!db) return;
  await db.put('missions', missions, 'all');
}

export async function readCachedMissions(): Promise<MissionItem[]> {
  const db = await getDb().catch(() => null);
  if (!db) return [];
  return (await db.get('missions', 'all')) || [];
}

export async function cacheMissionMessages(
  missionId: number,
  messages: ChatMessageItem[]
): Promise<void> {
  const db = await getDb().catch(() => null);
  if (!db) return;
  await db.put('messages', messages, String(missionId));
}

export async function readCachedMessages(missionId: number): Promise<ChatMessageItem[]> {
  const db = await getDb().catch(() => null);
  if (!db) return [];
  return (await db.get('messages', String(missionId))) || [];
}

export async function enqueueOfflineAction(
  action: Omit<QueuedOfflineAction, 'id' | 'createdAt'>
): Promise<QueuedOfflineAction> {
  const entry: QueuedOfflineAction = {
    id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    kind: action.kind,
    payload: action.payload,
    createdAt: new Date().toISOString(),
  };
  const db = await getDb().catch(() => null);
  if (db) {
    await db.put('queue', entry);
  }
  return entry;
}

export async function readOfflineQueue(): Promise<QueuedOfflineAction[]> {
  const db = await getDb().catch(() => null);
  if (!db) return [];
  return await db.getAll('queue');
}

export async function removeOfflineAction(id: string): Promise<void> {
  const db = await getDb().catch(() => null);
  if (!db) return;
  await db.delete('queue', id);
}
