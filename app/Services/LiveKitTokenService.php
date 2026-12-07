<?php

namespace App\Services;

use Firebase\JWT\JWT;
use RuntimeException;

class LiveKitTokenService
{
    /**
     * Durée de validité du jeton d'accès, en secondes.
     */
    private const TOKEN_TTL = 3600;

    /**
     * Générer un jeton d'accès LiveKit permettant à un participant
     * de rejoindre une salle audio/vidéo.
     */
    public function createAccessToken(
        string $identity,
        string $name,
        string $room,
        int $ttlSeconds = self::TOKEN_TTL
    ): string {
        $apiKey = config('livekit.api_key');
        $apiSecret = config('livekit.api_secret');

        if (blank($apiKey) || blank($apiSecret)) {
            throw new RuntimeException('LiveKit is not configured.');
        }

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
            ],
        ];

        return JWT::encode($payload, $apiSecret, 'HS256');
    }
}
