<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ProviderProfile;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ProviderValidationController extends Controller
{
    /**
     * Lister les dossiers des intervenants en attente.
     */
    public function index()
    {
        $profiles = ProviderProfile::with('user:id,name,email')
            ->where('status', 'en_attente')
            ->latest()
            ->get();

        return response()->json([
            'message' => 'Liste des intervenants en attente.',
            'data' => $profiles,
        ]);
    }

    /**
     * Consulter le dossier d'un intervenant.
     */
    public function show(int $id)
    {
        $profile = ProviderProfile::with(
            'user:id,name,email',
            'validator:id,name,email'
        )->findOrFail($id);

        return response()->json([
            'message' => 'Détails du dossier intervenant.',
            'data' => $profile,
        ]);
    }

    /**
     * Valider un intervenant.
     */
    public function approve(Request $request, int $id)
    {
        $profile = DB::transaction(function () use ($request, $id) {
            $profile = ProviderProfile::whereKey($id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($profile->status !== 'en_attente') {
                return null;
            }

            $profile->update([
                'status' => 'valide',
                'rejection_reason' => null,
                'validated_by' => $request->user()->id,
                'validated_at' => now(),
            ]);

            return $profile->fresh([
                'user:id,name,email',
                'validator:id,name,email',
            ]);
        });

        if (!$profile) {
            return response()->json([
                'message' => 'Ce dossier a déjà fait l’objet d’une décision.',
            ], 409);
        }

        return response()->json([
            'message' => 'Intervenant validé avec succès.',
            'data' => $profile,
        ]);
    }

    /**
     * Rejeter un intervenant avec un motif obligatoire.
     */
    public function reject(Request $request, int $id)
    {
        $validated = $request->validate([
            'rejection_reason' => [
                'required',
                'string',
                'min:5',
                'max:1000',
            ],
        ]);

        $profile = DB::transaction(function () use (
            $request,
            $id,
            $validated
        ) {
            $profile = ProviderProfile::whereKey($id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($profile->status !== 'en_attente') {
                return null;
            }

            $profile->update([
                'status' => 'rejete',
                'rejection_reason' => $validated['rejection_reason'],
                'validated_by' => $request->user()->id,
                'validated_at' => now(),
            ]);

            return $profile->fresh([
                'user:id,name,email',
                'validator:id,name,email',
            ]);
        });

        if (!$profile) {
            return response()->json([
                'message' => 'Ce dossier a déjà fait l’objet d’une décision.',
            ], 409);
        }

        return response()->json([
            'message' => 'Intervenant rejeté.',
            'data' => $profile,
        ]);
    }
}
