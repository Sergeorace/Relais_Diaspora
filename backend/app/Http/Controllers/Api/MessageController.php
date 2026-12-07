<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Message;
use App\Models\Mission;
use App\Events\MessageSent;
use App\Http\Controllers\Api\Concerns\GuardsContacts;
use Illuminate\Http\Request;

class MessageController extends Controller
{
    use GuardsContacts;

    /**
     * Vérifier que l'utilisateur est partie prenante de la mission
     * (client propriétaire de la demande ou prestataire assigné).
     */
    private function findParticipantMission(Request $request, int $missionId): Mission
    {
        $mission = Mission::with('serviceRequest')
            ->whereKey($missionId)
            ->firstOrFail();

        $user = $request->user();

        $isParticipant =
            $mission->serviceRequest->user_id === $user->id ||
            $mission->provider_id === $user->id;

        abort_unless($isParticipant, 404);

        return $mission;
    }

    /**
     * Envoyer un message dans le chat de la mission.
     */
    public function store(Request $request, int $missionId)
    {
        $validated = $request->validate([
            'body' => ['required', 'string', 'min:1', 'max:2000'],
        ]);

        $mission = $this->findParticipantMission($request, $missionId);

        $scan = $this->scanContacts($request->user(), [
            'body' => $validated['body'],
        ]);

        if ($scan['restricted']) {
            return $this->contactRestrictionResponse(
                $request->user(),
                'message',
                null,
                $mission->id
            );
        }

        $message = $mission->messages()->create([
            'user_id' => $request->user()->id,
            'body' => $scan['masked']['body'] ?? $validated['body'],
        ]);

        $this->recordContactFindings(
            $request->user(),
            'message',
            $message->id,
            $scan['detections'],
            $mission->id
        );

        $message->load('user:id,name');

        MessageSent::dispatch($message);

        return response()->json([
            'message' => 'Message envoyé.',
            'data' => $message,
        ], 201);
    }

    /**
     * Historique des messages de la mission.
     */
    public function index(Request $request, int $missionId)
    {
        $mission = $this->findParticipantMission($request, $missionId);

        $messages = $mission->messages()
            ->with('user:id,name')
            ->oldest()
            ->paginate(50);

        return response()->json([
            'message' => 'Historique des messages.',
            'data' => $messages,
        ]);
    }
}
