import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { getAccessToken } from './auth';

declare global {
  interface Window {
    Pusher?: typeof Pusher;
  }
}

let echoInstance: Echo<'reverb'> | null = null;
let echoToken: string | null = null;

/**
 * Initialise Laravel Echo (protocole Pusher / Reverb) lorsque le temps réel serveur est actif.
 */
export function getRealtimeClient(): Echo<'reverb'> | null {
  if (import.meta.env.VITE_USE_MOCKS === 'true' || typeof window === 'undefined') {
    return null;
  }
  const currentToken = getAccessToken();
  if (echoInstance && echoToken === currentToken) return echoInstance;
  if (echoInstance && echoToken !== currentToken) {
    echoInstance.disconnect();
    echoInstance = null;
  }

  try {
    window.Pusher = Pusher;
    const isHttps = window.location.protocol === 'https:';
    const scheme = import.meta.env.VITE_REVERB_SCHEME || (isHttps ? 'https' : 'http');
    const inferredPort = window.location.port
      ? Number(window.location.port)
      : scheme === 'https'
        ? 443
        : 80;
    const port = Number(import.meta.env.VITE_REVERB_PORT || inferredPort);

    echoToken = currentToken;
    echoInstance = new Echo({
      broadcaster: 'reverb',
      key: import.meta.env.VITE_REVERB_APP_KEY || 'relais-reverb-key',
      wsHost: import.meta.env.VITE_REVERB_HOST || window.location.hostname,
      wsPort: port,
      wssPort: port,
      forceTLS: scheme === 'https',
      enabledTransports: ['ws', 'wss'],
      authEndpoint: '/api/broadcasting/auth',
      auth: {
        headers: {
          Authorization: `Bearer ${getAccessToken() || ''}`,
        },
      },
    });
    return echoInstance;
  } catch {
    return null;
  }
}

export function disconnectRealtime(): void {
  if (echoInstance) {
    echoInstance.disconnect();
    echoInstance = null;
  }
}
