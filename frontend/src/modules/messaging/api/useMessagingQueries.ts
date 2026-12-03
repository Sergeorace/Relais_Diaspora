import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../../services/api';
import { getRealtimeClient } from '../../../services/realtime';
import { cacheMissionMessages, readCachedMessages } from '../../../lib/offlineStore';
import type { CallTokenResponse, ChatMessageItem } from '../types';

export function useMissionMessages(missionId: number | undefined) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!missionId || import.meta.env.VITE_USE_MOCKS === 'true') return;
    const echo = getRealtimeClient();
    if (!echo) return;

    const channel = echo.private(`mission.${missionId}`);
    channel.listen('MessageSent', () => {
      void queryClient.invalidateQueries({ queryKey: ['messages', missionId] });
    });

    return () => {
      echo.leave(`mission.${missionId}`);
    };
  }, [missionId, queryClient]);

  return useQuery<ChatMessageItem[]>({
    queryKey: ['messages', missionId],
    enabled: Boolean(missionId),
    queryFn: async () => {
      if (!missionId) return [];
      try {
        const res = await apiRequest<{ data: ChatMessageItem[] }>(
          `/missions/${missionId}/messages`
        );
        await cacheMissionMessages(missionId, res.data);
        return res.data;
      } catch (err) {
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
      queryClient.setQueryData<ChatMessageItem[]>(['messages', missionId], (old = []) => [
        ...old,
        res.data,
      ]);
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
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
