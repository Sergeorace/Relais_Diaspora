<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Api\Concerns\GuardsContacts;
use App\Http\Controllers\Controller;
use App\Models\HouseReport;
use App\Models\Mission;
use App\Models\ServiceRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class HouseReportController extends Controller
{
    use GuardsContacts;

    /**
     * Dépôt d'un rapport photo par le gardien pendant la mission.
     */
    public function store(Request $request, int $missionId)
    {
        $validated = $request->validate([
            'photo' => [
                'required',
                'file',
                'mimes:jpg,jpeg,png,webp',
                'max:5120',
            ],
            'note' => ['nullable', 'string', 'max:1000'],
        ]);

        $scan = $this->scanContacts(
            $request->user(),
            array_filter(['note' => $validated['note'] ?? null], 'is_string')
        );

        if ($scan['restricted']) {
            return $this->contactRestrictionResponse(
                $request->user(),
                'house_report',
                null,
                $missionId
            );
        }

        $report = DB::transaction(function () use (
            $request,
            $missionId,
            $validated,
            $scan
        ) {
            $mission = Mission::with('serviceRequest')
                ->whereKey($missionId)
                ->where('provider_id', $request->user()->id)
                ->lockForUpdate()
                ->firstOrFail();

            abort_unless(
                in_array($mission->serviceRequest->type, [
                    ServiceRequest::TYPE_MAISON,
                    ServiceRequest::TYPE_CONSTRUCTION,
                ], true),
                409,
                'Les rapports photo ne concernent que les missions de type maison ou construction.'
            );

            if (!in_array($mission->status, ['en_cours', 'attente_confirmation'], true)) {
                abort(409, 'Le rapport ne peut être déposé que pendant la mission.');
            }

            $file = $validated['photo'];

            $path = $file->store(
                "house-reports/{$mission->id}",
                'local'
            );

            if (!$path) {
                abort(500, 'Impossible d\'enregistrer la photo.');
            }

            return $mission->houseReports()->create([
                'note' => $scan['masked']['note']
                    ?? ($validated['note'] ?? null),
                'photo_path' => $path,
                'photo_original_name' => $file->getClientOriginalName(),
            ]);
        });

        $this->recordContactFindings(
            $request->user(),
            'house_report',
            $report->id,
            $scan['detections'],
            $missionId
        );

        return response()->json([
            'message' => 'Rapport photo enregistré avec succès.',
            'data' => $report,
        ], 201);
    }

    /**
     * Liste des rapports photo, réservée au client propriétaire.
     */
    public function index(Request $request, int $missionId)
    {
        $mission = Mission::with('serviceRequest')
            ->whereKey($missionId)
            ->firstOrFail();

        abort_unless(
            $mission->serviceRequest->user_id === $request->user()->id,
            404
        );

        $reports = $mission->houseReports()
            ->latest()
            ->get();

        return response()->json([
            'message' => 'Rapports photo de la mission.',
            'data' => $reports,
        ]);
    }

    /**
     * Télécharger une photo de rapport, réservée au client propriétaire.
     */
    public function photo(Request $request, int $missionId, int $reportId)
    {
        $mission = Mission::with('serviceRequest')
            ->whereKey($missionId)
            ->firstOrFail();

        abort_unless(
            $mission->serviceRequest->user_id === $request->user()->id,
            404
        );

        $report = $mission->houseReports()
            ->whereKey($reportId)
            ->firstOrFail();

        $disk = Storage::disk('local');

        abort_unless(
            $disk->exists($report->photo_path),
            404,
            'Le fichier photo est introuvable.'
        );

        return response()->file(
            $disk->path($report->photo_path),
            [
                'Content-Disposition' => 'inline; filename="' .
                    basename($report->photo_original_name ?? 'photo') . '"',
                'X-Content-Type-Options' => 'nosniff',
            ]
        );
    }
}
