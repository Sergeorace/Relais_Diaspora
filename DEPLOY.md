# Guide de Déploiement Gratuit — Relais Diaspora

Ce guide couvre les deux options gratuites adaptées à l'architecture 10 conteneurs (`docker-compose.yml`).

---

## Option A — VPS Gratuit 24h/24 (Oracle Cloud Always Free / Linux Docker)

Cette option conserve **100 % de l'architecture** (WAF ModSecurity, cloisonnement 3 réseaux `edge`/`app`/`data`, Reverb WebSockets, Worker Redis, stockage `private_files`, NLP Python, LiveKit WebRTC) et ajoute **Caddy** pour le HTTPS/WSS automatique via Let's Encrypt.

### 1. Prérequis serveur & réseau
1. Créer une VM Ubuntu (ex. Oracle Cloud Free Tier, 2+ Go RAM recommandés).
2. Ouvrir dans le pare-feu cloud + `ufw`/`iptables` les ports :
   - `80/tcp` et `443/tcp` + `443/udp` (HTTP/HTTPS + Caddy)
   - `7881/tcp` et `50000-50020/udp` (médias WebRTC LiveKit)
3. Pointer un nom de domaine gratuit (ex. **DuckDNS**) vers l'IP publique du serveur.

### 2. Installation & Configuration
```bash
git clone <url-du-repo> Relais-Diaspora
cd Relais-Diaspora
cp .env.prod.example .env
```
Éditez `.env` et remplacez **tous** les `CHANGE_ME_*` :
- `DOMAIN` : votre domaine (ex. `relais-diaspora.duckdns.org`)
- `APP_KEY` : générez une clé avec `docker run --rm php:8.4-cli php -r "echo 'base64:'.base64_encode(random_bytes(32)).PHP_EOL;"`
- `DB_PASSWORD`, `REDIS_PASSWORD`, `REVERB_APP_KEY`, `REVERB_APP_SECRET`, `PSP_WEBHOOK_SECRET`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` (≥ 32 caractères)
- `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`
- `MAIL_*` : identifiants SMTP (Brevo, Resend, etc.) — **indispensable** en `APP_ENV=production` pour l'envoi des OTP (`OtpService`).
- `SEED_DEMO_DATA` : laisser `false` en production réelle (`true` uniquement pour une démo avec comptes fictifs).

### 3. Lancer la stack HTTPS
```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```
Vérifier l'état des services :
```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
```
L'application est accessible en HTTPS sur `https://<DOMAIN>/` et Swagger sur `https://<DOMAIN>/docs`.

---

## Option B — Démo rapide sans serveur (Cloudflare Tunnel depuis votre PC)

Idéal pour une soutenance ou un partage temporaire sans ouvrir de ports sur votre routeur ni louer de VPS :

1. Démarrer la stack locale :
   ```bash
   docker compose up -d --build
   ```
2. Installer `cloudflared` puis lancer un tunnel HTTPS gratuit vers le WAF :
   ```bash
   cloudflared tunnel --url http://localhost:80
   ```
3. Partager l'URL `https://....trycloudflare.com` affichée dans le terminal *(les appels vidéo LiveKit en dehors du réseau local nécessiteront toutefois un tunnel ou serveur avec UDP public)*.
