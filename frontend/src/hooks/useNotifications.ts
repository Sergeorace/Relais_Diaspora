import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getPersistedNotificationReadState,
  savePersistedNotificationReadAll,
  savePersistedNotificationReadIds,
} from '../lib/offlineStore';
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
  return useQuery<AppNotificationItem[]>({
    queryKey: ['notifications'],
    queryFn: async () => {
      try {
        const [res, persisted] = await Promise.all([
          apiRequest<{ data: AppNotificationItem[] }>('/notifications'),
          getPersistedNotificationReadState(),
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
    staleTime: 15_000,
  });
}

export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      await savePersistedNotificationReadIds([id]);
      return apiRequest(`/notifications/${id}/read`, { method: 'POST' });
    },
    onSuccess: (_data, id) => {
      queryClient.setQueryData<AppNotificationItem[]>(['notifications'], (old = []) =>
        old.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
    },
  });
}

export function useMarkAllNotificationsReadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const existing = queryClient.getQueryData<AppNotificationItem[]>(['notifications']) ?? [];
      await savePersistedNotificationReadIds(existing.map((n) => n.id));
      await savePersistedNotificationReadAll();
      return apiRequest('/notifications/read-all', { method: 'POST' });
    },
    onSuccess: () => {
      queryClient.setQueryData<AppNotificationItem[]>(['notifications'], (old = []) =>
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
