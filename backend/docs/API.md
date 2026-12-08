# API Relais Diaspora

Base : `/api` — Authentification : `Authorization: Bearer <token Sanctum>`
sauf mention contraire. Rôles : `client`, `prestataire`, `responsable`, `admin`.

## Authentification et OTP

| Méthode | Route | Permission | Description |
|---------|-------|-----------|-------------|
| POST | `/register` | public (throttle 3/min) | Inscription |
| POST | `/verify-otp` | public (throttle 5/min) | Vérification code OTP |
| POST | `/resend-otp` | public (throttle 3/min) | Renvoyer l'OTP |
| POST | `/login` | public (throttle 5/min) | Connexion → token |
| POST | `/logout` | auth | Révocation du token |
| GET | `/user` | auth | Utilisateur connecté + rôles |

## Demandes de service (`requests`)

Types : `course`, `service`, `maison`, `construction`.

| Méthode | Route | Permission | Description |
|---------|-------|-----------|-------------|
| GET | `/requests` | `requests.view` | Liste des miennes (?type=) |
| POST | `/requests` | `requests.create` | Créer une demande |
| GET | `/requests/{id}` | `requests.view` | Détail |
| PUT | `/requests/{id}` | `requests.update` | Modifier (selon statut) |
| DELETE | `/requests/{id}` | `requests.delete` | Supprimer |
| GET | `/requests/open` | `requests.view` | Demandes ouvertes (prestataires) |
| GET | `/requests/{id}/address` | `requests.view` | Adresse maison (révélée après choix) |

Champs par type : `course` → `request_items`, `budget_plafond`,
`course_location`, `course_deadline` ; `service` → `service_category`,
`service_appointment` ; `maison` → `house_address` (masquée),
`house_period` ; `construction` → `construction_location`.

## Offres et missions

| Méthode | Route | Permission | Description |
|---------|-------|-----------|-------------|
| POST | `/offers` | `offers.create` | Offre prestataire (prix, délai) |
| GET | `/requests/{requestId}/offers` | `offers.view` | Offres reçues |
| PUT | `/requests/{requestId}/offers/{offerId}/accept` | `offers.view` | Accepter → mission |
| POST | `/offers/{offerId}/mission` | `offers.view` | Créer la mission |
| PUT | `/missions/{id}/start` | `services.manage` | Démarrer (prestataire) |
| PUT | `/missions/{id}/en-route` | `services.manage` | En route |
| PUT | `/missions/{id}/complete` | `services.manage` | Terminer (preuve requise) |
| PUT | `/missions/{id}/confirm` | `requests.update` | Confirmer (client) |
| PUT | `/missions/{id}/cancel` | participants | Annuler (avant preuve) |

Cycle mission : `en_attente → en_cours → en_route → attente_confirmation
→ livree → terminee` (+ `annulee`).

## Preuves et remise

| Méthode | Route | Permission | Description |
|---------|-------|-----------|-------------|
| POST | `/missions/{id}/proof` | `services.manage` | Dépôt preuve (privé) |
| GET | `/missions/{id}/proof` | `requests.view` | Preuve (client) |
| POST | `/missions/{id}/handover-code` | `requests.update` | Code remise 6 chiffres (10 min, 5 essais) |
| POST | `/missions/{id}/verify-handover` | `services.manage` | Vérifier le code → `livree` |
| POST | `/missions/{id}/receipt` | `services.manage` | Reçu d'achat (course) |
| GET | `/missions/{id}/receipt` | `requests.view` | Reçu (client) |
| POST | `/missions/{id}/report` | `services.manage` | Compte rendu (service) |
| GET | `/missions/{id}/report` | `requests.view` | Compte rendu (client) |
| POST | `/missions/{id}/house-reports` | `services.manage` | Rapport photo (maison) |
| GET | `/missions/{id}/house-reports` | `requests.view` | Rapports (client) |
| GET | `/missions/{id}/house-reports/{rid}/photo` | `requests.view` | Photo d'un rapport |
| POST`/GET | `/missions/{id}/site-reports[/{rid}/photo]` | idem | Preuves chantier (construction) |

## Chat

| Méthode | Route | Permission | Description |
|---------|-------|-----------|-------------|
| POST | `/missions/{id}/messages` | `messages.send` (throttle 30/min) | Envoyer (détection contacts) |
| GET | `/missions/{id}/messages` | `messages.send` | Historique paginé |

WebSocket : Reverb, canal privé `private-mission.{id}`
(auth `POST /api/broadcasting/auth`).

## Appels audio/vidéo

| Méthode | Route | Permission | Description |
|---------|-------|-----------|-------------|
| POST | `/missions/{id}/call/token` | `messages.send` (throttle 10/min) | Jeton LiveKit 300 s, identité pseudonyme `m{id}-client|provider`, sources camera+micro, sans enregistrement |

## Paiement (CDC 04B)

Cycle : `initie → attente_fonds → sequestre → versement_envoye →
attente_confirmation → cloture` (+ `echoue`, `conteste`, `rembourse`).

| Méthode | Route | Permission | Description |
|---------|-------|-----------|-------------|
| POST | `/missions/{id}/payments` | `payments.create` | Initier (montant = offre, ou jalon `{milestone, amount}`) |
| GET | `/missions/{id}/payments` | `payments.view` | Paiements de la mission |
| GET | `/payments` | `payments.view` | Mes paiements (payeur/payé) |
| GET | `/payments/{id}` | `payments.view` | Détail + journal des écritures |
| POST | `/payments/{id}/request-confirmation` | `payments.view` | Bénéficiaire : OTP de réception |
| POST | `/payments/{id}/confirm-receipt` | `payments.view` | Bénéficiaire : `{code}` → clôture |
| POST | `/payments/{id}/dispute` | `payments.view` | Contester (`{reason}`) |
| POST | `/payments/{id}/resolve-dispute` | `disputes.manage` | `{decision: release|refund, resolution}` |

### Webhook prestataire simulé (public, HMAC)

`POST /api/webhooks/psp` — headers `X-PSP-Timestamp` (±300 s) et
`X-PSP-Signature` = `HMAC_SHA256(secret, timestamp + "." + body)`.

Body : `{ "reference": "SIM-…", "event": "funds_confirmed|funds_failed|transfer_sent", "event_id": "…" }`.
Idempotent : un `event_id` rejoué ou un état incompatible = sans effet.

Scénarios du simulateur (`PAYMENT_SIMULATOR_SCENARIO`) :
`success`, `failure`, `delay` (attente webhook manuel), `replay` (double envoi).

## Back-office et supervision

| Méthode | Route | Permission | Description |
|---------|-------|-----------|-------------|
| GET | `/providers/pending`, `/providers/profiles/{id}` | `providers.validate` | Validation intervenants |
| PUT | `/providers/profiles/{id}/approve|reject` | `providers.validate` | Décision |
| POST/GET | `/provider/identity-document` | `services.manage` | Pièce d'identité (privé) |
| GET | `/providers/profiles/{id}/identity-document` | `providers.validate` | Téléchargement |
| GET/PUT | `/alerts`, `/alerts/{id}` | `alerts.manage` | Alertes modération |
| POST/GET | `/missions/{id}/disputes`, `/disputes`, `PUT /disputes/{id}` | participants / `disputes.manage` | Litiges mission |
| GET | `/supervision` | `dashboard.view` | Tableau de bord agrégé |

## Notifications push

| Méthode | Route | Permission | Description |
|---------|-------|-----------|-------------|
| POST | `/push-subscriptions` | auth | Enregistrer un abonnement |
| GET | `/push-subscriptions` | auth | Mes abonnements |
| DELETE | `/push-subscriptions/{id}` | auth | Supprimer |

## Avis

| Méthode | Route | Permission | Description |
|---------|-------|-----------|-------------|
| POST | `/missions/{id}/reviews` | `requests.update` | Noter (après clôture) |
| GET | `/missions/{id}/review` | `requests.view` | Consulter l'avis |

## Cycle de paiement détaillé

1. `POST /missions/{id}/payments` → `initie` → `attente_fonds` →
   webhook `funds_confirmed` → `sequestre`.
2. Mission exécutée ; `verify-handover` (code client) →
   `versement_envoye`.
3. Bénéficiaire `request-confirmation` → `attente_confirmation` + OTP.
4. `confirm-receipt {code}` → `cloture` + `receipt_reference`.
5. Contestation : `sequestre` (tout moment) ou `attente_confirmation`
   après `PAYMENT_DISPUTE_DELAY_HOURS` (défaut 72 h) → `conteste` ;
   le responsable tranche `release` (clôture) ou `refund` (rembourse).

Le journal `payment_entries` est immuable (aucune modification ni
suppression possible).
