<?php

namespace App\Services;

use Firebase\JWT\JWT;
use RuntimeException;

class LiveKitTokenService
{
    /**
     * Durée de validité par défaut du jeton d'accès, en secondes.
     */
    private const DEFAULT_TTL = 300;

    /**
     * Générer un jeton d'accès LiveKit de courte durée permettant
     * à un participant de rejoindre une salle. Aucun droit
     * d'enregistrement ou d'administration n'est accordé (CDC 04).
     */
    public function createAccessToken(
        string $identity,
        string $name,
        string $room,
        ?int $ttlSeconds = null
    ): string {
        $apiKey = config('livekit.api_key');
        $apiSecret = config('livekit.api_secret');

        if (blank($apiKey) || blank($apiSecret)) {
            throw new RuntimeException('LiveKit is not configured.');
        }

        $ttlSeconds ??= (int) config('livekit.token_ttl', self::DEFAULT_TTL);

        $now = time();

        $payload = [
            'iss' => $apiKey,
            'sub' => $identity,
            'name' => $name,
            'nbf' => $now - 10,
            'exp' => $now + $ttlSeconds,
            'video' => [
                'roomJoin' => true,
                'room' => $room,
                'roomAdmin' => false,
                'roomRecord' => false,
                'recorder' => false,
                // Appel vidéo et audio dans l'app (bonus F17).
                'sources' => ['camera', 'microphone'],
            ],
        ];

        return JWT::encode($payload, $apiSecret, 'HS256');
    }
}
