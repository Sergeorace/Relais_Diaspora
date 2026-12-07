<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Dispute;
use App\Models\Mission;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DisputeController extends Controller
{
    /**
     * Vérifier que l'utilisateur est partie prenante de la mission.
     */
    private function findParticipantMission(Request $request, int $missionId): Mission
    {
        $mission = Mission::with('serviceRequest')
            ->whereKey($missionId)
            ->firstOrFail();

        $user = $request->user();

        $isParticipant =
            $mission->serviceRequest->user_id === $user->id ||
            $mission->provider_id === $user->id;

        abort_unless($isParticipant, 404);

        return $mission;
    }

    /**
     * Ouvrir un litige sur une mission (client ou prestataire).
     */
    public function store(Request $request, int $missionId)
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:10', 'max:2000'],
        ]);

        $dispute = DB::transaction(function () use ($request, $missionId, $validated) {
            $mission = $this->findParticipantMission($request, $missionId);

            $hasOpenDispute = $mission->disputes()
                ->whereIn('status', [
                    Dispute::STATUS_OUVERTE,
                    Dispute::STATUS_EN_COURS,
                ])
                ->exists();

            abort_if(
                $hasOpenDispute,
                409,
                'Un litige est déjà ouvert pour cette mission.'
            );

            return $mission->disputes()->create([
                'opened_by' => $request->user()->id,
                'reason' => $validated['reason'],
                'status' => Dispute::STATUS_OUVERTE,
            ]);
        });

        return response()->json([
            'message' => 'Litige ouvert avec succès.',
            'data' => $dispute,
        ], 201);
    }

    /**
     * Lister les litiges d'une mission (participants uniquement).
     */
    public function indexForMission(Request $request, int $missionId)
    {
        $mission = $this->findParticipantMission($request, $missionId);

        return response()->json([
            'message' => 'Litiges de la mission.',
            'data' => $mission->disputes()
                ->with(['opener:id,name', 'resolver:id,name'])
                ->latest()
                ->get(),
        ]);
    }

    /**
     * Lister tous les litiges pour le responsable.
     */
    public function index(Request $request)
    {
        $query = Dispute::with([
            'mission:id,status',
            'opener:id,name',
            'resolver:id,name',
        ])->latest();

        $status = $request->query('status');

        if ($status !== null) {
            abort_unless(
                in_array($status, [
                    Dispute::STATUS_OUVERTE,
                    Dispute::STATUS_EN_COURS,
                    Dispute::STATUS_RESOLUE,
                ], true),
                422,
                'Statut de litige invalide.'
            );

            $query->where('status', $status);
        }

        return response()->json([
            'message' => 'Liste des litiges.',
            'data' => $query->paginate(20),
        ]);
    }

    /**
     * Faire évoluer un litige (responsable).
     */
    public function update(Request $request, int $id)
    {
        $validated = $request->validate([
            'status' => ['required', 'string', 'in:en_cours,resolue'],
            'resolution' => ['nullable', 'string', 'min:10', 'max:2000'],
        ]);

        if ($validated['status'] === Dispute::STATUS_RESOLUE && blank($validated['resolution'] ?? null)) {
            return response()->json([
                'message' => 'Une résolution est requise pour clôturer le litige.',
                'errors' => ['resolution' => ['La résolution est requise.']],
            ], 422);
        }

        $dispute = DB::transaction(function () use ($request, $id, $validated) {
            $dispute = Dispute::whereKey($id)
                ->lockForUpdate()
                ->firstOrFail();

            abort_if(
                $dispute->status === Dispute::STATUS_RESOLUE,
                409,
                'Ce litige est déjà résolu.'
            );

            $dispute->update([
                'status' => $validated['status'],
                'resolution' => $validated['resolution']
                    ?? $dispute->resolution,
                'resolved_by' => $validated['status'] === Dispute::STATUS_RESOLUE
                    ? $request->user()->id
                    : $dispute->resolved_by,
                'resolved_at' => $validated['status'] === Dispute::STATUS_RESOLUE
                    ? now()
                    : $dispute->resolved_at,
            ]);

            return $dispute;
        });

        return response()->json([
            'message' => 'Litige mis à jour.',
            'data' => $dispute,
        ]);
    }
}
