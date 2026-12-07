<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Offer;
use App\Models\Mission;
use App\Models\Payment;
use App\Services\PaymentStateMachine;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class MissionController extends Controller
{
    public function __construct(
        private readonly PaymentStateMachine $paymentStateMachine
    ) {}

    public function store(Request $request, int $offerId)
    {
        $mission = DB::transaction(function () use ($request, $offerId) {
            $offer = Offer::with('serviceRequest')
                ->whereKey($offerId)
                ->lockForUpdate()
                ->firstOrFail();

            abort_unless(
                $offer->serviceRequest->user_id === $request->user()->id,
                404
            );

            abort_unless(
                $offer->status === 'acceptee',
                409,
                'Seules les offres acceptées peuvent générer une mission.'
            );

            if ($offer->mission()->exists()) {
                abort(409, 'Une mission existe déjà pour cette offre.');
            }

            return Mission::create([
                'offer_id' => $offer->id,
                'service_request_id' => $offer->service_request_id,
                'provider_id' => $offer->provider_id,
                'status' => 'en_attente',
            ]);
        });

        return response()->json([
            'message' => 'Mission créée avec succès.',
            'data' => $mission->load([
                'offer',
                'serviceRequest',
                'provider:id,name',
            ]),
        ], 201);
    }

    public function start(Request $request, int $missionId)
    {
        $mission = DB::transaction(function () use ($request, $missionId) {
            $mission = Mission::whereKey($missionId)
                ->where('provider_id', $request->user()->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($mission->status !== 'en_attente') {
                abort(409, 'Cette mission ne peut pas être démarrée.');
            }

            $mission->update([
                'status' => 'en_cours',
                'started_at' => now(),
            ]);

            return $mission;
        });

        return response()->json([
            'message' => 'Mission démarrée avec succès.',
            'data' => $mission->load('provider:id,name'),
        ]);
    }

    public function complete(Request $request, int $missionId)
    {
        $mission = DB::transaction(function () use ($request, $missionId) {
            $mission = Mission::whereKey($missionId)
                ->where('provider_id', $request->user()->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (!in_array($mission->status, ['en_cours', 'en_route'], true)) {
                abort(409, 'Seule une mission en cours peut être terminée.');
            }

            if (!$mission->proof_path) {
                abort(409, 'Vous devez déposer une preuve de livraison avant de terminer la mission.');
            }

            $mission->update([
                'status' => 'attente_confirmation',
                'completed_at' => now(),
            ]);

            $mission->serviceRequest()->update([
                'status' => 'attente_confirmation',
            ]);

            return $mission;
        });

        return response()->json([
            'message' => 'Preuve enregistrée et mission terminée. En attente du code de remise du client.',
            'data' => $mission->load('provider:id,name'),
        ]);
    }

    /**
     * Le prestataire déclare être en route.
     */
    public function enRoute(Request $request, int $missionId)
    {
        $mission = DB::transaction(function () use ($request, $missionId) {
            $mission = Mission::whereKey($missionId)
                ->where('provider_id', $request->user()->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($mission->status !== 'en_cours') {
                abort(409, 'Seule une mission en cours peut passer en route.');
            }

            $mission->update([
                'status' => 'en_route',
            ]);

            return $mission;
        });

        return response()->json([
            'message' => 'Mission en route.',
            'data' => $mission->load('provider:id,name'),
        ]);
    }

    /**
     * Annulation par le client propriétaire ou le prestataire,
     * uniquement avant le dépôt de la preuve.
     */
    public function cancel(Request $request, int $missionId)
    {
        $mission = DB::transaction(function () use ($request, $missionId) {
            $mission = Mission::with('serviceRequest')
                ->whereKey($missionId)
                ->lockForUpdate()
                ->firstOrFail();

            $user = $request->user();

            $isOwner = $mission->serviceRequest->user_id === $user->id;
            $isProvider = $mission->provider_id === $user->id;

            abort_unless($isOwner || $isProvider, 404);

            if (!in_array($mission->status, ['en_attente', 'en_cours', 'en_route'], true)) {
                abort(409, 'Cette mission ne peut plus être annulée.');
            }

            $mission->update([
                'status' => 'annulee',
            ]);

            $mission->serviceRequest()->update([
                'status' => 'annulee',
            ]);

            // Remboursement des fonds via la machine à états
            // (initie / attente_fonds / sequestre → rembourse).
            $mission->payments()
                ->whereIn('status', [
                    Payment::STATUS_INITIE,
                    Payment::STATUS_ATTENTE_FONDS,
                    Payment::STATUS_SEQUESTRE,
                ])
                ->get()
                ->each(function (Payment $payment) use ($user) {
                    $this->paymentStateMachine->transition(
                        $payment,
                        Payment::STATUS_REMBOURSE,
                        'mission_cancelled',
                        $user
                    );
                });

            return $mission;
        });

        return response()->json([
            'message' => 'Mission annulée.',
            'data' => $mission->load([
                'serviceRequest',
                'provider:id,name',
            ]),
        ]);
    }

    public function confirm(Request $request, int $missionId)
    {
        $mission = DB::transaction(function () use ($request, $missionId) {
            $mission = Mission::with('serviceRequest')
                ->whereKey($missionId)
                ->lockForUpdate()
                ->firstOrFail();

            abort_unless(
                $mission->serviceRequest->user_id === $request->user()->id,
                404
            );

            if ($mission->status !== 'livree') {
                abort(
                    409,
                    'La remise doit être validée par le code avant la confirmation finale.'
                );
            }

            if (!$mission->handover_code_used_at) {
                abort(409, 'Le code de remise n’a pas été validé.');
            }

            $mission->update([
                'status' => 'terminee',
            ]);

            $mission->serviceRequest()->update([
                'status' => 'terminee',
            ]);

            // Le paiement n'est pas clôturé ici : il suit son propre
            // cycle (versement → confirmation OTP du bénéficiaire).

            return $mission->fresh();
        });

        return response()->json([
            'message' => 'Réception confirmée. La mission est maintenant terminée.',
            'data' => $mission->load([
                'serviceRequest',
                'provider:id,name',
            ]),
        ]);
    }
}
