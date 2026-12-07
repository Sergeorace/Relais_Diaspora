<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Mission;
use App\Models\ServiceRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class MissionReportController extends Controller
{
    /**
     * Dépôt du compte rendu par le prestataire de la mission.
     */
    public function submit(Request $request, int $missionId)
    {
        $validated = $request->validate([
            'report' => ['required', 'string', 'min:10', 'max:5000'],
        ]);

        $mission = DB::transaction(function () use (
            $request,
            $missionId,
            $validated
        ) {
            $mission = Mission::with('serviceRequest')
                ->whereKey($missionId)
                ->where('provider_id', $request->user()->id)
                ->lockForUpdate()
                ->firstOrFail();

            abort_unless(
                $mission->serviceRequest->type === ServiceRequest::TYPE_SERVICE,
                409,
                'Le compte rendu ne concerne que les missions de type service.'
            );

            if (!in_array($mission->status, ['en_cours', 'attente_confirmation'], true)) {
                abort(409, 'Le compte rendu ne peut être déposé que pendant la mission.');
            }

            $mission->update([
                'report' => $validated['report'],
                'report_submitted_at' => now(),
            ]);

            return $mission;
        });

        return response()->json([
            'message' => 'Compte rendu enregistré avec succès.',
            'data' => [
                'mission_id' => $mission->id,
                'report_submitted_at' => $mission->report_submitted_at,
            ],
        ]);
    }

    /**
     * Consultation du compte rendu par le client propriétaire de la demande.
     */
    public function show(Request $request, int $missionId)
    {
        $mission = Mission::with('serviceRequest')
            ->whereKey($missionId)
            ->firstOrFail();

        abort_unless(
            $mission->serviceRequest->user_id === $request->user()->id,
            404
        );

        if (!$mission->report) {
            return response()->json([
                'message' => 'Aucun compte rendu n\'a été déposé.',
            ], 404);
        }

        return response()->json([
            'message' => 'Compte rendu de la mission.',
            'data' => [
                'mission_id' => $mission->id,
                'report' => $mission->report,
                'report_submitted_at' => $mission->report_submitted_at,
            ],
        ]);
    }
}
