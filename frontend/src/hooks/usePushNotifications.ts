import { useState } from 'react';
import { apiRequest } from '../services/api';
import { useAppStore } from '../lib/store';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function usePushNotifications() {
  const pushEnabled = useAppStore((s) => s.pushEnabled);
  const setPushEnabled = useAppStore((s) => s.setPushEnabled);
  const [subscribing, setSubscribing] = useState(false);

  const subscribe = async (): Promise<boolean> => {
    setSubscribing(true);
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          return false;
        }
      }

      let endpoint = `https://push.relais-diaspora.local/${Date.now()}`;
      let p256dh = 'mock-p256dh';
      let auth = 'mock-auth';

      const vapidKey = import.meta.env.VITE_VAPID_PUBLIC_KEY;
      if (vapidKey && 'serviceWorker' in navigator && 'PushManager' in window) {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
        });
        const json = sub.toJSON();
        endpoint = sub.endpoint;
        p256dh = json.keys?.p256dh ?? p256dh;
        auth = json.keys?.auth ?? auth;
      }

      await apiRequest('/push/subscribe', {
        method: 'POST',
        body: JSON.stringify({ endpoint, keys: { p256dh, auth } }),
      });

      setPushEnabled(true);
      return true;
    } catch {
      return false;
    } finally {
      setSubscribing(false);
    }
  };

  return { pushEnabled, subscribing, subscribe };
}
