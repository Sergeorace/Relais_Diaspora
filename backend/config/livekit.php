<?php

return [
    /*
     * URL WebSocket du serveur LiveKit (wss://... en production).
     */
    'url' => env('LIVEKIT_URL', env('LIVEKIT_WS_URL', 'ws://localhost:7880')),

    'api_key' => env('LIVEKIT_API_KEY'),

    'api_secret' => env('LIVEKIT_API_SECRET'),

    /*
     * Durée de validité du jeton d'accès à l'appel, en secondes
     * (jeton de courte durée, CDC section 04).
     */
    'token_ttl' => (int) env('LIVEKIT_TOKEN_TTL', 300),

    /*
     * Relais TURN côté serveur LiveKit : masque les adresses IP
     * des participants (à configurer sur le serveur LiveKit,
     * pas dans le jeton).
     */
    'turn' => [
        'enabled' => (bool) env('LIVEKIT_TURN_ENABLED', false),
        'url' => env('LIVEKIT_TURN_URL'),
        'username' => env('LIVEKIT_TURN_USERNAME'),
        'credential' => env('LIVEKIT_TURN_CREDENTIAL'),
    ],
];
