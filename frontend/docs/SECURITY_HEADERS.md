# Security Headers & Content-Security-Policy (Nginx)

Ce document précise les en-têtes HTTP attendus du reverse-proxy Nginx (`infra/nginx/default.conf`) pour être pleinement compatibles avec la PWA Relais Diaspora (React + Vite + Workbox + LiveKit + Laravel Reverb).

## En-têtes requis

| En-tête | Valeur recommandée | Justification |
| :--- | :--- | :--- |
| `X-Frame-Options` | `SAMEORIGIN` | Empêche le clickjacking tout en autorisant l'affichage sur même origine. |
| `X-Content-Type-Options` | `nosniff` | Empêche l'interprétation MIME abusive des fichiers uploadés ou statiques. |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Évite de fuiter les paramètres/routes privées vers des domaines tiers. |
| `Permissions-Policy` | `geolocation=(), microphone=(self), camera=(self)` | Autorise micro et caméra uniquement sur la même origine pour les appels WebRTC LiveKit ; désactive la géolocalisation navigateur. |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` *(en HTTPS)* | Force TLS en production. |

## Content-Security-Policy (CSP) compatible

```text
default-src 'self';
script-src 'self';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:;
font-src 'self';
connect-src 'self' ws: wss:;
worker-src 'self';
manifest-src 'self';
object-src 'none';
base-uri 'self';
frame-ancestors 'self';
```

### Notes d'intégration frontend
- **Zéro `dangerouslySetInnerHTML`** : toutes les chaînes utilisateur sont rendues en JSX échappé et validées par Zod.
- **Zéro secret ni token dans `localStorage`** : le jeton d'accès reste en mémoire JS uniquement (`src/services/auth.ts`).
- **Protection PII** : un garde-fou (`sanitizePublicUser`) supprime systématiquement tout champ `email`, `phone`, `phone_encrypted` ou `full_name` sur les objets tiers et avertit en console de développement si l'API en renvoie un.
- **Service Worker & MSW** : `worker-src 'self'` autorise Workbox (`sw.js`) et `mockServiceWorker.js` en environnement de test/mock.
