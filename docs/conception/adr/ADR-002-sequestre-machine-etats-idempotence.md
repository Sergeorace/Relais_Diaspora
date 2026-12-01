# ADR-002 : Séquestre Simulé par Machine à États, Double Confirmation et Ledger Immuable

* **Statut :** Acceptée (J1)
* **Auteurs :** Amélé Rolande GOLI, Serge Orace

## Contexte
La confiance financière entre la diaspora et les intervenants repose sur la garantie que les fonds ne sont jamais libérés avant exécution prouvée et double confirmation, sans risque de double débit ou double versement lors d'un double clic ou d'un rejeu webhook.

## Décision
1. Modéliser le paiement par une **machine à états stricte à 6 états + litige/remboursement** pilotée côté serveur (`PaymentStateMachine`). Toute transition hors graphe autorisé lève une exception métier HTTP 422.
2. Imposer des **montants entiers en FCFA (XOF)** (`BIGINT`) et un **journal d'écritures en ajout seul (`payment_ledger_entries`)** impossible à modifier ou supprimer.
3. Rendre les écritures **idempotentes** via :
   - en-tête `Idempotency-Key` sur la création et la confirmation de paiement ;
   - contrainte d'unicité sur `external_event_id` des webhooks ;
   - vérification cryptographique HMAC-SHA256 et fenêtre temporelle (`<= 300 s`).

## Conséquences
* **Positives :** Zéro double effet en cas de panne réseau ou de rejeu malveillant ; auditabilité totale devant un formateur ou régulateur.
* **Négatives :** Nécessite un simulateur de prestataire dédié reproduisant les cas *succès, échec, retard et rejeu* pour les tests automatisés et la démonstration.
