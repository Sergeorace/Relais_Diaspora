# Dossier de Conception — 03. Diagrammes de Comportement & Architecture

---

## 1. Diagramme d'États — Cycle de Vie d'une Mission (F7)

```mermaid
stateDiagram-v2
    [*] --> published : Client publie la demande
    published --> assigned : Offre acceptee + code remise genere
    published --> cancelled : Annulation client avant attribution
    assigned --> in_progress : Sequestre confirme (etat 3)
    assigned --> cancelled : Annulation avant sequestre
    in_progress --> proof_submitted : Intervenant depose preuve photo (sans EXIF)
    proof_submitted --> en_route : Intervenant en deplacement / execution
    proof_submitted --> delivered : Service realise sur place
    en_route --> delivered : Arrivee et remise physique
    delivered --> confirmed : Saisie code usage unique validee
    confirmed --> [*] : Mission cloturee + Avis possible
```

---

## 2. Diagramme d'États — Paiement Séquestre à Double Confirmation (Section 04.B)

```mermaid
stateDiagram-v2
    [*] --> initiated : 1. Client lance le paiement
    initiated --> awaiting_funds : 2. Requete envoyee au simulateur PSP
    awaiting_funds --> escrowed : 3. Webhook PSP signe HMAC = SUCCESS
    awaiting_funds --> initiated : Echec / Expiration (nouvel essai)
    escrowed --> payout_sent : 4. Client valide remise (code unique)
    escrowed --> disputed : Litige ouvert (contestation)
    payout_sent --> awaiting_confirmation : 5. Ordre de versement transmis
    awaiting_confirmation --> closed : 6. Intervenant confirme reception + OTP
    awaiting_confirmation --> disputed : Litige ouvert (non recu ou delai > 72h)
    disputed --> closed : Responsable tranche -> Verser intervenant
    disputed --> refunded : Responsable tranche -> Rembourser client
    closed --> [*]
    refunded --> [*]
```

---

## 3. Diagramme de Séquence — Paiement, Webhook HMAC & Idempotence

```mermaid
sequenceDiagram
    autonumber
    participant C as Client (PWA)
    participant API as API Laravel (/api/v1)
    participant DB as PostgreSQL (Ledger)
    participant PSP as Simulateur PSP

    C->>API: POST /payments (Idempotency-Key: uuid)
    API->>DB: Verifie idempotency_key unique
    API->>DB: Cree Payment(state=initiated -> awaiting_funds) + Ledger
    API->>PSP: Demande blocage fonds (montant XOF entier)
    API-->>C: 201 Created (awaiting_funds)

    PSP->>API: POST /webhooks/psp (X-Signature HMAC-SHA256, X-Timestamp, event_id)
    API->>API: Verifie fenetre horodatage <= 300s et HMAC valide
    API->>DB: Verifie external_event_id absent (anti-rejeu)
    alt Webhook rejoue
        API-->>PSP: 200 OK (already_processed, aucun double effet)
    else Nouvel evenement valide
        API->>DB: Transition awaiting_funds -> escrowed + Ledger + Mission in_progress
        API-->>PSP: 200 OK
    end

    C->>API: POST /missions/{id}/deliver-confirm (code remise)
    API->>DB: Verifie code unique -> escrowed -> payout_sent -> awaiting_confirmation
    Note over API: Envoie code OTP simule a l'intervenant
    C-->>API: Etat 5 : en attente confirmation intervenant

    Note over API: Intervenant verifie son compte et saisit OTP
    API->>DB: awaiting_confirmation -> closed + Recu PDF/JSON genere
```

---

## 4. Diagramme de Séquence — Appel Audio/Vidéo Sans Numéro (LiveKit WebRTC)

```mermaid
sequenceDiagram
    autonumber
    participant C as Client (PWA)
    participant API as API Laravel (/api/v1)
    participant LK as LiveKit + TURN
    participant I as Intervenant (PWA)

    C->>API: POST /missions/{id}/call-token
    API->>API: Verifie que C est participant actif de la mission
    API->>API: Genere JWT LiveKit (TTL 15 min, identity=pseudonyme, sans email/tel)
    API-->>C: { token, room_name, livekit_url }
    API-->>I: Notification WebSocket / Web Push (Appel entrant, pseudonyme seul)
    I->>API: POST /missions/{id}/call-token
    API-->>I: { token (pseudonyme I), room_name, livekit_url }
    C->>LK: Connexion WebRTC via TURN (IP masquee, aucun enregistrement)
    I->>LK: Connexion WebRTC via TURN (IP masquee, aucun enregistrement)
    LK-->>C: Flux Audio / Video chiffre DTLS-SRTP
    LK-->>I: Flux Audio / Video chiffre DTLS-SRTP
```

---

## 5. Architecture Technique & Cloisonnement Réseau (3 Réseaux Docker)

```mermaid
flowchart TB
    Internet(("Navigateur PWA / Futur Mobile"))

    subgraph EDGE["Réseau EDGE (seuls WAF et LiveKit publient des ports)"]
        WAF["1. WAF ModSecurity + OWASP CRS 4.25 (:80 / :443)"]
        NGINX["2. Nginx Reverse Proxy (SPA, /api/v1, /app WS, /docs)"]
        LK["LiveKit WebRTC + TURN (:7880, UDP)"]
    end

    subgraph APP["Réseau APP (privé, aucun port hôte)"]
        API["API Laravel 13 (PHP 8.4)"]
        REVERB["Laravel Reverb (WebSocket)"]
        WORKER["Queue Worker (Jobs & Webhooks)"]
        PSP["Simulateur Paiement PSP"]
        NLP["Classifieur NLP Python (FastAPI - F17)"]
    end

    subgraph DATA["Réseau DATA (internal: true, zéro accès externe)"]
        PG["PostgreSQL 18 (Données + Ledger)"]
        REDIS["Redis (Cache, Sessions, Queues, Rate-limit)"]
    end

    Internet -->|HTTPS / WSS| WAF
    Internet -->|WebRTC Media| LK
    WAF --> NGINX
    NGINX --> API
    NGINX --> REVERB
    API --> REVERB
    API --> PSP
    API --> NLP
    API --> PG
    API --> REDIS
    WORKER --> PG
    WORKER --> REDIS
    WORKER --> PSP
    REVERB --> REDIS
```
