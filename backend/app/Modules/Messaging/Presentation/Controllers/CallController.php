<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Presentation\Controllers;

use App\Http\Controllers\Controller;
use App\Models\CallSession;
use App\Models\Mission;
use Firebase\JWT\JWT;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class CallController extends Controller
{
    public function issueToken(Request $request, int $id): JsonResponse
    {
        $mission = Mission::findOrFail($id);
        $user = $request->user();

        if ($mission->client_id !== $user->id && $mission->intervenant_id !== $user->id && ! $user->isStaff()) {
            return response()->json(['message' => 'Accès refusé à cet appel.'], 403);
        }

        $validated = $request->validate([
            'call_type' => ['nullable', Rule::in(['audio', 'video'])],
        ]);

        $callType = $validated['call_type'] ?? 'audio';
        $roomName = 'relais-mission-'.$mission->id;

        CallSession::create([
            'mission_id' => $mission->id,
            'initiated_by' => $user->id,
            'room_name' => $roomName,
            'call_type' => $callType,
        ]);

        $apiKey = (string) env('LIVEKIT_API_KEY', 'devkey');
        $apiSecret = (string) env('LIVEKIT_API_SECRET', 'change_me_livekit_secret_min_32_chars_long');
        $now = time();

        $payload = [
            'iss' => $apiKey,
            'sub' => 'user_'.$user->id,
            'name' => $user->pseudonym,
            'nbf' => $now,
            'exp' => $now + 900,
            'video' => [
                'roomJoin' => true,
                'room' => $roomName,
                'canPublish' => true,
                'canSubscribe' => true,
            ],
        ];

        $token = JWT::encode($payload, $apiSecret, 'HS256');

        return response()->json([
            'token' => $token,
            'room_name' => $roomName,
            'call_type' => $callType,
            'pseudonym' => $user->pseudonym,
            'ws_url' => (string) env('LIVEKIT_WS_URL', 'ws://localhost:7880'),
        ]);
    }
}
