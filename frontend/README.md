# Relais Diaspora — Frontend PWA

Application web progressive (React + TypeScript strict + Vite + Tailwind CSS) permettant à la diaspora de commander, suivre et payer en séquestre FCFA des missions au pays, sans jamais exposer de coordonnées personnelles.

## Prérequis
- Node.js 20+ (recommandé : Node 24)
- npm 10+

## Installation
```bash
cd frontend
cp .env.example .env
npm install
```

## Variables d'environnement (`frontend/.env`)
| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | `/api/v1` | Préfixe de l'API REST Laravel |
| `VITE_USE_MOCKS` | `false` | Active le serveur mock MSW (`true` pour fonctionner sans backend) |
| `VITE_REVERB_APP_KEY` | `relais-reverb-key` | Clé publique WebSocket Reverb |
| `VITE_REVERB_HOST` | `localhost` | Hôte Reverb |
| `VITE_REVERB_PORT` | `80` | Port WebSocket |
| `VITE_REVERB_SCHEME` | `http` | `http` ou `https` |
| `VITE_LIVEKIT_WS_URL` | `ws://localhost:7880` | URL WebSocket LiveKit WebRTC |
| `VITE_VAPID_PUBLIC_KEY` | `demo_vapid_public_key_replace_in_prod` | Clé publique Web Push VAPID |

## Scripts disponibles
| Commande | Description |
| :--- | :--- |
| `npm run dev` | Lance Vite avec rechargement à chaud (`http://localhost:5173`) |
| `npm run build` | Vérifie TypeScript (`tsc -b`) et compile le bundle PWA (`dist/`) |
| `npm run preview` | Prévisualise le build de production localement |
| `npm run typecheck` | Contrôle de typage strict (`tsc --noEmit`) |
| `npm run lint` | Analyse ESLint |
| `npm run format` | Formate le code avec Prettier |
| `npm run generate:api-types` | Régénère `src/types/openapi.ts` depuis `../docs/api/openapi.yaml` |
| `npm run test` | Exécute les tests unitaires Vitest + Testing Library + MSW |
| `npm run test:e2e` | Exécute les parcours E2E Playwright |

## Mode Mock (MSW) & Comptes de démonstration
Avec `VITE_USE_MOCKS=true`, toutes les routes API (`/auth/*`, `/requests/*`, `/offers/*`, `/missions/*`, `/messages/*`, `/payments/*`, `/moderation/*`, `/admin/*`) sont interceptées par MSW :
- **Client** : `akouvi@exemple.org` (ou `akouvi.montreal@example.test`) / `Diaspora@2026!`
- **Intervenant** : `koffi.lome@example.test` / `Relais@2026!`
- **Admin / Modérateur** : `admin@relais-diaspora.test` / `Admin@2026!`
- **Code OTP simulé** : `123456`

## Documentation complémentaire
- [docs/DECISIONS.md](./docs/DECISIONS.md) : choix d'architecture et dépendances
- [docs/API_QUESTIONS.md](./docs/API_QUESTIONS.md) : écarts / précisions par rapport au contrat OpenAPI
- [docs/SECURITY_HEADERS.md](./docs/SECURITY_HEADERS.md) : en-têtes CSP attendus côté Nginx
