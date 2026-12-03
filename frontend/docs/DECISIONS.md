# Architecture & Technical Decisions — Relais Diaspora Frontend

1. **Architecture modulaire stricte**
   - Chaque domaine métier (`auth`, `requests`, `offers`, `missions`, `messaging`, `moderation`, `payments`, `admin`) est isolé sous `src/modules/<module>/` avec `pages/`, `components/`, `api/`, `schemas/`, `types.ts` et un point d'entrée unique `index.ts`.
   - Aucun module n'importe un fichier interne d'un autre module : les échanges passent uniquement par `index.ts`, `src/types/`, `src/services/` et `src/components/`.

2. **Double mode API réelle / Mock Service Worker (`VITE_USE_MOCKS`)**
   - `VITE_USE_MOCKS=true` démarre MSW (`src/services/mocks/browser.ts`) pour permettre le développement et les tests E2E complets sans backend.
   - `VITE_USE_MOCKS=false` envoie les requêtes vers `VITE_API_BASE_URL` (`/api/v1` via Nginx/Vite proxy).

3. **Gestion sécurisée des jetons en mémoire**
   - Conformément à la section 6, aucun jeton d'accès n'est écrit dans `localStorage` ou `sessionStorage`. Le jeton Sanctum vit en mémoire dans `src/services/auth.ts` (avec bascule transparente si un backend futur émet un cookie `httpOnly` + CSRF).

4. **Compression & purge EXIF côté client**
   - Avant tout upload de preuve photo ou justificatif (`src/lib/imageCompression.ts`), l'image est redimensionnée (max 1280 px) et ré-encodée via `<canvas>` en JPEG/WebP qualité 0.8, supprimant ainsi toutes les métadonnées EXIF (géolocalisation GPS, modèle d'appareil) côté client avant même l'envoi réseau, tout en réduisant le poids sur réseaux lents.

5. **File d'attente hors ligne & cache PWA**
   - Les missions et messages déjà chargés sont mis en cache dans IndexedDB (`idb`) et via Workbox (`NetworkFirst` pour l'API, `StaleWhileRevalidate` pour les images, `Precache` pour l'App Shell).
   - Les écritures hors ligne (envoi de message, brouillon de demande) sont stockées dans une file d'attente IndexedDB et rejouées automatiquement à l'événement `online`.

6. **Dépendances ajoutées (légères et justifiées)**
   - `zustand` : store UI léger (thème, file hors ligne, notification toast, session mémoire) sans boilerplate Redux.
   - `react-hook-form` + `@hookform/resolvers` + `zod` : validation déclarative stricte et performante des formulaires sans re-rendus superflus.
   - `i18next` + `react-i18next` : internationalisation FR (défaut) / EN complète sans chaîne UI en dur.
   - `msw` (dev) : interception réseau standard Service Worker / Node pour tests réalistes sans backend.
   - `openapi-typescript` (dev) : génération des types TypeScript directement depuis `docs/api/openapi.yaml`.
   - `prettier` (dev) : formatage cohérent du code TypeScript/TSX.

7. **Accessibilité & Thème (Clair / Sombre)**
   - Palette fidèle aux 23 maquettes (vert sauge apaisant `#cce5cf`, cartes blanches contrastées `#ffffff`, noir `#0b0b0b`, accent orange `#f94e06`) avec variante sombre accessible (`#0b110d` / `#141c17`), focus visible, labels ARIA et respect de `prefers-reduced-motion`.
