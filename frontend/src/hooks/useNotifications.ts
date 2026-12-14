import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getPersistedNotificationReadState,
  savePersistedNotificationReadAll,
  savePersistedNotificationReadIds,
} from '../lib/offlineStore';
import { useAppStore } from '../lib/store';
import { apiRequest } from '../services/api';
import type { AppNotificationItem } from '../types/domain';

export async function dispatchSystemNotification(title: string, body: string): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  try {
    if (Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    if (Notification.permission === 'granted') {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && 'showNotification' in reg) {
          await reg.showNotification(title, {
            body,
            icon: '/icons/icon-192.svg',
            badge: '/icons/icon-192.svg',
          });
          return;
        }
      }
      new Notification(title, { body, icon: '/icons/icon-192.svg' });
    }
  } catch {
    // Graceful fallback when Notification API is restricted
  }
}

export function useNotifications() {
  const userId = useAppStore((s) => s.currentUser?.id ?? null);

  return useQuery<AppNotificationItem[]>({
    queryKey: ['notifications', userId ?? 'anon'],
    queryFn: async () => {
      try {
        const [res, persisted] = await Promise.all([
          apiRequest<{ data: AppNotificationItem[] }>('/notifications'),
          getPersistedNotificationReadState(userId),
        ]);
        const readSet = new Set(persisted.readIds);
        return res.data.map((n) => {
          const ts = Date.parse(n.created_at);
          const readByTimestamp =
            persisted.readAllBeforeMs > 0 && !Number.isNaN(ts) && ts <= persisted.readAllBeforeMs;
          return {
            ...n,
            read: n.read || readSet.has(n.id) || readByTimestamp,
          };
        });
      } catch {
        return [];
      }
    },
    staleTime: 10_000,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: number) => {
      const userId = useAppStore.getState().currentUser?.id ?? null;
      await savePersistedNotificationReadIds([id], userId);
      return apiRequest(`/notifications/${id}/read`, { method: 'POST' });
    },
    onMutate: async (id: number) => {
      queryClient.setQueriesData<AppNotificationItem[]>({ queryKey: ['notifications'] }, (old = []) =>
        old.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
    },
    onSuccess: (_data, id) => {
      queryClient.setQueriesData<AppNotificationItem[]>({ queryKey: ['notifications'] }, (old = []) =>
        old.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
    },
  });
}

export function useMarkAllNotificationsReadMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const userId = useAppStore.getState().currentUser?.id ?? null;
      const existing =
        queryClient.getQueryData<AppNotificationItem[]>(['notifications', userId ?? 'anon']) ?? [];
      await savePersistedNotificationReadIds(
        existing.map((n) => n.id),
        userId
      );
      await savePersistedNotificationReadAll(userId);
      return apiRequest('/notifications/read-all', { method: 'POST' });
    },
    onMutate: async () => {
      queryClient.setQueriesData<AppNotificationItem[]>({ queryKey: ['notifications'] }, (old = []) =>
        old.map((n) => ({ ...n, read: true }))
      );
    },
    onSuccess: () => {
      queryClient.setQueriesData<AppNotificationItem[]>({ queryKey: ['notifications'] }, (old = []) =>
        old.map((n) => ({ ...n, read: true }))
      );
    },
  });
}

export function useSendTestNotificationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await apiRequest<{ data: AppNotificationItem }>('/notifications/test', {
        method: 'POST',
      });
      await dispatchSystemNotification(res.data.title, res.data.body);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}
