<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Mission;
use App\Services\LiveKitTokenService;
use Illuminate\Http\Request;
use RuntimeException;

class CallController extends Controller
{
    /**
     * Générer un jeton LiveKit pour rejoindre l'appel audio de la
     * mission. Réservé au client propriétaire et au prestataire.
     */
    public function token(Request $request, int $missionId)
    {
        $mission = Mission::with('serviceRequest')
            ->whereKey($missionId)
            ->firstOrFail();

        $user = $request->user();

        $isParticipant =
            $mission->serviceRequest->user_id === $user->id ||
            $mission->provider_id === $user->id;

        abort_unless($isParticipant, 404);

        abort_if(
            in_array($mission->status, ['terminee', 'annulee'], true),
            409,
            'L\'appel n\'est plus possible pour cette mission.'
        );

        $room = "mission-{$mission->id}";

        // Identité pseudonyme : ni le nom réel ni l'identifiant
        // interne de l'utilisateur ne sont exposés aux autres
        // participants (CDC section 04).
        $isClient = $mission->serviceRequest->user_id === $user->id;
        $role = $isClient ? 'client' : 'provider';
        $identity = "m{$mission->id}-{$role}";
        $displayName = $isClient ? 'Client' : 'Prestataire';

        try {
            $token = app(LiveKitTokenService::class)->createAccessToken(
                $identity,
                $displayName,
                $room
            );
        } catch (RuntimeException) {
            return response()->json([
                'message' => 'Le service d\'appel audio est temporairement indisponible.',
            ], 503);
        }

        return response()->json([
            'message' => 'Jeton d\'accès à l\'appel généré.',
            'data' => [
                'token' => $token,
                'url' => config('livekit.url'),
                'room' => $room,
                'identity' => $identity,
                'expires_in' => (int) config('livekit.token_ttl', 300),
            ],
        ]);
    }
}
