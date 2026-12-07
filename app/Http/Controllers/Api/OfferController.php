<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Api\Concerns\GuardsContacts;
use App\Http\Controllers\Controller;
use App\Models\ServiceRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class OfferController extends Controller
{
    use GuardsContacts;

    public function store(Request $request)
    {
        $user = $request->user();

        $hasProviderRole = $user->roles()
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
                'min:10',
            ],
            'price' => [
                'required',
                'integer',
                'min:1',
            ],
            'estimated_days' => [
                'required',
                'integer',
                'min:1',
                'max:365',
            ],
        ]);

        $scan = $this->scanContacts($user, [
            'description' => $validated['description'],
        ]);

        if ($scan['restricted']) {
            return $this->contactRestrictionResponse(
                $user,
                'offer'
            );
        }

        $validated['description'] = $scan['masked']['description']
            ?? $validated['description'];

        $offer = DB::transaction(function () use ($user, $validated) {
            $providerProfile = $user->providerProfile()
                ->lockForUpdate()
                ->first();

            if (!$providerProfile || $providerProfile->status !== 'valide') {
                return ['error' => 'provider_not_validated'];
            }

            $serviceRequest = ServiceRequest::whereKey(
                $validated['service_request_id']
            )
                ->lockForUpdate()
                ->firstOrFail();

            if ($serviceRequest->status !== 'ouverte') {
                return ['error' => 'request_not_open'];
            }

            $alreadyExists = $serviceRequest->offers()
                ->where('provider_id', $user->id)
                ->exists();

            if ($alreadyExists) {
                return ['error' => 'duplicate_offer'];
            }

            return $serviceRequest->offers()->create([
                'provider_id' => $user->id,
                'description' => $validated['description'],
                'price' => $validated['price'],
                'estimated_days' => $validated['estimated_days'],
                'status' => 'en_attente',
            ]);
        });

        if (is_array($offer)) {
            if ($offer['error'] === 'provider_not_validated') {
                return response()->json([
                    'message' => 'Votre profil prestataire doit être validé par un responsable avant de publier des offres.',
                ], 403);
            }

            if ($offer['error'] === 'request_not_open') {
                return response()->json([
                    'message' => 'Cette demande n’est plus ouverte aux offres.',
                ], 409);
            }

            if ($offer['error'] === 'duplicate_offer') {
                return response()->json([
                    'message' => 'Vous avez déjà proposé une offre pour cette demande.',
                ], 409);
            }
        }

        $this->recordContactFindings(
            $user,
            'offer',
            $offer->id ?? null,
            $scan['detections']
        );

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

    public function accept(
        Request $request,
        int $requestId,
        int $offerId
    ) {
        $result = DB::transaction(function () use (
            $request,
            $requestId,
            $offerId
        ) {
            $serviceRequest = $request->user()
                ->serviceRequests()
                ->whereKey($requestId)
                ->lockForUpdate()
                ->firstOrFail();

            if ($serviceRequest->status !== 'ouverte') {
                return false;
            }

            $offer = $serviceRequest->offers()
                ->whereKey($offerId)
                ->lockForUpdate()
                ->firstOrFail();

            if ($serviceRequest->offers()
                ->where('status', 'acceptee')
                ->exists()) {
                return false;
            }

            if ($offer->status !== 'en_attente') {
                return false;
            }

            // Accepter l'offre choisie.
            $offer->update([
                'status' => 'acceptee',
            ]);

            // Refuser les autres offres encore en attente.
            $serviceRequest->offers()
                ->where('id', '!=', $offer->id)
                ->where('status', 'en_attente')
                ->update([
                    'status' => 'refusee',
                ]);

            // Fermer la demande aux nouvelles offres.
            $serviceRequest->update([
                'status' => 'attribuee',
            ]);

            return $offer->load('provider:id,name');
        });

        if (!$result) {
            return response()->json([
                'message' => 'Cette demande possède déjà une offre acceptée, n’est plus ouverte ou cette offre n’est plus disponible.',
            ], 409);
        }

        return response()->json([
            'message' => 'Offre acceptée avec succès. La demande est maintenant attribuée.',
            'data' => $result,
        ]);
    }
}
