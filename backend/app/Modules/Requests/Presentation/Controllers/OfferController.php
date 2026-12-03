<?php

declare(strict_types=1);

namespace App\Modules\Requests\Presentation\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Mission;
use App\Models\MissionStep;
use App\Models\Offer;
use App\Models\ServiceRequest;
use App\Modules\Identity\Presentation\Resources\UserPublicResource;
use App\Modules\Moderation\Domain\ContactDetectorService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class OfferController extends Controller
{
    public function __construct(private readonly ContactDetectorService $detector)
    {
    }

    public function store(Request $request, int $id): JsonResponse
    {
        $sr = ServiceRequest::findOrFail($id);
        $user = $request->user();

        if ($sr->client_id === $user->id) {
            return response()->json(['message' => 'Le client ne peut pas soumettre une offre sur sa propre demande.'], 422);
        }

        if ($sr->status !== 'published') {
            return response()->json(['message' => 'Cette demande n accepte plus de nouvelles offres.'], 422);
        }

        $validated = $request->validate([
            'amount_xof' => ['required', 'integer', 'min:500'],
            'estimated_delay_hours' => ['required', 'integer', 'min:1', 'max:720'],
            'proposal_note' => ['nullable', 'string', 'max:1000'],
        ]);

        $noteFiltered = $validated['proposal_note'] ?? null;
        $warning = null;
        if ($noteFiltered) {
            $check = $this->detector->inspect($noteFiltered, $user->id, 'offer');
            $noteFiltered = $check['filtered'];
            $warning = $check['warning'];
        }

        $offer = Offer::updateOrCreate(
            ['request_id' => $sr->id, 'intervenant_id' => $user->id],
            [
                'amount_xof' => $validated['amount_xof'],
                'estimated_delay_hours' => $validated['estimated_delay_hours'],
                'proposal_note' => $noteFiltered,
                'status' => 'pending',
            ]
        );

        $offer->load('intervenant');

        return response()->json([
            'data' => [
                'id' => $offer->id,
                'request_id' => $offer->request_id,
                'amount_xof' => $offer->amount_xof,
                'estimated_delay_hours' => $offer->estimated_delay_hours,
                'proposal_note' => $offer->proposal_note,
                'status' => $offer->status,
                'intervenant' => new UserPublicResource($offer->intervenant),
            ],
            'moderation_warning' => $warning,
        ], 201);
    }

    public function accept(Request $request, int $id): JsonResponse
    {
        $offer = Offer::with('request')->findOrFail($id);
        $sr = $offer->request;
        $user = $request->user();

        if ($sr->client_id !== $user->id && ! $user->isStaff()) {
            return response()->json(['message' => 'Action réservée au client auteur de la demande.'], 403);
        }

        if ($sr->mission) {
            return response()->json([
                'message' => 'Une mission existe déjà pour cette demande.',
                'mission_id' => $sr->mission->id,
            ], 200);
        }

        $deliveryCode = strtoupper(Str::random(6));

        $mission = DB::transaction(function () use ($offer, $sr, $user, $deliveryCode): Mission {
            Offer::where('request_id', $sr->id)->where('id', '!=', $offer->id)->update(['status' => 'rejected']);
            $offer->update(['status' => 'accepted']);
            $sr->update(['status' => 'assigned']);

            $mission = Mission::create([
                'request_id' => $sr->id,
                'accepted_offer_id' => $offer->id,
                'client_id' => $sr->client_id,
                'intervenant_id' => $offer->intervenant_id,
                'status' => 'assigned',
                'progress_percent' => 15,
                'current_zone' => $sr->public_zone,
                'delivery_code_hash' => Hash::make($deliveryCode),
                'delivery_code_hint' => $deliveryCode,
            ]);

            MissionStep::create([
                'mission_id' => $mission->id,
                'actor_id' => $user->id,
                'step_status' => 'assigned',
                'comment' => "Offre retenue ({$offer->amount_xof} FCFA). Code de remise généré.",
            ]);

            return $mission;
        });

        $mission->load(['request', 'client', 'intervenant', 'steps']);

        return response()->json([
            'message' => 'Offre acceptée et mission créée.',
            'data' => [
                'id' => $mission->id,
                'status' => $mission->status,
                'progress_percent' => $mission->progress_percent,
                'current_zone' => $mission->current_zone,
                'delivery_code_preview' => $deliveryCode,
                'request_reference' => $sr->reference,
            ],
        ]);
    }
}
