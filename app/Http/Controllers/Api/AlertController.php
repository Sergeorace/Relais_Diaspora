<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Alert;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AlertController extends Controller
{
    /**
     * Lister les alertes pour le responsable (filtres statut/type).
     */
    public function index(Request $request)
    {
        $query = Alert::with(['user:id,name', 'mission:id,status'])
            ->latest();

        $status = $request->query('status');

        if ($status !== null) {
            abort_unless(
                in_array($status, [
                    Alert::STATUS_OUVERTE,
                    Alert::STATUS_EN_COURS,
                    Alert::STATUS_TRAITEE,
                ], true),
                422,
                'Statut d\'alerte invalide.'
            );

            $query->where('status', $status);
        }

        $type = $request->query('type');

        if ($type !== null) {
            $query->where('type', $type);
        }

        return response()->json([
            'message' => 'Liste des alertes.',
            'data' => $query->paginate(20),
        ]);
    }

    /**
     * Faire évoluer le statut d'une alerte.
     */
    public function update(Request $request, int $id)
    {
        $validated = $request->validate([
            'status' => ['required', 'string', 'in:en_cours,traitee'],
        ]);

        $alert = DB::transaction(function () use ($request, $id, $validated) {
            $alert = Alert::whereKey($id)
                ->lockForUpdate()
                ->firstOrFail();

            abort_if(
                $alert->status === Alert::STATUS_TRAITEE,
                409,
                'Cette alerte est déjà traitée.'
            );

            $alert->update([
                'status' => $validated['status'],
                'resolved_by' => $validated['status'] === Alert::STATUS_TRAITEE
                    ? $request->user()->id
                    : $alert->resolved_by,
                'resolved_at' => $validated['status'] === Alert::STATUS_TRAITEE
                    ? now()
                    : $alert->resolved_at,
            ]);

            return $alert;
        });

        return response()->json([
            'message' => 'Alerte mise à jour.',
            'data' => $alert,
        ]);
    }
}
