<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Alert;
use App\Models\ContactDetection;
use App\Models\Dispute;
use App\Models\Mission;
use App\Models\Payment;
use App\Models\ServiceRequest;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Tableau de supervision (bonus CDC F17) : indicateurs agrégés
 * de la plateforme pour le responsable et l'administrateur.
 */
class SupervisionController extends Controller
{
    public function index()
    {
        $counts = function (string $table, string $column) {
            return DB::table($table)
                ->select($column, DB::raw('count(*) as total'))
                ->groupBy($column)
                ->pluck('total', $column);
        };

        return response()->json([
            'message' => 'Tableau de supervision.',
            'data' => [
                'users' => [
                    'total' => User::count(),
                    'par_role' => DB::table('role_user')
                        ->join('roles', 'roles.id', '=', 'role_user.role_id')
                        ->select('roles.slug', DB::raw('count(distinct role_user.user_id) as total'))
                        ->groupBy('roles.slug')
                        ->pluck('total', 'slug'),
                ],
                'requests' => [
                    'total' => ServiceRequest::count(),
                    'par_statut' => $counts('requests', 'status'),
                    'par_type' => $counts('requests', 'type'),
                ],
                'missions' => [
                    'total' => Mission::count(),
                    'par_statut' => $counts('missions', 'status'),
                ],
                'payments' => [
                    'total' => Payment::count(),
                    'montant_total' => (int) Payment::sum('amount'),
                    'par_statut' => $counts('payments', 'status'),
                    'contestes' => Payment::where('status', Payment::STATUS_CONTESTE)->count(),
                ],
                'alerts' => [
                    'total' => Alert::count(),
                    'par_statut' => $counts('alerts', 'status'),
                ],
                'disputes' => [
                    'total' => Dispute::count(),
                    'par_statut' => $counts('disputes', 'status'),
                ],
                'detections_contacts' => [
                    'total' => ContactDetection::count(),
                    '7 derniers jours' => ContactDetection::where('created_at', '>=', now()->subDays(7))->count(),
                ],
            ],
        ]);
    }
}
