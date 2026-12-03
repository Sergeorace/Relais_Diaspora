import { openDB } from 'idb';
import type { ChatMessageItem, MissionItem, QueuedOfflineAction } from '../types/domain';

const DB_NAME = 'relais-diaspora-offline';
const DB_VERSION = 1;

async function getDb() {
  if (typeof indexedDB === 'undefined') return null;
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('missions')) db.createObjectStore('missions');
      if (!db.objectStoreNames.contains('messages')) db.createObjectStore('messages');
      if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue', { keyPath: 'id' });
    },
  });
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
