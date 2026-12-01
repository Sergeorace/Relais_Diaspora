# ADR-001 : Monolithe Modulaire en Couches et Moteur Unifié de Demandes

* **Statut :** Acceptée (J1)
* **Auteurs :** Amélé Rolande GOLI, Serge Orace

## Contexte
Le projet doit couvrir 4 types de missions (*course, service, maison vide, construction*), un chat temps réel, des appels WebRTC, la modération et un système de séquestre financier en 8 jours, tout en préparant une API réutilisable par une future application mobile native.

## Décision
1. Structurer le backend Laravel 13 en **monolithe modulaire** organisé par domaines dans `app/Modules/` (`Identity`, `Requests`, `Messaging`, `Moderation`, `Payment`).
2. Séparer strictement 4 couches dans chaque module :
   - **Présentation :** Contrôleurs API REST (`/api/v1`), FormRequests, API Resources.
   - **Cas d'usage (Application) :** Actions / UseCases orchestrant les transactions.
   - **Domaine :** Entités, Value Objects (`MoneyXof`, `PaymentState`, `MissionStatus`), règles métier pures et machine à états.
   - **Infrastructure :** Repositories Eloquent, clients HTTP (Simulateur PSP, NLP Python, LiveKit), services fichiers sans EXIF.
3. Utiliser un **moteur unique de demandes** (`service_requests` + colonne `JSONB details`) avec validation spécifique par type plutôt que 4 tables et 4 contrôleurs dupliqués.

## Conséquences
* **Positives :** Livraison réaliste en 8 jours sans dette de synchronisation ; testabilité unitaire élevée du domaine ; séparation nette pour une éventuelle extraction ultérieure.
* **Négatives :** Discipline d'équipe stricte requise lors des revues de code pour empêcher un module d'importer directement les modèles Eloquent d'un autre module sans passer par son service/contrat.
