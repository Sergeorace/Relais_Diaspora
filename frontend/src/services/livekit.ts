import { Room } from 'livekit-client';

export interface LiveKitConnection {
  room: Room | null;
  isMocked: boolean;
  setMicMuted: (muted: boolean) => Promise<void>;
  disconnect: () => Promise<void>;
}

/**
 * Connecte l'appel audio/vidéo via livekit-client (ou bascule proprement en mode mock).
 */
export async function connectLiveKitCall(wsUrl: string, token: string): Promise<LiveKitConnection> {
  if (import.meta.env.VITE_USE_MOCKS === 'true' || token.startsWith('mock-')) {
    return {
      room: null,
      isMocked: true,
      setMicMuted: async () => undefined,
      disconnect: async () => undefined,
    };
  }

  const room = new Room({ adaptiveStream: true, dynacast: true });
  try {
    await room.connect(wsUrl, token);
    await room.localParticipant.setMicrophoneEnabled(true);
    return {
      room,
      isMocked: false,
      setMicMuted: async (muted: boolean) => {
        await room.localParticipant.setMicrophoneEnabled(!muted);
      },
      disconnect: async () => {
        await room.disconnect();
      },
    };
  } catch {
    return {
      room: null,
      isMocked: true,
      setMicMuted: async () => undefined,
      disconnect: async () => undefined,
    };
  }
}
