import { Room } from 'livekit-client';

export interface LiveKitConnection {
  room: Room | null;
  isMocked: boolean;
  localStream: MediaStream | null;
  setMicMuted: (muted: boolean) => Promise<void>;
  setCameraEnabled: (enabled: boolean) => Promise<void>;
  disconnect: () => Promise<void>;
}

async function acquireBrowserMedia(video: boolean): Promise<MediaStream | null> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return null;
  }
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: true, video });
  } catch {
    if (video) {
      try {
        return await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      } catch {
        return null;
      }
    }
    return null;
  }
}

function stopMediaStream(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

/**
 * Connecte l'appel audio/vidéo via livekit-client (ou flux WebRTC local en mode démo).
 */
export async function connectLiveKitCall(
  wsUrl: string,
  token: string,
  kind: 'audio' | 'video' = 'audio'
): Promise<LiveKitConnection> {
  const wantsVideo = kind === 'video';

  if (import.meta.env.VITE_USE_MOCKS === 'true' || token.startsWith('mock-')) {
    const localStream = await acquireBrowserMedia(wantsVideo);
    return {
      room: null,
      isMocked: true,
      localStream,
      setMicMuted: async (muted: boolean) => {
        localStream?.getAudioTracks().forEach((t) => {
          t.enabled = !muted;
        });
      },
      setCameraEnabled: async (enabled: boolean) => {
        localStream?.getVideoTracks().forEach((t) => {
          t.enabled = enabled;
        });
      },
      disconnect: async () => {
        stopMediaStream(localStream);
      },
    };
  }

  const room = new Room({ adaptiveStream: true, dynacast: true });
  try {
    await room.connect(wsUrl, token);
    await room.localParticipant.setMicrophoneEnabled(true);
    if (wantsVideo) {
      await room.localParticipant.setCameraEnabled(true);
    }
    return {
      room,
      isMocked: false,
      localStream: null,
      setMicMuted: async (muted: boolean) => {
        await room.localParticipant.setMicrophoneEnabled(!muted);
      },
      setCameraEnabled: async (enabled: boolean) => {
        await room.localParticipant.setCameraEnabled(enabled);
      },
      disconnect: async () => {
        await room.disconnect();
      },
    };
  } catch {
    const localStream = await acquireBrowserMedia(wantsVideo);
    return {
      room: null,
      isMocked: true,
      localStream,
      setMicMuted: async (muted: boolean) => {
        localStream?.getAudioTracks().forEach((t) => {
          t.enabled = !muted;
        });
      },
      setCameraEnabled: async (enabled: boolean) => {
        localStream?.getVideoTracks().forEach((t) => {
          t.enabled = enabled;
        });
      },
      disconnect: async () => {
        stopMediaStream(localStream);
      },
    };
  }
}
