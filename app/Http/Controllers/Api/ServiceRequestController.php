<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ServiceRequest;
use Illuminate\Http\Request;

class ServiceRequestController extends Controller
{
    /**
     * Supprimer une demande.
     */
    public function destroy(Request $request, int $id)
    {
        $serviceRequest = $request->user()
            ->serviceRequests()
            ->withCount(['offers', 'missions'])
            ->findOrFail($id);

        if (
            $serviceRequest->offers_count > 0 ||
            $serviceRequest->missions_count > 0
        ) {
            return response()->json([
                'message' => 'Impossible de supprimer une demande ayant déjà reçu des offres ou possédant une mission.',
            ], 409);
        }

        $serviceRequest->delete();

        return response()->json([
            'message' => 'Demande supprimée avec succès.',
        ]);
    }

    /**
     * Modifier une demande.
     */
    public function update(Request $request, int $id)
    {
        $serviceRequest = $request->user()
            ->serviceRequests()
            ->withCount(['missions'])
            ->findOrFail($id);

        $hasAcceptedOffer = $serviceRequest->offers()
            ->where('status', 'acceptee')
            ->exists();

        if ($hasAcceptedOffer || $serviceRequest->missions_count > 0) {
            return response()->json([
                'message' => 'Cette demande ne peut plus être modifiée car une offre a été acceptée ou une mission a été créée.',
            ], 409);
        }

        if ($serviceRequest->status !== 'ouverte') {
            return response()->json([
                'message' => 'Seules les demandes ouvertes peuvent être modifiées.',
            ], 409);
        }

        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'description' => ['sometimes', 'required', 'string'],
        ]);

        $serviceRequest->update($validated);

        return response()->json([
            'message' => 'Demande modifiée avec succès.',
            'data' => $serviceRequest,
        ]);
    }

    /**
     * Consulter une demande précise.
     */
    public function show(Request $request, int $id)
    {
        $serviceRequest = $request->user()
            ->serviceRequests()
            ->findOrFail($id);

        return response()->json([
            'message' => 'Détails de la demande.',
            'data' => $serviceRequest,
        ]);
    }

    /**
     * Créer une demande.
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'description' => ['required', 'string'],
        ]);

        $serviceRequest = $request->user()
            ->serviceRequests()
            ->create($validated);

        return response()->json([
            'message' => 'Demande créée avec succès.',
            'data' => $serviceRequest,
        ], 201);
    }

    /**
     * Lister les demandes de l'utilisateur connecté.
     */
    public function index(Request $request)
    {
        $requests = $request->user()
            ->serviceRequests()
            ->latest()
            ->get();

        return response()->json([
            'message' => 'Liste de vos demandes.',
            'data' => $requests,
        ]);
    }
}
