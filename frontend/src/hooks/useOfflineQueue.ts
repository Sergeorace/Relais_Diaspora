import { useCallback, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../services/api';
import { readOfflineQueue, removeOfflineAction, enqueueOfflineAction } from '../lib/offlineStore';
import { useAppStore } from '../lib/store';
import { useOnlineStatus } from './useOnlineStatus';
import type { QueuedOfflineAction } from '../types/domain';

export function useOfflineQueue() {
  const online = useOnlineStatus();
  const queryClient = useQueryClient();
  const setQueuedCount = useAppStore((s) => s.setQueuedCount);
  const queuedCount = useAppStore((s) => s.queuedCount);
  const showToast = useAppStore((s) => s.showToast);

  const refreshQueueCount = useCallback(async () => {
    const items = await readOfflineQueue();
    setQueuedCount(items.length);
  }, [setQueuedCount]);

  const queueAction = useCallback(
    async (kind: QueuedOfflineAction['kind'], payload: Record<string, unknown>) => {
      const action: QueuedOfflineAction = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        kind,
        payload,
        createdAt: new Date().toISOString(),
      };
      await enqueueOfflineAction(action);
      await refreshQueueCount();
      return action;
    },
    [refreshQueueCount]
  );

  const flushQueue = useCallback(async () => {
    if (!online) return 0;
    const items = await readOfflineQueue();
    if (items.length === 0) {
      setQueuedCount(0);
      return 0;
    }

    let synced = 0;
    for (const item of items) {
      try {
        if (item.kind === 'send_message') {
          const missionId = Number(item.payload.missionId);
          await apiRequest(`/missions/${missionId}/messages`, {
            method: 'POST',
            body: JSON.stringify({
              body: item.payload.body,
              attachment_url: item.payload.attachment_url ?? null,
            }),
          });
          await queryClient.invalidateQueries({ queryKey: ['messages', missionId] });
        } else if (item.kind === 'create_request') {
          await apiRequest('/requests', {
            method: 'POST',
            body: JSON.stringify(item.payload),
          });
          await queryClient.invalidateQueries({ queryKey: ['requests'] });
        }
        await removeOfflineAction(item.id);
        synced += 1;
      } catch {
        // Keep failed item for a later retry
      }
    }

    await refreshQueueCount();
    if (synced > 0) {
      showToast(`${synced} action(s) synchronisée(s).`, 'success');
    }
    return synced;
  }, [online, queryClient, refreshQueueCount, setQueuedCount, showToast]);

  useEffect(() => {
    void refreshQueueCount();
  }, [refreshQueueCount]);

  useEffect(() => {
    if (online) {
      void flushQueue();
    }
  }, [online, flushQueue]);

  return { online, queuedCount, queueAction, flushQueue, refreshQueueCount };
}
