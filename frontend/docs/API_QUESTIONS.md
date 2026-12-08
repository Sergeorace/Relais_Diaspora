# API Questions & Clarifications — Relais Diaspora Frontend

Ce document recense les écarts ou zones d'ambiguïté constatés lors de l'alignement du frontend avec le contrat OpenAPI (`docs/api/openapi.yaml`) et les 23 maquettes d'écrans.

1. **Emplacement du fichier OpenAPI**
   - La consigne mentionnait `backend/openapi.yaml`, mais dans le dépôt le contrat officiel se trouve à `docs/api/openapi.yaml`. Les types ont été générés depuis `../docs/api/openapi.yaml` sans modifier `backend/`.

2. **Authentification sans `localStorage` & Refresh Token**
   - `POST /auth/login` et `POST /auth/verify-otp` renvoient un jeton Sanctum dans le corps JSON (`token`) et non un cookie `httpOnly` + endpoint `/auth/refresh`.
   - **Choix côté frontend (mock & réel)** : le jeton d'accès est conservé **exclusivement en mémoire** (`src/services/auth.ts` + état Zustand en mémoire, jamais en `localStorage`). En attente d'un endpoint `/auth/refresh` avec cookie `httpOnly`, une actualisation complète de page nécessite une reconnexion (ou un ré-appel mock en mode `VITE_USE_MOCKS=true`).

3. **Demandes & Offres : modification, annulation et liste des offres**
   - `openapi.yaml` documente `GET /requests`, `POST /requests`, `GET /requests/{id}`, `POST /requests/{id}/offers`, `POST /offers/{id}/accept`, mais ne précise pas explicitement :
     - `PATCH /requests/{id}` / `POST /requests/{id}/cancel` (annulation/modification d'une demande publiée),
     - `GET /offers/mine` et `PATCH /offers/{id}` (pour les écrans Intervenant « Mes offres » et « Modifier mon offre »),
     - `GET /requests/{id}/offers` (si les offres sont retournées imbriquées dans `GET /requests/{id}` ou via un endpoint dédié).
   - **Mock appliqué** : MSW fournit `GET /requests/{id}`, `PATCH /requests/{id}`, `POST /requests/{id}/cancel`, `GET /offers/mine`, `PATCH /offers/{id}` et inclut `offers[]` dans `GET /requests/{id}`.

4. **Suivi de construction par jalons (Maquette page 9)**
   - La table `milestones` existe dans le schéma SQL, mais aucun endpoint dédié `POST /missions/{id}/milestones/{milestoneId}/validate` ou `request-correction` n'est détaillé dans `openapi.yaml`.
   - **Mock appliqué** : MSW expose `POST /missions/{id}/milestones/{milestoneId}/validate` et `POST /missions/{id}/milestones/{milestoneId}/correction`.

5. **Paiement : taux de change, frais et historique/reçus (Maquettes pages 7, 14, 18)**
   - `POST /payments` initie le séquestre en `amount_xof`, mais `openapi.yaml` ne spécifie pas d'endpoint `GET /payments` (historique des paiements/gains) ni `GET /payments/quote` (taux de change EUR/USD/CAD → FCFA et frais).
   - **Mock appliqué** : MSW fournit `GET /payments` et `GET /payments/{id}/receipt` ainsi qu'un calcul déterministe des frais (5 %, min. 500 FCFA) et taux indicatif figé.

6. **Administration complète (Maquettes pages 16, 17, 18, 19, 20, 23)**
   - `openapi.yaml` couvre `/moderation/dashboard`, `/moderation/intervenants/{id}/verify` et `/moderation/disputes/{id}/resolve`, mais pas encore :
     - `POST /moderation/alerts/{id}/action` (`restrict` | `warn` | `dismiss`),
     - `GET /admin/users`, `PATCH /admin/users/{id}/role`, `POST /admin/users/{id}/unrestrict`,
     - `GET /admin/settings` & `PUT /admin/settings`,
     - `GET /admin/ledger` (journal des écritures en lecture seule).
   - **Mock appliqué** : ces routes sont simulées proprement dans MSW (`src/services/mocks/handlers.ts`) sans jamais exposer `email` ni `phone` d'un tiers.

7. **Vérification d'identité prestataire (upload pièce)**
   - L'endpoint dédié à l'upload de pièce d'identité lors de l'inscription intervenant (`POST /auth/kyc-document`) n'est pas listé dans `openapi.yaml`. Simulé dans MSW lors de l'étape 3 d'inscription.
