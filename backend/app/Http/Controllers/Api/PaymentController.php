<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Mission;
use App\Models\Payment;
use App\Services\PaymentSimulator;
use App\Services\PaymentStateMachine;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PaymentController extends Controller
{
    public function __construct(
        private readonly PaymentStateMachine $stateMachine,
        private readonly PaymentSimulator $simulator
    ) {}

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
     * Retrouver un paiement et vérifier que l'utilisateur y participe
     * (payeur, bénéficiaire ou responsable de la mission).
     */
    private function findParticipantPayment(Request $request, int $id): Payment
    {
        $payment = Payment::with('mission.serviceRequest')->findOrFail($id);

        $user = $request->user();
        $mission = $payment->mission;

        $isParticipant =
            $payment->payer_id === $user->id ||
            $payment->payee_id === $user->id ||
            $mission->serviceRequest->user_id === $user->id ||
            $mission->provider_id === $user->id;

        abort_unless($isParticipant, 404);

        return $payment;
    }

    /**
     * Initier le paiement d'une mission (cycle complet CDC 04B :
     * initie → attente fonds → séquestre via webhook simulé).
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
                    ->whereIn('status', Payment::FUNDS_COMMITTED)
                    ->sum('amount');

                $amount = (int) $validated['amount'];

                abort_if(
                    $alreadyPaid + $amount > $offerPrice,
                    409,
                    'Le total des paiements dépasse le montant de la mission.'
                );
            } else {
                $hasActivePayment = $mission->payments()
                    ->whereIn('status', Payment::ACTIVE)
                    ->exists();

                abort_if(
                    $hasActivePayment,
                    409,
                    'Un paiement existe déjà pour cette mission.'
                );

                $amount = $offerPrice;
            }

            $payment = $mission->payments()->create([
                'payer_id' => $request->user()->id,
                'payee_id' => $mission->provider_id,
                'amount' => $amount,
                'milestone' => $milestone,
                'status' => Payment::STATUS_INITIE,
                'reference' => 'SIM-'.strtoupper(Str::random(12)),
            ]);

            $this->stateMachine->transition(
                $payment,
                Payment::STATUS_ATTENTE_FONDS,
                'payment_initiated',
                $request->user()
            );

            return $payment;
        });

        // Simulation du prestataire hors transaction de création :
        // le webhook confirme (ou non) les fonds.
        $this->simulator->processFunding($payment->fresh());

        return response()->json([
            'message' => 'Paiement initié.',
            'data' => $payment->fresh(),
        ], 201);
    }

    /**
     * Consulter un paiement et son journal des écritures.
     */
    public function show(Request $request, int $id)
    {
        $payment = $this->findParticipantPayment($request, $id);

        return response()->json([
            'message' => 'Détail du paiement.',
            'data' => $payment->load('entries'),
        ]);
    }

    /**
     * Le bénéficiaire demande la confirmation de sa réception :
     * versement_envoye → attente_confirmation + code OTP simulé.
     */
    public function requestConfirmation(Request $request, int $id)
    {
        $payment = DB::transaction(function () use ($request, $id) {
            $payment = $this->findParticipantPayment($request, $id);

            abort_unless(
                $payment->payee_id === $request->user()->id,
                404
            );

            $isRegeneration = $payment->status === Payment::STATUS_ATTENTE_CONFIRMATION;

            abort_unless(
                $isRegeneration || $payment->status === Payment::STATUS_VERSEMENT_ENVOYE,
                409,
                'Le versement doit d\'abord être envoyé.'
            );

            if (!$isRegeneration) {
                $this->stateMachine->transition(
                    $payment,
                    Payment::STATUS_ATTENTE_CONFIRMATION,
                    'confirmation_requested',
                    $request->user()
                );
            }

            $code = $this->stateMachine->issueConfirmationCode($payment->fresh());

            return [$payment->fresh(), $code];
        });

        [$payment, $code] = $payment;

        return response()->json([
            'message' => 'Confirmation de réception demandée. Code OTP simulé.',
            'data' => [
                'payment' => $payment,
                'confirmation_code' => $code,
            ],
        ]);
    }

    /**
     * Le bénéficiaire confirme la réception avec le code OTP :
     * attente_confirmation → cloture, reçu généré.
     */
    public function confirmReceipt(Request $request, int $id)
    {
        $validated = $request->validate([
            'code' => ['required', 'digits:6'],
        ]);

        $result = DB::transaction(function () use ($request, $id, $validated) {
            $payment = $this->findParticipantPayment($request, $id);

            abort_unless(
                $payment->payee_id === $request->user()->id,
                404
            );

            $locked = Payment::whereKey($payment->id)
                ->lockForUpdate()
                ->firstOrFail();

            abort_unless(
                $locked->status === Payment::STATUS_ATTENTE_CONFIRMATION,
                409,
                'Ce paiement n\'est pas en attente de confirmation.'
            );

            $check = $this->stateMachine->checkConfirmationCode(
                $locked,
                $validated['code']
            );

            if ($check !== 'ok') {
                return ['error' => $check];
            }

            $locked->receipt_reference = 'RCPT-'.$locked->reference;

            $this->stateMachine->transition(
                $locked,
                Payment::STATUS_CLOTURE,
                'receipt_confirmed',
                $request->user()
            );

            return ['payment' => $locked->fresh()];
        });

        if (isset($result['error'])) {
            [$message, $status] = match ($result['error']) {
                'incorrect' => ['Code incorrect.', 422],
                'expired' => ['Le code de confirmation a expiré.', 410],
                'too_many_attempts' => ['Nombre maximal de tentatives atteint.', 429],
                default => ['Aucun code de confirmation n\'a été généré.', 409],
            };

            return response()->json(['message' => $message], $status);
        }

        return response()->json([
            'message' => 'Réception confirmée. Le paiement est clôturé.',
            'data' => $result['payment'],
        ]);
    }

    /**
     * Ouvrir une contestation sur le paiement (CDC 04B) :
     * autorisée depuis "sequestre" (contestation) ou depuis
     * "attente_confirmation" après le délai paramétrable (non reçu).
     */
    public function dispute(Request $request, int $id)
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:10', 'max:2000'],
        ]);

        $payment = DB::transaction(function () use ($request, $id, $validated) {
            $payment = Payment::whereKey($id)
                ->lockForUpdate()
                ->firstOrFail();

            // La contestation est réservée aux participants.
            $mission = $payment->mission()->with('serviceRequest')->first();
            $user = $request->user();

            $isParticipant =
                $payment->payer_id === $user->id ||
                $payment->payee_id === $user->id ||
                $mission->serviceRequest->user_id === $user->id ||
                $mission->provider_id === $user->id;

            abort_unless($isParticipant, 404);

            abort_unless(
                in_array($payment->status, [
                    Payment::STATUS_SEQUESTRE,
                    Payment::STATUS_ATTENTE_CONFIRMATION,
                ], true),
                409,
                'Ce paiement ne peut pas être contesté dans son état actuel.'
            );

            if ($payment->status === Payment::STATUS_ATTENTE_CONFIRMATION) {
                $delayHours = (int) config('payment.dispute_delay_hours', 72);

                abort_if(
                    !$payment->attente_confirmation_at ||
                    $payment->attente_confirmation_at->gt(now()->subHours($delayHours)),
                    409,
                    "La contestation pour non-réception n'est possible qu'après {$delayHours} h d'attente."
                );
            }

            abort_if(
                $payment->disputed_at !== null,
                409,
                'Ce paiement est déjà contesté.'
            );

            $this->stateMachine->dispute($payment, $user, $validated['reason']);

            return $payment->fresh();
        });

        return response()->json([
            'message' => 'Paiement contesté. Un responsable va examiner le litige.',
            'data' => $payment,
        ], 201);
    }

    /**
     * Décision du responsable sur un paiement contesté :
     * versement au bénéficiaire (clôture) ou remboursement.
     */
    public function resolveDispute(Request $request, int $id)
    {
        $validated = $request->validate([
            'decision' => ['required', 'string', 'in:release,refund'],
            'resolution' => ['required', 'string', 'min:10', 'max:2000'],
        ]);

        $payment = DB::transaction(function () use ($request, $id, $validated) {
            $payment = Payment::whereKey($id)
                ->lockForUpdate()
                ->firstOrFail();

            abort_unless(
                $payment->status === Payment::STATUS_CONTESTE,
                409,
                'Ce paiement n\'est pas contesté.'
            );

            $target = $validated['decision'] === 'release'
                ? Payment::STATUS_CLOTURE
                : Payment::STATUS_REMBOURSE;

            $this->stateMachine->transition(
                $payment,
                $target,
                'dispute_resolved',
                $request->user(),
                ['decision' => $validated['decision']],
                'RES-'.strtoupper(Str::random(8))
            );

            if ($target === Payment::STATUS_CLOTURE && !$payment->receipt_reference) {
                $payment->receipt_reference = 'RCPT-'.$payment->reference;
                $payment->save();
            }

            $payment->update([
                'resolved_by' => $request->user()->id,
                'resolved_at' => now(),
                'resolution' => $validated['resolution'],
            ]);

            return $payment->fresh();
        });

        return response()->json([
            'message' => 'Litige tranché.',
            'data' => $payment,
        ]);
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
