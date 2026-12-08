<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ProviderProfile;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class ProviderIdentityDocumentController extends Controller
{
    /**
     * Déposer ou remplacer sa pièce d'identité.
     */
    public function upload(Request $request)
    {
        $validated = $request->validate([
            'identity_document' => [
                'required',
                'file',
                'mimes:jpg,jpeg,png,pdf',
                'max:5120',
            ],
        ]);

        $user = $request->user();
        $profile = $user->providerProfile;

        if (!$profile) {
            return response()->json([
                'message' => 'Aucun profil prestataire associé à ce compte.',
            ], 404);
        }

        if ($profile->status === 'valide') {
            return response()->json([
                'message' => 'Votre profil est déjà validé. Contactez un responsable pour modifier votre pièce d’identité.',
            ], 409);
        }

        $oldPath = $profile->identity_document_path;

        $path = $validated['identity_document']->store(
            'provider-identity-documents/'.$user->id,
            'local'
        );

        if (!$path) {
            return response()->json([
                'message' => 'Impossible de stocker le document.',
            ], 500);
        }

        $profile->update([
            'identity_document_path' => $path,
            'identity_document_submitted_at' => now(),
            'status' => 'en_attente',
            'rejection_reason' => null,
            'validated_by' => null,
            'validated_at' => null,
        ]);

        if ($oldPath && $oldPath !== $path) {
            Storage::disk('local')->delete($oldPath);
        }

        return response()->json([
            'message' => 'Pièce d’identité déposée avec succès.',
            'submitted_at' => $profile->identity_document_submitted_at,
        ], 201);
    }

    /**
     * Télécharger la pièce d'identité d'un prestataire.
     */
    public function download(int $id)
    {
        $profile = ProviderProfile::findOrFail($id);

        $path = $profile->identity_document_path;

        if (!$path || !Storage::disk('local')->exists($path)) {
            return response()->json([
                'message' => 'Aucune pièce d’identité disponible.',
            ], 404);
        }

        $extension = pathinfo($path, PATHINFO_EXTENSION);

        $mimeType = Storage::disk('local')->mimeType($path);

        return response()->streamDownload(
            function () use ($path) {
                echo Storage::disk('local')->get($path);
            },
            'piece-identite-prestataire-'.$profile->id.'.'.$extension,
            [
                'Content-Type' => $mimeType ?: 'application/octet-stream',
                'X-Content-Type-Options' => 'nosniff',
            ]
        );
    }
}
