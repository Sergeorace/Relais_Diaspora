import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
        const res = await apiRequest<{ data: AppNotificationItem[] }>('/notifications');
        return res.data;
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
    mutationFn: (id: number) => apiRequest(`/notifications/${id}/read`, { method: 'POST' }),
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
    mutationFn: () => apiRequest('/notifications/read-all', { method: 'POST' }),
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
