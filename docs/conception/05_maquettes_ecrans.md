# Dossier de Conception — 05. Maquettes & Parcours Écrans (Mobile-First)

L'interface est pensée **d'abord pour le téléphone** (`375px` -> `1440px`), en français, avec un contraste élevé (WCAG AA/AAA, score Lighthouse Accessibilité ≥ 90) et une consultation hors connexion des missions via IndexedDB.

## Inventaire des Écrans

| Écran | Rôles | Composants clés |
| :--- | :--- | :--- |
| **E1. Accueil & Authentification / OTP** | Tous | Présentation claire, connexion, inscription avec consentement Loi 2019-014, saisie OTP simulé (`123456`). |
| **E2. Tableau de Bord Client (Diaspora)** | Client | Bouton d'action rapide « Nouvelle demande (< 3 min) », résumé des missions actives, accès mode hors ligne. |
| **E3. Formulaire Unifié 4 Types** | Client | Sélecteur visuel (*Course, Service, Maison vide, Construction*), champs dynamiques spécifiques, aperçu budget FCFA. |
| **E4. Liste & Comparateur d'Offres** | Client | Cartes comparatives (prix XOF, délai en heures, note moyenne de l'intervenant), bouton « Choisir et sécuriser ». |
| **E5. Suivi de Mission & Frise Temps Réel** | Client & Intervenant | Frise chronologique des 8 états, preuves photo nettoyées d'EXIF, saisie du code de remise à usage unique. |
| **E6. Messagerie Filtrée Anti-Contact** | Client & Intervenant | Bandeau de politique anti-coordonnées, bulles temps réel, avertissement pédagogique en cas de masquage/blocage. |
| **E7. Appel Audio / Vidéo LiveKit** | Client & Intervenant | Écran d'appel plein écran, affichage du pseudonyme uniquement, contrôles micro/caméra/raccrocher, mention zéro IP exposée. |
| **E8. Séquestre & Double Confirmation** | Client & Intervenant | Jauge des 6 étapes du paiement, panneau de test simulateur (*Succès, Échec, Retard, Rejeu*), confirmation OTP intervenant, ouverture de litige, jalons construction. |
| **E9. Back-Office Responsable & Supervision** | Responsable & Admin | Validation des intervenants, file d'alertes NLP/récidive (décision humaine), arbitrage des litiges, KPIs de supervision (F17). |
| **E10. Page Hors Connexion (PWA)** | Tous | Écran dédié lorsque le réseau est coupé + lecture des dernières missions synchronisées dans IndexedDB. |
