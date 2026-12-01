# ADR-004 : Appels Audio/Vidéo Sans Numéro via LiveKit Auto-Hébergé et Relais TURN

* **Statut :** Acceptée (J1)
* **Auteurs :** Amélé Rolande GOLI, Serge Orace

## Contexte
Les deux parties doivent pouvoir se parler en direct (et en vidéo pour le suivi de chantier en bonus F17) depuis la PWA mobile sans jamais connaître ni le numéro de téléphone, ni l'e-mail, ni l'adresse IP publique de l'autre participant.

## Décision
1. Déployer **LiveKit Server** sur le réseau `edge` (en mode conteneur auto-hébergé avec configuration TURN intégrée) et utiliser `@livekit/components-react` / `livekit-client` côté PWA.
2. Délivrer les jetons d'accès **exclusivement côté serveur Laravel** via `POST /api/v1/missions/{id}/call-token` après vérification des droits sur la mission active, avec TTL de 15 minutes et identité limitée au pseudonyme (`identity = user->pseudonym`).
3. Désactiver tout enregistrement média pour garantir la confidentialité.

## Conséquences
* **Positives :** Conformité totale à l'anonymat des contacts et masquage IP ; prise en charge native audio + vidéo évolutive vers la future application mobile.
* **Négatives :** Les navigateurs exigent HTTPS (ou `localhost`) pour autoriser le microphone et la caméra ; un reverse proxy TLS est donc prévu pour le déploiement en ligne.
