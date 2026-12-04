<?php

namespace App\Http\Controllers\Api;

use Illuminate\Support\Facades\DB;
use App\Http\Controllers\Controller;
use App\Models\Offer;
use App\Models\ServiceRequest;
use Illuminate\Http\Request;

class OfferController extends Controller
{
    public function store(Request $request)
    {
        

    // Vérifier que l'utilisateur possède le rôle Prestataire
    $hasProviderRole = $request->user()
        ->roles()
        ->where('slug', 'prestataire')
        ->exists();

    if (!$hasProviderRole) {
        return response()->json([
            'message' => 'Seuls les prestataires peuvent publier des offres.',
        ], 403);
    }   
        $validated = $request->validate([
            'service_request_id' => [
                'required',
                'integer',
                'exists:requests,id',
            ],
            'description' => [
                'required',
                'string',
            ],
            'price' => [
                'required',
                'integer',
                'min:1',
            ],
        ]);

        $serviceRequest = ServiceRequest::findOrFail(
            $validated['service_request_id']
        );

        $offer = $serviceRequest->offers()->create([
            'provider_id' => $request->user()->id,
            'description' => $validated['description'],
            'price' => $validated['price'],
        ]);

        return response()->json([
            'message' => 'Offre créée avec succès.',
            'data' => $offer,
        ], 201);
    }


    public function index(Request $request, int $requestId)
    {
        $serviceRequest = $request->user()
            ->serviceRequests()
            ->findOrFail($requestId);

        $offers = $serviceRequest->offers()
            ->with('provider:id,name')
            ->latest()
            ->get();

        return response()->json([
            'message' => 'Liste des offres reçues.',
            'data' => $offers,
        ]);
    }


public function accept(Request $request, int $requestId, int $offerId)
{
    $result = DB::transaction(function () use ($request, $requestId, $offerId) {

        // Vérifier que la demande appartient au client connecté
        $serviceRequest = $request->user()
            ->serviceRequests()
            ->whereKey($requestId)
            ->lockForUpdate()
            ->firstOrFail();

        // Vérifier que l'offre appartient à cette demande
        $offer = $serviceRequest->offers()
            ->whereKey($offerId)
            ->lockForUpdate()
            ->firstOrFail();

        // Empêcher une deuxième acceptation
        if ($serviceRequest->offers()
            ->where('status', 'acceptee')
            ->exists()) {
            return false;
        }

        // Vérifier que l'offre est encore en attente
        if ($offer->status !== 'en_attente') {
            return false;
        }

        // Accepter l'offre choisie
        $offer->update([
            'status' => 'acceptee',
        ]);

        // Refuser toutes les autres offres en attente
        $serviceRequest->offers()
            ->where('id', '!=', $offer->id)
            ->where('status', 'en_attente')
            ->update([
                'status' => 'refusee',
            ]);

        return $offer->load('provider:id,name');
    });

    if (!$result) {
            return response()->json([
                'message' => 'Cette demande possède déjà une offre acceptée ou cette offre n’est plus disponible.',
            ], 409);
        }

        return response()->json([
            'message' => 'Offre acceptée avec succès.',
            'data' => $result,
        ]);
    }


}
