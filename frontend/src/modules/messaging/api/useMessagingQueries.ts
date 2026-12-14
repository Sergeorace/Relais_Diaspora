import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiRequest } from '../../../services/api';
import { getRealtimeClient } from '../../../services/realtime';
import { cacheMissionMessages, readCachedMessages } from '../../../lib/offlineStore';
import type { CallTokenResponse, ChatMessageItem, MessageBackupItem } from '../types';

const CHAT_CHANNEL_NAME = 'relais-diaspora-chat';

/** Message du chat (inclut edited_at et deleted_at depuis domain.ts). */
export type ChatMessageView = ChatMessageItem;

function broadcastChatUpdate(missionId: number): void {
  if (typeof BroadcastChannel !== 'undefined') {
    const ch = new BroadcastChannel(CHAT_CHANNEL_NAME);
    ch.postMessage({ missionId });
    ch.close();
  }
}

export function useMissionMessages(missionId: number | undefined) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!missionId) return;

    let channelRef: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channelRef = new BroadcastChannel(CHAT_CHANNEL_NAME);
      channelRef.onmessage = (event: MessageEvent<{ missionId?: number }>) => {
        if (event.data?.missionId === missionId) {
          void queryClient.invalidateQueries({ queryKey: ['messages', missionId] });
        }
      };
    }

    if (import.meta.env.VITE_USE_MOCKS !== 'true') {
      const echo = getRealtimeClient();
      if (echo) {
        const channel = echo.private(`mission.${missionId}`);
        channel.listen('.message.sent', () => {
          void queryClient.invalidateQueries({ queryKey: ['messages', missionId] });
        });
        channel.listen('MessageSent', () => {
          void queryClient.invalidateQueries({ queryKey: ['messages', missionId] });
        });
        channel.listen('.messages.read', () => {
          void queryClient.invalidateQueries({ queryKey: ['messages', missionId] });
        });
        channel.listen('MessagesRead', () => {
          void queryClient.invalidateQueries({ queryKey: ['messages', missionId] });
        });
        return () => {
          channelRef?.close();
          echo.leave(`mission.${missionId}`);
        };
      }
    }

    return () => {
      channelRef?.close();
    };
  }, [missionId, queryClient]);

  return useQuery<ChatMessageView[]>({
    queryKey: ['messages', missionId],
    enabled: Boolean(missionId),
    refetchInterval: import.meta.env.VITE_USE_MOCKS === 'true' ? false : 4000,
    queryFn: async () => {
      if (!missionId) return [];
      try {
        const res = await apiRequest<{ data: ChatMessageView[] }>(
          `/missions/${missionId}/messages`
        );
        await cacheMissionMessages(missionId, res.data);
        return res.data;
      } catch (err) {
        if (err instanceof ApiError) throw err;
        const cached = await readCachedMessages(missionId);
        if (cached.length > 0) return cached;
        throw err;
      }
    },
  });
}

export function useSendMessageMutation(missionId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { body: string; attachment_url?: string | null }) => {
      return apiRequest<{ data: ChatMessageItem; moderated?: boolean }>(
        `/missions/${missionId}/messages`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
    },
    onSuccess: (res) => {
      queryClient.setQueryData<ChatMessageItem[]>(['messages', missionId], (old = []) =>
        old.some((m) => m.id === res.data.id) ? old : [...old, res.data]
      );
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      broadcastChatUpdate(missionId);

      if (import.meta.env.VITE_USE_MOCKS === 'true' && !res.moderated) {
        window.setTimeout(() => {
          void apiRequest<{ data: ChatMessageItem | null }>(`/missions/${missionId}/peer-reply`, {
            method: 'POST',
          })
            .then(() => {
              void queryClient.invalidateQueries({ queryKey: ['messages', missionId] });
              void queryClient.invalidateQueries({ queryKey: ['notifications'] });
              broadcastChatUpdate(missionId);
            })
            .catch(() => undefined);
        }, 1200);
      }
    },
  });
}

/** Modifie le texte d'un message envoyé par l'utilisateur. */
export function useEditMessageMutation(missionId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { messageId: number | string; body: string }) => {
      return apiRequest<{ data: ChatMessageView }>(
        `/missions/${missionId}/messages/${payload.messageId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ body: payload.body }),
        }
      );
    },
    onSuccess: (res) => {
      queryClient.setQueryData<ChatMessageView[]>(['messages', missionId], (old = []) =>
        old.map((m) => (m.id === res.data.id ? res.data : m))
      );
      broadcastChatUpdate(missionId);
    },
  });
}

/** Supprime un message envoyé par l'utilisateur (il reste affiché comme « Message supprimé »). */
export function useDeleteMessageMutation(missionId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (messageId: number | string) => {
      return apiRequest<{ data: ChatMessageView }>(
        `/missions/${missionId}/messages/${messageId}`,
        { method: 'DELETE' }
      );
    },
    onSuccess: (res) => {
      queryClient.setQueryData<ChatMessageView[]>(['messages', missionId], (old = []) =>
        old.map((m) => (m.id === res.data.id ? res.data : m))
      );
      broadcastChatUpdate(missionId);
    },
  });
}

export function useCallTokenMutation(missionId: number) {
  return useMutation({
    mutationFn: async (kind: 'audio' | 'video') => {
      return apiRequest<CallTokenResponse>(`/missions/${missionId}/call-token`, {
        method: 'POST',
        body: JSON.stringify({ kind }),
      });
    },
  });
}

export function useMissionMessageBackups(missionId: number | undefined, enabled = true) {
  return useQuery<MessageBackupItem[]>({
    queryKey: ['message-backups', missionId],
    enabled: Boolean(missionId) && enabled,
    queryFn: async () => {
      const res = await apiRequest<{ data: MessageBackupItem[] }>(
        `/missions/${missionId}/message-backups`
      );
      return res.data;
    },
  });
}