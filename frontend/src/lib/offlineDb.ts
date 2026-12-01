import { openDB, type DBSchema } from 'idb';
import type { MissionSummary, ServiceRequestItem } from '../types';

interface RelaisDiasporaDB extends DBSchema {
  missions: {
    key: number;
    value: MissionSummary;
  };
  requests: {
    key: number;
    value: ServiceRequestItem;
  };
}

const DB_NAME = 'relais-diaspora-offline';
const DB_VERSION = 1;

async function getDb() {
  return openDB<RelaisDiasporaDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('missions')) {
        db.createObjectStore('missions', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('requests')) {
        db.createObjectStore('requests', { keyPath: 'id' });
      }
    },
  });
}

export async function cacheMissionsOffline(missions: MissionSummary[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('missions', 'readwrite');
  await Promise.all([
    ...missions.map((m) => tx.store.put(m)),
    tx.done,
  ]);
}

export async function getOfflineMissions(): Promise<MissionSummary[]> {
  const db = await getDb();
  return db.getAll('missions');
}

export async function cacheRequestsOffline(requests: ServiceRequestItem[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('requests', 'readwrite');
  await Promise.all([
    ...requests.map((r) => tx.store.put(r)),
    tx.done,
  ]);
}

export async function getOfflineRequests(): Promise<ServiceRequestItem[]> {
  const db = await getDb();
  return db.getAll('requests');
}
