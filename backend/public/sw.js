/**
 * Service worker minimal pour l'installation PWA.
 * Stratégie réseau d'abord : le frontend peut étendre ce fichier
 * pour ajouter des caches spécifiques.
 */
self.addEventListener('install', (event) => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') {
        return;
    }

    event.respondWith(fetch(event.request));
});
