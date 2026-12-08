<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Api\Concerns\GuardsContacts;
use App\Http\Controllers\Controller;
use App\Models\Mission;
use App\Models\Review;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ReviewController extends Controller
{
    use GuardsContacts;

    public function store(Request $request, int $missionId)
    {
        $validated = $request->validate([
            'rating' => ['required', 'integer', 'min:1', 'max:5'],
            'comment' => ['nullable', 'string', 'max:2000'],
        ]);

        $scan = $this->scanContacts(
            $request->user(),
            array_filter(['comment' => $validated['comment'] ?? null], 'is_string')
        );

        if ($scan['restricted']) {
            return $this->contactRestrictionResponse(
                $request->user(),
                'review',
                null,
                $missionId
            );
        }

        $review = DB::transaction(function () use ($request, $missionId, $validated, $scan) {

            $mission = Mission::with('serviceRequest')
                ->whereKey($missionId)
                ->lockForUpdate()
                ->firstOrFail();

            // Seul le client propriétaire peut laisser un avis
            abort_unless(
                $mission->serviceRequest->user_id === $request->user()->id,
                404
            );

            // L'avis est autorisé uniquement après confirmation
            if ($mission->status !== 'terminee') {
                abort(409, 'Vous devez confirmer la réception avant de laisser un avis.');
            }

            // Une seule évaluation par mission
            if ($mission->review()->exists()) {
                abort(409, 'Vous avez déjà évalué cette mission.');
            }

            return Review::create([
                'mission_id' => $mission->id,
                'client_id' => $request->user()->id,
                'provider_id' => $mission->provider_id,
                'rating' => $validated['rating'],
                'comment' => $scan['masked']['comment']
                    ?? ($validated['comment'] ?? null),
            ]);
        });

        $this->recordContactFindings(
            $request->user(),
            'review',
            $review->id,
            $scan['detections'],
            $missionId
        );

        return response()->json([
            'message' => 'Avis publié avec succès.',
            'data' => $review->load([
                'client:id,name',
                'provider:id,name',
                'mission:id,status',
            ]),
        ], 201);
    }

    /**
     * Consulter l'avis d'une mission (participants uniquement).
     */
    public function show(Request $request, int $missionId)
    {
        $mission = Mission::with('serviceRequest')
            ->whereKey($missionId)
            ->firstOrFail();

        $user = $request->user();

        $isParticipant =
            $mission->serviceRequest->user_id === $user->id ||
            $mission->provider_id === $user->id;

        abort_unless($isParticipant, 404);

        $review = $mission->review()
            ->with(['client:id,name', 'provider:id,name'])
            ->first();

        if (!$review) {
            return response()->json([
                'message' => 'Aucun avis pour cette mission.',
            ], 404);
        }

        return response()->json([
            'message' => 'Avis de la mission.',
            'data' => $review,
        ]);
    }
}
