<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Mission;
use App\Models\ServiceRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class CourseReceiptController extends Controller
{
    /**
     * Dépôt du reçu d'achat par le prestataire de la mission.
     */
    public function upload(Request $request, int $missionId)
    {
        $validated = $request->validate([
            'receipt' => [
                'required',
                'file',
                'mimes:jpg,jpeg,png,webp,pdf',
                'max:5120',
            ],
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
                $mission->serviceRequest->type === ServiceRequest::TYPE_COURSE,
                409,
                'Le reçu d\'achat ne concerne que les missions de type course.'
            );

            if (!in_array($mission->status, ['en_cours', 'attente_confirmation'], true)) {
                abort(409, 'Le reçu ne peut être déposé que pendant la mission.');
            }

            $file = $validated['receipt'];

            $path = $file->store(
                "course-receipts/{$mission->id}",
                'local'
            );

            if (!$path) {
                abort(500, 'Impossible d\'enregistrer le reçu.');
            }

            $oldPath = $mission->receipt_path;

            $mission->update([
                'receipt_path' => $path,
                'receipt_original_name' => $file->getClientOriginalName(),
                'receipt_uploaded_at' => now(),
            ]);

            if ($oldPath && $oldPath !== $path) {
                Storage::disk('local')->delete($oldPath);
            }

            return $mission;
        });

        return response()->json([
            'message' => 'Reçu d\'achat déposé avec succès.',
            'data' => [
                'mission_id' => $mission->id,
                'receipt_original_name' => $mission->receipt_original_name,
                'receipt_uploaded_at' => $mission->receipt_uploaded_at,
            ],
        ], 201);
    }

    /**
     * Consultation du reçu par le client propriétaire de la demande.
     */
    public function download(Request $request, int $missionId)
    {
        $mission = Mission::with('serviceRequest')
            ->whereKey($missionId)
            ->firstOrFail();

        abort_unless(
            $mission->serviceRequest->user_id === $request->user()->id,
            404
        );

        if (!$mission->receipt_path) {
            return response()->json([
                'message' => 'Aucun reçu d\'achat n\'a été déposé.',
            ], 404);
        }

        $disk = Storage::disk('local');

        abort_unless(
            $disk->exists($mission->receipt_path),
            404,
            'Le fichier de reçu est introuvable.'
        );

        return response()->file(
            $disk->path($mission->receipt_path),
            [
                'Content-Disposition' => 'inline; filename="' .
                    basename($mission->receipt_original_name ?? 'recu') . '"',
                'X-Content-Type-Options' => 'nosniff',
            ]
        );
    }
}
