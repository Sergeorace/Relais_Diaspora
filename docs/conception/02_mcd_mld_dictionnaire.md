# Dossier de Conception — 02. Dictionnaire des Données, MCD & MLD

**SGBD cible :** PostgreSQL 18 (réseau `data` strictement interne)  
**Conformité :** Loi togolaise n° 2019-014 relative à la protection des données à caractère personnel.

---

## 1. Règles Fondamentales de Modélisation

1. **Moteur unifié de demandes :** Une seule table `service_requests` porte les attributs communs des 4 types (`COURSE`, `SERVICE`, `MAISON`, `CONSTRUCTION`) et un champ structuré `details` (`JSONB`) validé côté serveur par des FormRequests dédiées à chaque type.
2. **Confidentialité par conception :** Les tables de réponses API (`UserResource`, `RequestResource`, `MissionResource`) **ne sérialisent jamais** les champs `phone`, `email` ou `address_exact` envers un tiers. L'adresse exacte d'une *maison vide* est stockée dans `private_location` et n'est transmise qu'à l'intervenant dont l'offre a été retenue.
3. **Montants financiers entiers :** Tous les montants sont stockés en `BIGINT` représentant des **FCFA (XOF) entiers** sans virgule flottante.
4. **Journal d'écritures immuable :** `payment_ledger_entries` est une table en **ajout uniquement (append-only)**. Toute modification (`UPDATE`) ou suppression (`DELETE`) est bloquée au niveau applicatif et par trigger PostgreSQL.

---

## 2. Dictionnaire des Données (Entités Principales)

| Table | Colonne | Type SQL | Contrainte | Description |
| :--- | :--- | :--- | :--- | :--- |
| `users` | `id` | `BIGSERIAL` | PK | Identifiant unique |
| | `pseudonym` | `VARCHAR(60)` | NOT NULL, UNIQUE | Identité publique affichée (ex. `Akouvi_Mtl`, `Koffi_Lom`) |
| | `full_name` | `VARCHAR(120)` | NOT NULL | Nom complet (jamais exposé publiquement) |
| | `email` | `VARCHAR(180)` | NOT NULL, UNIQUE | Email de connexion (jamais renvoyé par l'API à un autre utilisateur) |
| | `phone_encrypted` | `TEXT` | NULLABLE | Téléphone fictif chiffré (AES-256 Laravel), non exposé |
| | `role` | `VARCHAR(30)` | NOT NULL | `client`, `intervenant`, `responsable`, `admin` |
| | `verification_status` | `VARCHAR(30)` | DEFAULT `pending` | `pending`, `approved`, `rejected`, `restricted` |
| | `id_document_path` | `VARCHAR(255)` | NULLABLE | Pièce justificative fictive sur disque privé |
| | `consent_accepted_at` | `TIMESTAMP` | NULLABLE | Preuve de consentement Loi 2019-014 |
| | `data_retention_until` | `TIMESTAMP` | NULLABLE | Échéance de conservation légale |
| | `is_restricted` | `BOOLEAN` | DEFAULT FALSE | Restriction automatique/manuelle après récidive |
| `service_requests` | `id` | `BIGSERIAL` | PK | Identifiant de la demande |
| | `reference` | `VARCHAR(30)` | UNIQUE | Référence lisible (ex. `RD-2026-0001`) |
| | `client_id` | `BIGINT` | FK -> `users.id` | Auteur de la demande |
| | `type` | `VARCHAR(20)` | NOT NULL | `course`, `service`, `maison`, `construction` |
| | `title` | `VARCHAR(160)` | NOT NULL | Intitulé court |
| | `description` | `TEXT` | NOT NULL | Besoin détaillé (filtré anti-contacts) |
| | `public_zone` | `VARCHAR(120)` | NOT NULL | Quartier général visible avant choix (ex. `Baguida, Lomé`) |
| | `private_location` | `TEXT` | NULLABLE | Adresse exacte révélée uniquement à l'intervenant choisi |
| | `budget_max_xof` | `BIGINT` | NOT NULL, > 0 | Budget plafond en FCFA |
| | `deadline_at` | `TIMESTAMP` | NOT NULL | Délai souhaité |
| | `details` | `JSONB` | NOT NULL | Champs spécifiques (liste d'articles, créneau, période gardiennage, devis) |
| | `status` | `VARCHAR(30)` | DEFAULT `published` | Statut global de la demande |
| `offers` | `id` | `BIGSERIAL` | PK | Offre proposée |
| | `request_id` | `BIGINT` | FK -> `service_requests.id` | Demande ciblée |
| | `intervenant_id` | `BIGINT` | FK -> `users.id` | Intervenant soumissionnaire |
| | `amount_xof` | `BIGINT` | NOT NULL, > 0 | Prix proposé en FCFA |
| | `estimated_delay_hours` | `INTEGER` | NOT NULL, > 0 | Délai d'exécution estimé |
| | `proposal_note` | `TEXT` | NULLABLE | Argumentaire filtré anti-contacts |
| | `status` | `VARCHAR(20)` | DEFAULT `pending` | `pending`, `accepted`, `rejected` |
| `missions` | `id` | `BIGSERIAL` | PK | Mission active issue d'une offre acceptée |
| | `request_id` | `BIGINT` | FK, UNIQUE | Demande liée |
| | `accepted_offer_id` | `BIGINT` | FK -> `offers.id` | Offre retenue |
| | `client_id` | `BIGINT` | FK -> `users.id` | Client |
| | `intervenant_id` | `BIGINT` | FK -> `users.id` | Intervenant |
| | `status` | `VARCHAR(30)` | NOT NULL | `published`, `assigned`, `in_progress`, `proof_submitted`, `en_route`, `delivered`, `confirmed`, `cancelled` |
| | `delivery_code_hash` | `VARCHAR(255)` | NOT NULL | Hash du code à usage unique de remise |
| | `delivery_code_used_at` | `TIMESTAMP` | NULLABLE | Horodatage de consommation unique |
| `mission_steps` | `id` | `BIGSERIAL` | PK | Étape horodatée |
| | `mission_id` | `BIGINT` | FK -> `missions.id` | Mission concernée |
| | `actor_id` | `BIGINT` | FK -> `users.id` | Auteur de la déclaration |
| | `step_status` | `VARCHAR(30)` | NOT NULL | Statut déclaré |
| | `comment` | `TEXT` | NULLABLE | Compte rendu filtré |
| | `proof_file_id` | `BIGINT` | FK -> `secure_files.id` | Photo / reçu nettoyé (sans EXIF) |
| | `created_at` | `TIMESTAMP` | NOT NULL | Horodatage immuable |
| `messages` | `id` | `BIGSERIAL` | PK | Message de chat |
| | `mission_id` | `BIGINT` | FK -> `missions.id` | Mission rattachée |
| | `sender_id` | `BIGINT` | FK -> `users.id` | Expéditeur |
| | `body_filtered` | `TEXT` | NOT NULL | Contenu diffusé (après masquage éventuel) |
| | `moderation_action` | `VARCHAR(30)` | NOT NULL | `allowed`, `masked`, `blocked`, `alert_only` |
| | `risk_score` | `NUMERIC(5,4)` | DEFAULT 0 | Score calculé (règles + NLP Python) |
| `contact_detections` | `id` | `BIGSERIAL` | PK | Journal des tentatives |
| | `user_id` | `BIGINT` | FK -> `users.id` | Utilisateur détecté |
| | `source_type` | `VARCHAR(30)` | NOT NULL | `message`, `request`, `offer`, `profile` |
| | `category` | `VARCHAR(40)` | NOT NULL | `phone`, `email_link_social`, `manager_contact`, `bypass`, `multi_message` |
| | `matched_rules` | `JSONB` | NOT NULL | Règles déclenchées |
| | `score` | `NUMERIC(5,4)` | NOT NULL | Score final |
| | `alert_status` | `VARCHAR(20)` | DEFAULT `open` | `open`, `reviewed`, `dismissed`, `restricted` |
| `payments` | `id` | `BIGSERIAL` | PK | Transaction de séquestre |
| | `mission_id` | `BIGINT` | FK -> `missions.id` | Mission associée |
| | `milestone_id` | `BIGINT` | FK nullable | Jalon construction (F16) |
| | `idempotency_key` | `VARCHAR(100)` | UNIQUE | Clé anti-double effet |
| | `amount_xof` | `BIGINT` | NOT NULL, > 0 | Montant entier en FCFA |
| | `state` | `VARCHAR(30)` | NOT NULL | `initiated`, `awaiting_funds`, `escrowed`, `payout_sent`, `awaiting_confirmation`, `closed`, `disputed`, `refunded` |
| | `payout_otp_hash` | `VARCHAR(255)` | NULLABLE | OTP simulé pour confirmation |
| | `payout_reference` | `VARCHAR(120)` | NULLABLE | Preuve/référence du versement |
| `payment_ledger_entries` | `id` | `BIGSERIAL` | PK | Écriture comptable immuable |
| | `payment_id` | `BIGINT` | FK -> `payments.id` | Paiement concerné |
| | `from_state` | `VARCHAR(30)` | NULLABLE | État précédent |
| | `to_state` | `VARCHAR(30)` | NOT NULL | Nouvel état |
| | `event_type` | `VARCHAR(50)` | NOT NULL | `init`, `webhook_funds`, `delivery_validated`, `payout_confirmed`, `dispute_opened`, `dispute_resolved` |
| | `amount_xof` | `BIGINT` | NOT NULL | Montant de l'écriture |
| | `external_event_id` | `VARCHAR(120)` | UNIQUE nullable | ID webhook pour idempotence |
| | `payload_hash` | `VARCHAR(64)` | NOT NULL | Empreinte SHA-256 du justificatif |
| `disputes` | `id` | `BIGSERIAL` | PK | Litige financier |
| | `payment_id` | `BIGINT` | FK -> `payments.id` | Paiement contesté |
| | `opened_by` | `BIGINT` | FK -> `users.id` | Client ou Intervenant |
| | `origin_state` | `VARCHAR(30)` | NOT NULL | `escrowed` (état 3) ou `awaiting_confirmation` (état 5) |
| | `reason` | `TEXT` | NOT NULL | Motif du litige |
| | `decision` | `VARCHAR(30)` | NULLABLE | `release_to_intervenant`, `refund_to_client` |
| | `decided_by` | `BIGINT` | FK nullable | Responsable arbitre |
| | `decision_note` | `TEXT` | NULLABLE | Motivation tracée |
| `milestones` | `id` | `BIGSERIAL` | PK | Jalon de chantier (F16) |
| `reviews` | `id` | `BIGSERIAL` | PK | Avis & note post-clôture (F16) |
| `secure_files` | `id` | `BIGSERIAL` | PK | Fichier sur disque privé (EXIF purgé) |
| `call_sessions` | `id` | `BIGSERIAL` | PK | Journal technique d'appel LiveKit (sans audio) |
| `push_subscriptions` | `id` | `BIGSERIAL` | PK | Abonnements Web Push VAPID (F15) |

---

## 3. Modèle Conceptuel & Logique (Mermaid ER)

```mermaid
erDiagram
    USERS ||--o{ SERVICE_REQUESTS : "publie"
    USERS ||--o{ OFFERS : "propose"
    SERVICE_REQUESTS ||--o{ OFFERS : "recoit"
    SERVICE_REQUESTS ||--o| MISSIONS : "devient"
    OFFERS ||--o| MISSIONS : "est retenue pour"
    MISSIONS ||--o{ MISSION_STEPS : "contient"
    MISSIONS ||--o{ MESSAGES : "heberge"
    MISSIONS ||--o{ CALL_SESSIONS : "etablit"
    MISSIONS ||--o{ MILESTONES : "decoupe"
    MISSIONS ||--o{ PAYMENTS : "regle"
    MILESTONES ||--o| PAYMENTS : "declenche"
    PAYMENTS ||--o{ PAYMENT_LEDGER_ENTRIES : "enregistre"
    PAYMENTS ||--o| DISPUTES : "fait objet"
    MISSIONS ||--o| REVIEWS : "evalue"
    USERS ||--o{ CONTACT_DETECTIONS : "provoque"
    USERS ||--o{ SECURE_FILES : "depose"
```

---

## 4. Politique Loi Togolaise n° 2019-014 (Protection des Données)

* **Consentement explicite :** Case non pré-cochée à l'inscription avec horodatage stocké dans `consent_accepted_at`.
* **Finalité limitée :** Collecte restreinte à la mise en relation sécurisée sous pseudonyme (`Akouvi_Mtl`, `Koffi_Lom`). Aucune donnée réelle requise en démonstration.
* **Durée de conservation :** Rétention active pendant la durée des missions + 12 mois d'archivage légal simulé (`data_retention_until`).
* **Droit à l'effacement et à la portabilité :** Endpoint dédié `/api/v1/me/privacy/export` et `/api/v1/me/privacy/anonymize` qui anonymise les données personnelles tout en préservant l'intégrité comptable du journal `payment_ledger_entries`.
