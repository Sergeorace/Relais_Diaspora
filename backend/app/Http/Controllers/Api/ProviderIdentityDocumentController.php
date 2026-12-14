<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ProviderProfile;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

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

        $ext = strtolower($validated['identity_document']->getClientOriginalExtension() ?: 'bin');
        $path = "provider-identity-documents/{$user->id}/" . Str::uuid() . ".{$ext}.enc";
        $stored = Storage::disk('local')->put(
            $path,
            Crypt::encryptString(base64_encode($validated['identity_document']->get()))
        );

        if (!$stored) {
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

        $raw = Storage::disk('local')->get($path);
        $content = $raw;
        $isEncryptedFile = str_ends_with($path, '.enc');

        if ($isEncryptedFile) {
            try {
                $decrypted = Crypt::decryptString($raw);
                $decoded = base64_decode($decrypted, true);
                $content = $decoded !== false ? $decoded : $decrypted;
            } catch (DecryptException) {
                $content = $raw;
            }
        }

        $cleanName = preg_replace('/\.enc$/', '', $path);
        $extension = pathinfo($cleanName, PATHINFO_EXTENSION) ?: 'bin';
        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $mimeType = $finfo->buffer($content) ?: 'application/octet-stream';

        return response()->streamDownload(
            function () use ($content) {
                echo $content;
            },
            'piece-identite-prestataire-'.$profile->id.'.'.$extension,
            [
                'Content-Type' => $mimeType,
                'X-Content-Type-Options' => 'nosniff',
            ]
        );
    }
}
