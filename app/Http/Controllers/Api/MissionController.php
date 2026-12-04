<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Offer;
use App\Models\Mission;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class MissionController extends Controller
{
    
    public function store(Request $request, int $offerId)
    {
        $mission = DB::transaction(function () use ($request, $offerId) {

        // Verrouiller l'offre pendant la création
        $offer = Offer::with('serviceRequest')
            ->whereKey($offerId)
            ->lockForUpdate()
            ->firstOrFail();

        // Vérifier que le client connecté possède la demande
        abort_unless(
            $offer->serviceRequest->user_id === $request->user()->id,
            404
        );

        // Vérifier que l'offre a été acceptée
        abort_unless(
            $offer->status === 'acceptee',
            409,
            'Seules les offres acceptées peuvent générer une mission.'
        );

        // Empêcher la création de plusieurs missions pour la même offre
        if ($offer->mission()->exists()) {
            abort(409, 'Une mission existe déjà pour cette offre.');
        }

        return Mission::create([
            'offer_id' => $offer->id,
            'service_request_id' => $offer->service_request_id,
            'provider_id' => $offer->provider_id,
            'status' => 'en_attente',
        ]);
    });

        return response()->json([
            'message' => 'Mission créée avec succès.',
            'data' => $mission->load([
            'offer',
            'serviceRequest',
            'provider:id,name',
            ]),
        ], 201);
    }


    public function start(Request $request, int $missionId)
    {
        $mission = Mission::whereKey($missionId)
            ->where('provider_id', $request->user()->id)
            ->firstOrFail();

        if ($mission->status !== 'en_attente') {
            return response()->json([
            'message' => 'Cette mission ne peut pas être démarrée.',
            ], 409);
        }

        $mission->update([
            'status' => 'en_cours',
            'started_at' => now(),
        ]);

        return response()->json([
            'message' => 'Mission démarrée avec succès.',
            'data' => $mission->load('provider:id,name'),
        ]);

        
    }


    public function complete(Request $request, int $missionId)
    {
        $mission = Mission::whereKey($missionId)
            ->where('provider_id', $request->user()->id)
            ->firstOrFail();

        if ($mission->status !== 'en_cours') {
            return response()->json([
                'message' => 'Seule une mission en cours peut être terminée.',
            ], 409);
        }

        DB::transaction(function () use ($mission) {
            $mission->update([
            'status' => 'terminee',
            'completed_at' => now(),
            ]);

            $mission->serviceRequest()->update([
                'status' => 'terminee',
                ]);
            });
            return response()->json([
                'message' => 'Mission terminée avec succès.',
                'data' => $mission->load('provider:id,name'),
            ]);
        }



}
