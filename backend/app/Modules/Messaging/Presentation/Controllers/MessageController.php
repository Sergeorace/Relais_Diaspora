<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Presentation\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Message;
use App\Models\Mission;
use App\Modules\Identity\Presentation\Resources\UserPublicResource;
use App\Modules\Moderation\Domain\ContactDetectorService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MessageController extends Controller
{
    public function __construct(private readonly ContactDetectorService $detector)
    {
    }

    public function index(Request $request, int $id): JsonResponse
    {
        $mission = Mission::findOrFail($id);
        $user = $request->user();

        if ($mission->client_id !== $user->id && $mission->intervenant_id !== $user->id && ! $user->isStaff()) {
            return response()->json(['message' => 'Accès refusé à cette conversation.'], 403);
        }

        $messages = $mission->messages()->with('sender')->get()->map(fn (Message $m) => [
            'id' => $m->id,
            'mission_id' => $m->mission_id,
            'body_filtered' => $m->body_filtered,
            'moderation_action' => $m->moderation_action,
            'risk_score' => $m->risk_score,
            'sender' => new UserPublicResource($m->sender),
            'created_at' => $m->created_at?->toIso8601String(),
        ]);

        return response()->json(['data' => $messages]);
    }

    public function store(Request $request, int $id): JsonResponse
    {
        $mission = Mission::findOrFail($id);
        $user = $request->user();

        if ($mission->client_id !== $user->id && $mission->intervenant_id !== $user->id && ! $user->isStaff()) {
            return response()->json(['message' => 'Accès refusé à cette conversation.'], 403);
        }

        $validated = $request->validate([
            'body' => ['required', 'string', 'min:1', 'max:2000'],
        ]);

        $check = $this->detector->inspect($validated['body'], $user->id, 'message', $mission->id);

        $message = Message::create([
            'mission_id' => $mission->id,
            'sender_id' => $user->id,
            'body_filtered' => $check['filtered'],
            'moderation_action' => $check['action'],
            'risk_score' => $check['score'],
        ]);

        $message->load('sender');

        return response()->json([
            'data' => [
                'id' => $message->id,
                'mission_id' => $message->mission_id,
                'body_filtered' => $message->body_filtered,
                'moderation_action' => $message->moderation_action,
                'risk_score' => $message->risk_score,
                'sender' => new UserPublicResource($message->sender),
                'created_at' => $message->created_at?->toIso8601String(),
            ],
            'warning' => $check['warning'],
        ], 201);
    }
}
