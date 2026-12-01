# Relais Diaspora — Plateforme PWA de Services & Missions à Distance

> **Une application web progressive (PWA) pour commander, suivre et payer à distance des courses et des services au pays, sans jamais échanger ses contacts.**

## Fiche du Binôme (Simplon.co · ADN Golfe 1 · Lomé, Togo)

| Champ | Information |
| :--- | :--- |
| **Apprenant A** | **Amélé Rolande GOLI** *(Pilote Back-end J1–J4 · Pilote Front-end J5–J8)* |
| **Apprenant B** | **Serge Orace** *(Pilote Front-end J1–J4 · Pilote Back-end J5–J8)* |
| **Commanditaire / Formateur** | **GBADAMASSI Abdou-Akim** |
| **Date de lancement (J1)** | 31 novembre 2026 |
| **Date de soutenance (J8)** | 08 décembre 2026 |
| **Référentiel** | Titre Concepteur Développeur d'Applications — RNCP37873 |

---

## Lancement en une seule commande

```bash
cp .env.example .env
docker compose up -d --build
```

Services exposés sur le réseau `edge` uniquement :
- **PWA React & API Laravel (via WAF ModSecurity + Nginx)** : `http://localhost` (ou `https://localhost` en TLS)
- **Documentation interactive OpenAPI / Swagger UI** : `http://localhost/docs`
- **Serveur WebRTC LiveKit (appels audio & vidéo sans numéro)** : `ws://localhost:7880`

Les réseaux internes `app` et `data` (`internal: true`) sont strictement cloisonnés : PostgreSQL 18, Redis, l'API Laravel, Reverb, le Worker, le Simulateur PSP et le Classifieur NLP Python ne publient aucun port vers l'extérieur.

---

## Comptes de Démonstration (Données fictives)

| Rôle | Email | Mot de passe | Code OTP simulé | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Client (Diaspora)** | `akouvi.montreal@example.test` | `Diaspora@2026!` | `123456` | Publier des demandes (4 types), choisir une offre, discuter, appeler, payer en séquestre |
| **Intervenant (Lomé)** | `koffi.lome@example.test` | `Relais@2026!` | `123456` | Proposer des offres, déclarer les étapes avec photos sans EXIF, saisir le code de remise |
| **Responsable** | `afi.responsable@example.test` | `Moderation@2026!` | `123456` | Valider les comptes intervenants, traiter les alertes de contournement et arbitrer les litiges |
| **Administrateur** | `admin@relais-diaspora.test` | `Admin@2026!` | `123456` | Paramétrer les seuils (récidive, litige 72 h), consulter le tableau de supervision |

---

## Architecture & Arborescence

```text
Relais-Diaspora/
├── backend/                  # API Laravel 13 (PHP 8.4) — Monolithe modulaire en couches
│   ├── app/Modules/
│   │   ├── Identity/         # Comptes, rôles, OTP simulé, conformité Loi n° 2019-014
│   │   ├── Requests/         # Moteur unifié (course, service, maison, construction) + offres + suivi + remise
│   │   ├── Messaging/        # Chat filtré temps réel (Reverb) + Appels WebRTC (LiveKit)
│   │   ├── Moderation/       # Détection contournement, corpus 80 msgs, récidive, alertes, litiges
│   │   └── Payment/          # Séquestre machine à états (1..6), ledger FCFA, webhooks HMAC, jalons
├── frontend/                 # PWA React 19 + TypeScript + Vite + Tailwind + Workbox + IndexedDB
├── nlp-service/              # Micro-service Python FastAPI (F17 Bonus : classifieur NLP hybride)
├── simulator/                # Simulateur de prestataire de paiement (succès, échec, retard, rejeu HMAC)
├── infra/
│   ├── nginx/                # Reverse proxy SPA + API + WebSocket Reverb + Swagger UI
│   ├── waf/                  # ModSecurity + OWASP CRS 4.25 (règles & exclusions justifiées)
│   └── livekit/              # Configuration serveur LiveKit & TURN
├── docs/
│   ├── conception/           # Dossier complet : Personas, MCD/MLD, Diagrammes, STRIDE, 4 ADR, Maquettes
│   ├── api/                  # openapi.yaml + collections Postman & Bruno
│   ├── rapports/             # Rapport officiel (.pdf) et Présentation Soutenance (.pptx)
│   └── pedagogie/            # Journaux de bord individuels, fiches de veille, guide utilisateur
├── docker-compose.yml        # Orchestration 3 réseaux cloisonnés (edge, app, data)
└── .github/workflows/ci.yml  # Pipeline CI/CD (Pint, Larastan, ESLint, Pest, Vitest, Playwright, gitleaks, Trivy)
```

---

## Workflow Git du Binôme

Chaque module fait l'objet d'une branche dédiée avec relecture croisée et fusion contrôlée (`--no-ff`) sur `main` :
1. `feat/j1-conception-architecture`
2. `feat/j2-docker-waf-ci`
3. `feat/j2-socle-laravel-pwa`
4. `feat/j3-moteur-demandes-offres`
5. `feat/j4-suivi-missions-remise`
6. `feat/j5-chat-detection-nlp`
7. `feat/j6-paiement-sequestre-litiges`
8. `feat/j7-appels-livekit-supervision`
9. `feat/j8-tests-livrables-rapports`
