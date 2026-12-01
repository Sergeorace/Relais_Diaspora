# Dossier de Conception — 01. Personas, Cas d'Utilisation & Backlog

**Projet :** Relais Diaspora  
**Binôme :** Amélé Rolande GOLI (Apprenant A) & Serge Orace (Apprenant B)  
**Période :** 31 novembre 2026 – 08 décembre 2026 (8 jours)

---

## 1. Contexte et Problématique

Les membres de la diaspora togolaise soutiennent financièrement et matériellement leurs proches restés au pays (achats alimentaires, démarches, gardiennage de maisons inoccupées, suivi de chantiers). Les canaux informels actuels souffrent de quatre failles majeures :
1. **Dépendance à un proche** sans engagement contractuel ni comparaison d'offres.
2. **Absence de preuves horodatées** lors de la réalisation des courses ou travaux.
3. **Risque financier** lié à l'envoi d'argent avant vérification du service rendu.
4. **Exposition des coordonnées personnelles** (numéros de téléphone, WhatsApp, e-mails), ouvrant la porte au harcèlement et au contournement de la plateforme.

**Problématique :** Comment permettre à une personne située à l'étranger de confier une mission au pays, d'en vérifier chaque étape et de la payer en confiance, sans que les deux parties ne connaissent leurs contacts personnels ?

---

## 2. Personas

### Persona 1 — Akouvi MENSAH (Client Diaspora)
* **Profil :** 36 ans, analyste financière résidant à Montréal (Canada).
* **Besoins :** Commander les provisions mensuelles de sa mère à Lomé (Tokoin), faire inspecter la maison familiale inoccupée à Baguida, et suivre la réfection d'un mur par étapes.
* **Freins :** Décalage horaire, perte d'argent sur des travaux non prouvés, refus absolu que des prestataires inconnus possèdent son numéro canadien ou celui de sa mère.
* **Objectif sur l'application :** Publier une demande depuis son téléphone en moins de 3 minutes, comparer les devis, suivre les photos certifiées et ne libérer les fonds qu'après remise validée.

### Persona 2 — Koffi AGBO (Intervenant — Livreur / Prestataire / Gardien)
* **Profil :** 29 ans, livreur et technicien polyvalent basé à Lomé (Adidogomé).
* **Besoins :** Trouver des missions régulières et sérieuses, soumettre des devis clairs, travailler sur le terrain avec une application mobile fluide même avec une connexion instable (3G/hors connexion).
* **Freins :** Clients qui contestent la livraison ou tardent à payer après la course.
* **Objectif sur l'application :** Être certain que les fonds sont bloqués en séquestre avant de démarrer, prouver chaque étape en photo, et recevoir le versement dès la saisie du code de remise.

### Persona 3 — Afi LAWSON (Responsable Plateforme / Modération)
* **Profil :** 32 ans, responsable conformité et support à Lomé.
* **Besoins :** Valider l'identité des intervenants avant leur mise en ligne, surveiller les alertes de tentative de contournement (partage de numéros déguisés), arbitrer les litiges financiers avec traçabilité complète.
* **Objectif sur l'application :** Disposer d'un back-office réactif centralisant les comptes à approuver, les messages bloqués et les dossiers en litige (état 3 ou état 5 dépassant 72 h).

### Persona 4 — Administrateur Système
* **Profil :** Équipe technique exploitant la plateforme.
* **Besoins :** Gérer les rôles RBAC, ajuster les seuils métier (nombre de détections avant restriction en 7 jours, délai de litige), superviser les indicateurs globaux (taux de détection NLP, santé des services, journaux d'audit).

---

## 3. Diagramme de Cas d'Utilisation

```mermaid
flowchart LR
    Client(["Client Diaspora (Akouvi)"])
    Intervenant(["Intervenant (Koffi)"])
    Responsable(["Responsable (Afi)"])
    Admin(["Administrateur"])

    subgraph "Système Relais Diaspora"
        UC1["S'inscrire / Connexion + OTP simulé"]
        UC2["Publier une demande (4 types)"]
        UC3["Proposer une offre (prix, délai)"]
        UC4["Choisir une offre & Lancer séquestre"]
        UC5["Déclarer étape + Photo sans EXIF"]
        UC6["Valider remise (Code usage unique)"]
        UC7["Chat filtré + Détection contacts"]
        UC8["Appel Audio/Vidéo sans numéro (LiveKit)"]
        UC9["Double confirmation paiement / Jalons"]
        UC10["Valider intervenants & Traiter alertes/litiges"]
        UC11["Configurer seuils & Supervision"]
    end

    Client --> UC1
    Client --> UC2
    Client --> UC4
    Client --> UC6
    Client --> UC7
    Client --> UC8
    Client --> UC9

    Intervenant --> UC1
    Intervenant --> UC3
    Intervenant --> UC5
    Intervenant --> UC6
    Intervenant --> UC7
    Intervenant --> UC8
    Intervenant --> UC9

    Responsable --> UC1
    Responsable --> UC10

    Admin --> UC1
    Admin --> UC11
```

---

## 4. User Stories Priorisées (MoSCoW)

| ID | Rôle | Besoin | Priorité | Module |
| :--- | :--- | :--- | :--- | :--- |
| US-01 | Utilisateur | Créer un compte avec consentement Loi 2019-014, connexion JWT Sanctum et vérification OTP simulée | Must (M) | F1 |
| US-02 | Client | Publier en < 3 min une demande parmi 4 types (*course, service, maison, construction*) via un moteur unifié | Must (M) | F2–F5 |
| US-03 | Intervenant | Consulter les demandes ouvertes (adresse masquée sur *maison vide* avant attribution) et soumettre une offre chiffrée en FCFA | Must (M) | F6 |
| US-04 | Client | Comparer les offres et en accepter une ; bloquer automatiquement l'adresse exacte aux autres candidats | Must (M) | F4, F6 |
| US-05 | Intervenant | Mettre à jour les étapes de la mission (*en cours, preuve déposée, en route, livrée*) avec photos nettoyées (sans EXIF) | Must (M) | F7 |
| US-06 | Client / Intervenant | Valider la livraison par code de remise à usage unique (6 caractères alphanumériques) | Must (M) | F8 |
| US-07 | Client / Intervenant | Échanger dans un chat temps réel par mission avec filtrage automatique anti-contacts et masquage des coordonnées | Must (M) | F9, F10 |
| US-08 | Client / Intervenant | Passer un appel audio (et vidéo en bonus) dans l'application via LiveKit avec pseudonyme, sans révéler numéro ni IP | Must (M) / Could (C) | F11, F17 |
| US-09 | Client / Intervenant | Effectuer un paiement séquestré en 6 états avec webhooks HMAC idempotents et double confirmation | Must (M) | F12 |
| US-10 | Responsable | Valider les pièces des intervenants, traiter les alertes de récidive et trancher les litiges (verser ou rembourser) | Must (M) | F13 |
| US-11 | Client / Intervenant | Installer la PWA, consulter les missions en cache hors connexion (IndexedDB) avec un score accessibilité ≥ 90 | Must (M) | F14 |
| US-12 | Client / Intervenant | Recevoir des notifications Web Push lors des changements d'étape, offres ou confirmations | Should (S) | F15 |
| US-13 | Client | Évaluer l'intervenant après clôture et libérer les paiements par jalon sur les chantiers de construction | Should (S) | F16 |
| US-14 | Responsable / Admin | Exploiter le classifieur NLP Python hybride et le tableau de supervision temps réel | Could (C) | F17 |

---

## 5. Backlog et Répartition sur les 8 Jours

| Jour | Pilote Back-End | Pilote Front-End | Critère d'acceptation du soir |
| :--- | :--- | :--- | :--- |
| **J1** | Amélé | Serge | Dictionnaire, MCD, MLD, OpenAPI 3.1, Personas, User Stories, STRIDE, 4 ADR, maquettes |
| **J2** | Amélé | Serge | Stack Docker 3 réseaux, ModSecurity WAF en `DetectionOnly`, API Laravel socle + React PWA, CI vert |
| **J3** | Amélé | Serge | Moteur unifié 4 types, offres, droits d'accès par objet, formulaires React |
| **J4** | Amélé | Serge | Cycle 8 états, upload privé sans EXIF, code remise unique, frise Reverb temps réel |
| **J5** | **Serge** *(inversion)* | **Amélé** *(inversion)* | Chat temps réel, moteur détection hybride + classifieur Python, corpus testé (Rappel ≥ 90%, Précision ≥ 85%) |
| **J6** | **Serge** | **Amélé** | Paiement séquestre 6 états, simulateur PSP, webhooks HMAC, idempotence, jalons construction, litiges |
| **J7** | **Serge** | **Amélé** | Appels LiveKit (audio + vidéo), Web Push, supervision, WAF en blocage (`On`), Playwright & Lighthouse ≥ 90 |
| **J8** | Ensemble | Ensemble | Gel du code, recette complète, guide 1 page, rapport PDF & PowerPoint soutenance |
