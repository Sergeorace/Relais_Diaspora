<?php

declare(strict_types=1);

namespace App\Modules\Identity\Presentation\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Conformite Loi togolaise n° 2019-014 (portabilite, finalite, suppression/anonymisation).
 */
class PrivacyController extends Controller
{
    public function export(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            'legal_basis' => 'Loi togolaise n° 2019-014 relative a la protection des donnees a caractere personnel',
            'purpose' => 'Mise en relation securisee sans exposition de contacts et paiement par sequestre simule',
            'consent_accepted_at' => $user->consent_accepted_at,
            'data_retention_until' => $user->data_retention_until,
            'profile' => [
                'pseudonym' => $user->pseudonym,
                'role' => $user->role,
                'verification_status' => $user->verification_status,
                'created_at' => $user->created_at,
            ],
        ]);
    }

    public function anonymize(Request $request): JsonResponse
    {
        $user = $request->user();
        $suffix = $user->id.'_'.now()->timestamp;

        $user->update([
            'full_name' => 'Compte Anonymise',
            'pseudonym' => 'Anonyme_'.$suffix,
            'email' => "anonymized_{$suffix}@deleted.local",
            'phone_encrypted' => null,
            'verification_status' => 'rejected',
        ]);

        $user->tokens()->delete();

        return response()->json([
            'message' => 'Donnees personnelles anonymisees conformement a la loi n° 2019-014.',
        ]);
    }
}
