<?php

namespace App\Http\Controllers\Api\Concerns;

use App\Models\User;
use App\Services\ContactDetectionService;
use Illuminate\Http\JsonResponse;

trait GuardsContacts
{
    /**
     * Analyser des champs texte et renvoyer les champs masqués.
     */
    protected function scanContacts(User $user, array $fields): array
    {
        return app(ContactDetectionService::class)->scanFields($user, $fields);
    }

    /**
     * Journaliser les détections et créer l'alerte responsable.
     */
    protected function recordContactFindings(
        User $user,
        string $context,
        ?int $contextId,
        array $detections,
        ?int $missionId = null
    ): void {
        if ($detections === []) {
            return;
        }

        app(ContactDetectionService::class)->record(
            $user,
            $context,
            $contextId,
            $detections,
            $missionId
        );
    }

    /**
     * Réponse 403 + alerte lorsque le compte est restreint.
     */
    protected function contactRestrictionResponse(
        User $user,
        string $context,
        ?int $contextId = null,
        ?int $missionId = null
    ): JsonResponse {
        app(ContactDetectionService::class)->alertRestriction(
            $user,
            $context,
            $contextId,
            $missionId
        );

        return response()->json([
            'message' => 'Votre compte est temporairement restreint : le partage de coordonnées est interdit.',
        ], 403);
    }
}
