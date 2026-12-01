# Dossier de Conception — 04. Sécurité, Analyse STRIDE & Politique WAF

---

## 1. Analyse des Menaces (Méthode STRIDE)

### A. Module Chat & Détection Anti-Contournement
| Catégorie STRIDE | Menace identifiée | Parade implémentée |
| :--- | :--- | :--- |
| **S**poofing | Usurpation d'identité dans une conversation | Authentification Sanctum obligatoire ; vérification systématique de l'appartenance à la mission par Policy (`MissionPolicy`) ; identité forcée côté serveur (`sender_id = auth()->id()`). |
| **T**ampering | Contournement du filtre par WebSocket ou caractères obfusqués (`9O.l2`, `arobase`, découpage sur 3 messages) | Envoi exclusif des messages par `POST /api/v1/missions/{id}/messages` (le WAF + moteur serveur inspectent avant diffusion). Normalisation Unicode, détection multi-messages en fenêtre glissante Redis, et score hybride PHP + Python NLP. |
| **R**epudiation | Utilisateur contestant avoir tenté un contournement | Journalisation complète dans `contact_detections` (horodatage, règles déclenchées, score, alerte responsable) et audit immuable. |
| **I**nformation Disclosure | Fuite de numéro, e-mail ou adresse exacte via l'API ou les photos | Ressources JSON strictes sans `email`/`phone` ; suppression des métadonnées EXIF/GPS sur toute photo uploadée ; adresse exacte masquée avant choix de l'offre. |
| **D**enial of Service | Spam massif de messages ou brute-force de détection | Rate limiting Redis strict sur l'envoi de messages (`30 req/min/utilisateur`) et restriction automatique paramétrable (3 détections en 7 jours). |
| **E**levation of Privilege | Lecture d'un chat d'une autre mission ou désactivation de sa propre restriction | Vérification RBAC + propriété d'objet sur chaque route ; seule la validation humaine d'un Responsable lève une restriction. |

### B. Module Appels Audio / Vidéo (LiveKit WebRTC)
| Catégorie STRIDE | Menace identifiée | Parade implémentée |
| :--- | :--- | :--- |
| **S**poofing | Génération d'un faux jeton LiveKit ou entrée dans une salle tierce | Clés API/Secret LiveKit stockées uniquement en variables d'environnement serveur ; émission du JWT réservée au backend après contrôle `MissionPolicy`. |
| **T**ampering | Modification du pseudonyme ou de la durée du jeton côté client | JWT signé HMAC-SHA256 par le serveur avec durée de vie courte (15 min) et droits restreints à `room = mission-{id}`. |
| **R**epudiation | Contestation sur le fait qu'un appel a eu lieu | Enregistrement technique des sessions (`call_sessions` : début, fin, participants pseudonymisés), sans aucun enregistrement audio/vidéo (vie privée). |
| **I**nformation Disclosure | Exposition d'adresse IP réelle en P2P ou d'identité réelle | Relais TURN activé pour masquer les adresses IP publiques ; `identity` et `name` du jeton LiveKit renseignés uniquement avec le pseudonyme. |
| **D**enial of Service | Génération en boucle de jetons d'appel | Rate limiting Redis (`10 jetons/min`). |
| **E**levation of Privilege | Appel hors mission active (ex. demande annulée) | Refus serveur si la mission n'est pas dans un état actif (`assigned` à `delivered`). |

### C. Module Paiement Séquestre & Webhooks PSP
| Catégorie STRIDE | Menace identifiée | Parade implémentée |
| :--- | :--- | :--- |
| **S**poofing | Faux webhook envoyé par un attaquant simulant un paiement réussi | Vérification obligatoire de la signature `X-PSP-Signature` (HMAC-SHA256 avec secret partagé) et de la fenêtre d'horodatage (`<= 300 s`). |
| **T**ampering | Modification du montant côté client ou saut d'état (passer de `initiated` à `closed`) | Montant lu côté serveur depuis l'offre acceptée en `BIGINT` XOF ; machine à états stricte refusant toute transition illégale (`422 Unprocessable Entity`). |
| **R**epudiation | Contestation d'un versement ou d'une décision de litige | Journal comptable `payment_ledger_entries` append-only (protégé contre `UPDATE`/`DELETE`), preuve OTP et traçabilité de l'arbitrage Responsable. |
| **I**nformation Disclosure | Fuite des secrets HMAC ou accès au journal d'un tiers | Secrets injectés via `.env` Docker (analysés par `gitleaks`) ; isolation des paiements par Policy. |
| **D**enial of Service | Double clic ou rejeu massif de webhooks pour créditer plusieurs fois | Clé `Idempotency-Key` obligatoire et contrainte `UNIQUE(external_event_id)` + verrou pessimiste `SELECT ... FOR UPDATE`. |
| **E**levation of Privilege | Clôture d'un paiement par le client seul ou un intervenant sans confirmation | Double confirmation stricte : le code remise amène à l'état 4/5 ; seul l'intervenant (+ OTP) ou un Responsable sur litige atteint l'état 6 (`closed`). |

---

## 2. Liste de Contrôle Sécurité (Preuves Automatisées)

1. **Accès :** Mots de passe hachés (`Argon2id` / `Bcrypt`), jetons Sanctum révocables à la déconnexion, tests Pest vérifiant les codes `403` inter-utilisateurs et inter-rôles.
2. **Entrées :** FormRequests Laravel strictes, requêtes préparées Eloquent/PDO, échappement React JSX + CSP stricte dans Nginx, protection CSRF/CORS restreinte à l'origine de la PWA.
3. **Abus :** Rate limiters Redis dédiés :
   - `login` / `otp` : 5 tentatives / minute
   - `messages` : 30 messages / minute
   - `payments` : 10 requêtes / minute
4. **Pare-feu Applicatif (WAF ModSecurity + OWASP CRS 4.25) :**
   - Phase J2 : `SecRuleEngine DetectionOnly` pour observer les faux positifs dans les journaux `/var/log/modsecurity/audit.log`.
   - Phase J7 : `SecRuleEngine On`, niveau de paranoïa `1`. Les injections SQL (`' OR 1=1 --`) et XSS (`<script>alert(1)</script>`) retournent `403 Forbidden`.
   - **Exclusions ciblées et justifiées :** Exclusion de la règle CRS `942100`/`941100` uniquement si nécessaire sur les champs JSON libres ou encodages spéciaux documentés (ex. caractères apostrophes françaises dans les descriptions longues, tout en conservant la validation Laravel côté serveur).
5. **Fichiers et Secrets :** Vérification MIME réelle (magic bytes, PNG/JPEG/PDF uniquement, max 5 Mo), ré-encodage/purge des métadonnées EXIF via GD/Imagick, stockage hors racine web (`storage/app/private`), analyse `gitleaks` en CI.
6. **Données personnelles (Loi n° 2019-014) :** Consentement explicite tracé, minimisation, export et anonymisation à la demande.
