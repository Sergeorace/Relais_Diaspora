# Relais Diaspora — API Backend

Backend Laravel 13 (PHP 8.6) de la plateforme Relais Diaspora :
missions de services entre clients et prestataires de la diaspora,
avec paiement séquestré, chat temps réel, appel audio/vidéo et
modération.

## Fonctionnalités (cahier des charges)

| # | Fonctionnalité | Branche |
|---|----------------|---------|
| F1 | Comptes : inscription, OTP, rôles, validation intervenants | `serge/relais-diaspora-api` |
| F2 | Courses : articles, budget plafond, lieu, délai, reçu privé | `feature/F2-courses` |
| F3 | Services : catégorie, rendez-vous, compte rendu | `feature/F3-services` |
| F4 | Maisons vides : adresse masquée, candidatures, rapports photo | `feature/F4-maisons` |
| F5 | Construction : lieu du chantier, preuves photo datées | `feature/F5-construction` |
| F6 | Offres : prix/délai, choix client | `feature/F6-offres` |
| F7 | Suivi : cycle de vie complet, preuve, code remise | `feature/F7-suivi`, `feature/F7-suivi-etats` |
| F8 | Remise : code à usage unique (inclus F7) | `feature/F7-suivi` |
| F9 | Chat : Reverb, canal privé `mission.{id}`, historique | `feature/F9-chat` |
| F10 | Détection de contacts : masquage, alerte, restriction, corpus | `feature/F10-detection`, `feature/F10-corpus-detection` |
| F11 | Appel audio/vidéo LiveKit : jeton court, pseudonyme | `feature/F11-appel-audio`, `feature/F11-appel-durcissement` |
| F12 | Paiement séquestré : machine à états, webhook HMAC, OTP, litiges | `feature/F12-paiement`, `feature/F12-paiement-cycle`, `feature/F16-jalons` |
| F13 | Back-office : alertes et litiges | `feature/F13-backoffice` |
| F14 | PWA : manifest + service worker | `feature/F14-pwa` |
| F15 | Notifications Web Push (VAPID) | `feature/F15-push` |
| F16 | Avis et paiements par jalon | `feature/F16-jalons` |
| F17 | Bonus : classifieur Python, appel vidéo, supervision | `feature/F17-bonus` |

## Installation

Prérequis : PHP 8.6+, Composer, PostgreSQL 18, Node.js (optionnel, assets).

```bash
composer install
cp .env.example .env
php artisan key:generate
# Renseigner .env : DB_*, Sanctum, Reverb, LiveKit, VAPID, PSP_*
php artisan migrate --seed
php artisan serve
```

### Temps réel (Reverb)

```bash
php artisan reverb:start
```

Variables : `REVERB_APP_ID`, `REVERB_APP_KEY`, `REVERB_APP_SECRET`,
`REVERB_HOST`, `REVERB_PORT`, `REVERB_SCHEME` (voir `.env.example`).

### Tests

```bash
php artisan test          # suite complète (sqlite :memory:)
php artisan test --filter=PaymentCycleTest
```

### Classifieur Python (bonus F17)

```bash
cd ml
pip install -r requirements.txt
python contact_classifier.py --eval   # rappel / précision du corpus
```

## Variables d'environnement principales

| Variable | Rôle |
|----------|------|
| `DB_*` | PostgreSQL |
| `SANCTUM_STATEFUL_DOMAINS` | domaines SPA |
| `REVERB_*` | serveur WebSocket |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | appels audio/vidéo |
| `LIVEKIT_TOKEN_TTL` | durée jeton appel (défaut 300 s) |
| `LIVEKIT_TURN_*` | relais TURN (côté serveur LiveKit) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web Push |
| `PSP_WEBHOOK_SECRET` | signature HMAC du webhook paiement |
| `PAYMENT_SIMULATOR_SCENARIO` | `success` / `failure` / `delay` / `replay` |
| `PAYMENT_CONFIRMATION_TTL` | durée code OTP paiement (min) |
| `PAYMENT_DISPUTE_DELAY_HOURS` | délai contestation « non reçu » (défaut 72 h) |

## Documentation API

- [`docs/API.md`](docs/API.md) : endpoints, permissions, cycle de paiement
- [`docs/openapi.yaml`](docs/openapi.yaml) : contrat OpenAPI 3.0
  (importable dans Swagger UI, Postman, Insomnia…)

## Points restants

- Docker Compose / conteneurs (exigé par le CDC pour la soutenance)
- Enregistrement des versions exactes des dépendances (CDC §05)
- `lang/` : fichiers de traduction non commités (à trier)
