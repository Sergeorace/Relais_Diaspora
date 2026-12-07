<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Mission;
use App\Models\Payment;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PaymentController extends Controller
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
     * Initier le paiement séquestré d'une mission (simulation).
     * Réservé au client propriétaire.
     */
    public function store(Request $request, int $missionId)
    {
        $validated = $request->validate([
            'milestone' => ['nullable', 'string', 'max:50'],
            'amount' => ['nullable', 'integer', 'min:1'],
        ]);

        $milestone = $validated['milestone'] ?? null;

        if ($milestone !== null && !isset($validated['amount'])) {
            return response()->json([
                'message' => 'Le montant est requis pour un paiement par jalon.',
                'errors' => ['amount' => ['Le montant est requis.']],
            ], 422);
        }

        if ($milestone === null && isset($validated['amount'])) {
            return response()->json([
                'message' => 'Le montant ne peut être précisé que pour un paiement par jalon.',
                'errors' => ['amount' => ['Montant réservé aux jalons.']],
            ], 422);
        }

        $payment = DB::transaction(function () use ($request, $missionId, $milestone, $validated) {
            $mission = Mission::with(['serviceRequest', 'offer'])
                ->whereKey($missionId)
                ->lockForUpdate()
                ->firstOrFail();

            abort_unless(
                $mission->serviceRequest->user_id === $request->user()->id,
                404
            );

            abort_if(
                in_array($mission->status, ['terminee', 'annulee'], true),
                409,
                'Le paiement n\'est plus possible pour cette mission.'
            );

            $offerPrice = $mission->offer?->price;

            abort_if(
                !$offerPrice || $offerPrice < 1,
                409,
                'Le montant de la mission ne peut pas être déterminé.'
            );

            if ($milestone !== null) {
                $duplicateMilestone = $mission->payments()
                    ->where('milestone', $milestone)
                    ->exists();

                abort_if(
                    $duplicateMilestone,
                    409,
                    'Ce jalon a déjà été payé pour cette mission.'
                );

                $alreadyPaid = $mission->payments()
                    ->whereIn('status', [
                        Payment::STATUS_SEQUESTRE,
                        Payment::STATUS_LIBERE,
                    ])
                    ->sum('amount');

                $amount = (int) $validated['amount'];

                abort_if(
                    $alreadyPaid + $amount > $offerPrice,
                    409,
                    'Le total des paiements dépasse le montant de la mission.'
                );
            } else {
                $hasActivePayment = $mission->payments()
                    ->whereIn('status', [
                        Payment::STATUS_SEQUESTRE,
                        Payment::STATUS_LIBERE,
                    ])
                    ->exists();

                abort_if(
                    $hasActivePayment,
                    409,
                    'Un paiement existe déjà pour cette mission.'
                );

                $amount = $offerPrice;
            }

            return $mission->payments()->create([
                'payer_id' => $request->user()->id,
                'payee_id' => $mission->provider_id,
                'amount' => $amount,
                'milestone' => $milestone,
                'status' => Payment::STATUS_SEQUESTRE,
                'reference' => 'SIM-'.strtoupper(Str::random(12)),
                'paid_at' => now(),
            ]);
        });

        return response()->json([
            'message' => 'Paiement enregistré et fonds séquestrés.',
            'data' => $payment,
        ], 201);
    }

    /**
     * Lister les paiements d'une mission (participants uniquement).
     */
    public function indexForMission(Request $request, int $missionId)
    {
        $mission = $this->findParticipantMission($request, $missionId);

        $payments = $mission->payments()
            ->with(['payer:id,name', 'payee:id,name'])
            ->latest()
            ->get();

        return response()->json([
            'message' => 'Paiements de la mission.',
            'data' => $payments,
        ]);
    }

    /**
     * Lister les paiements de l'utilisateur (en tant que payeur
     * ou bénéficiaire).
     */
    public function index(Request $request)
    {
        $payments = Payment::with(['mission:id,status', 'payer:id,name', 'payee:id,name'])
            ->where(function ($query) use ($request) {
                $query->where('payer_id', $request->user()->id)
                    ->orWhere('payee_id', $request->user()->id);
            })
            ->latest()
            ->paginate(20);

        return response()->json([
            'message' => 'Liste de vos paiements.',
            'data' => $payments,
        ]);
    }
}
