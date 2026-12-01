# ADR-003 : Détection Hybride Anti-Contournement (Règles Serveur + Classifieur NLP Python)

* **Statut :** Acceptée (J1)
* **Auteurs :** Amélé Rolande GOLI, Serge Orace

## Contexte
L'exigence critique est de bloquer au moins 90 % des tentatives d'échange de coordonnées (rappel ≥ 90 %) tout en préservant les échanges légitimes contenant des prix, quantités, dates et numéros de commande (précision ≥ 85 %), sans recourir à un service externe SaaS.

## Décision
1. Interdire l'envoi de messages directement via WebSocket : tout message passe obligatoirement par l'API Laravel `POST /api/v1/missions/{id}/messages` avant diffusion via Reverb.
2. Implémenter un pipeline en 5 étapes côté serveur : **Normalisation** (suppression accents, désobfuscation `O->0`, `l/i->1`, lecture des nombres en lettres `neuf zéro...`) -> **Règles & dictionnaire** -> **Fenêtre glissante Redis** (détection des numéros découpés sur plusieurs messages) -> **Scoring hybride** (moteur PHP + micro-service Python FastAPI TF-IDF/Régression Logistique local F17) -> **Décision & Journalisation**.
3. Récidive paramétrable (défaut : 3 détections sur 7 jours) entraînant une restriction soumise à décision humaine d'un Responsable.

## Conséquences
* **Positives :** Zéro dépendance externe, latence faible (< 25 ms), explicabilité complète des règles déclenchées et précision renforcée sur les formulations ambiguës.
* **Négatives :** Maintenance continue du corpus de test (80 messages ici, extensible) pour éviter l'augmentation des faux positifs.
