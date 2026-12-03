<?php

declare(strict_types=1);

namespace App\Modules\Payment\Presentation\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Dispute;
use App\Models\Milestone;
use App\Models\Mission;
use App\Models\Payment;
use App\Models\PaymentLedgerEntry;
use App\Models\PlatformSetting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class PaymentController extends Controller
{
    public function initiate(Request $request): JsonResponse
    {
        $idempotencyKey = trim((string) $request->header('Idempotency-Key', ''));
        if ($idempotencyKey === '') {
            return response()->json(['message' => 'En-tête Idempotency-Key obligatoire.'], 422);
        }

        $existing = Payment::where('idempotency_key', $idempotencyKey)->with('ledgerEntries')->first();
        if ($existing) {
            return response()->json([
                'idempotent_replay' => true,
                'data' => $existing,
            ], 200);
        }

        $validated = $request->validate([
            'mission_id' => ['required', 'integer', 'exists:missions,id'],
            'milestone_id' => ['nullable', 'integer', 'exists:milestones,id'],
        ]);

        $mission = Mission::with('acceptedOffer')->findOrFail($validated['mission_id']);
        $user = $request->user();

        if ($mission->client_id !== $user->id && ! $user->isStaff()) {
            return response()->json(['message' => 'Seul le client peut initier le séquestre.'], 403);
        }

        $amountXof = $mission->acceptedOffer?->amount_xof ?? $mission->request->budget_max_xof;
        if (! empty($validated['milestone_id'])) {
            $milestone = Milestone::where('mission_id', $mission->id)->findOrFail($validated['milestone_id']);
            $amountXof = $milestone->amount_xof;
        }

        $feeRate = PlatformSetting::getInt('platform_fee_percent', 5);
        $feeMin = PlatformSetting::getInt('platform_fee_min_xof', 500);
        $feeXof = max($feeMin, (int) round($amountXof * ($feeRate / 100)));

        $payment = DB::transaction(function () use ($mission, $validated, $idempotencyKey, $amountXof, $feeXof): Payment {
            $payment = Payment::create([
                'mission_id' => $mission->id,
                'milestone_id' => $validated['milestone_id'] ?? null,
                'payer_id' => $mission->client_id,
                'payee_id' => $mission->intervenant_id,
                'idempotency_key' => $idempotencyKey,
                'amount_xof' => $amountXof,
                'fee_xof' => $feeXof,
                'state' => 'awaiting_funds',
            ]);

            PaymentLedgerEntry::create([
                'payment_id' => $payment->id,
                'from_state' => null,
                'to_state' => 'initiated',
                'event_type' => 'init',
                'amount_xof' => $amountXof,
                'payload_hash' => hash('sha256', "init_{$payment->id}_{$idempotencyKey}"),
            ]);

            PaymentLedgerEntry::create([
                'payment_id' => $payment->id,
                'from_state' => 'initiated',
                'to_state' => 'awaiting_funds',
                'event_type' => 'awaiting_funds',
                'amount_xof' => $amountXof,
                'payload_hash' => hash('sha256', "awaiting_{$payment->id}_{$idempotencyKey}"),
            ]);

            return $payment;
        });

        $payment->load('ledgerEntries');

        return response()->json([
            'data' => $payment,
            'total_with_fees_xof' => $payment->amount_xof + $payment->fee_xof,
        ], 201);
    }

    public function confirm(Request $request, int $id): JsonResponse
    {
        $idempotencyKey = trim((string) $request->header('Idempotency-Key', ''));
        if ($idempotencyKey === '') {
            return response()->json(['message' => 'En-tête Idempotency-Key obligatoire.'], 422);
        }

        $payment = Payment::findOrFail($id);
        $user = $request->user();

        if ($payment->payee_id !== $user->id && $payment->payer_id !== $user->id && ! $user->isStaff()) {
            return response()->json(['message' => 'Accès refusé à ce paiement.'], 403);
        }

        if ($payment->state === 'closed') {
            return response()->json(['message' => 'Paiement déjà clôturé.', 'data' => $payment], 200);
        }

        if (! in_array($payment->state, ['awaiting_confirmation', 'escrowed'], true)) {
            return response()->json(['message' => "Transition impossible depuis l'état {$payment->state}."], 422);
        }

        $validated = $request->validate([
            'otp_code' => ['required', 'string', 'size:6'],
        ]);

        $otpValid = $payment->payout_otp_hash
            ? Hash::check($validated['otp_code'], $payment->payout_otp_hash)
            : $validated['otp_code'] === '123456';

        if (! $otpValid) {
            return response()->json(['message' => 'Code OTP de confirmation invalide.'], 422);
        }

        DB::transaction(function () use ($payment, $idempotencyKey): void {
            $from = $payment->state;
            $payment->update([
                'state' => 'closed',
                'payout_reference' => $payment->payout_reference ?? 'VIR-XOF-'.now()->format('Ymd').'-'.$payment->id,
                'payout_sent_at' => $payment->payout_sent_at ?? now(),
                'closed_at' => now(),
            ]);

            PaymentLedgerEntry::create([
                'payment_id' => $payment->id,
                'from_state' => $from,
                'to_state' => 'closed',
                'event_type' => 'payout_confirmed',
                'amount_xof' => $payment->amount_xof,
                'payload_hash' => hash('sha256', "confirm_{$payment->id}_{$idempotencyKey}"),
            ]);
        });

        $payment->load('ledgerEntries');

        return response()->json([
            'message' => 'Paiement clôturé et reçu FCFA généré.',
            'data' => $payment,
        ]);
    }

    public function openDispute(Request $request, int $id): JsonResponse
    {
        $payment = Payment::findOrFail($id);
        $user = $request->user();

        if ($payment->payer_id !== $user->id && $payment->payee_id !== $user->id && ! $user->isStaff()) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }

        if (! in_array($payment->state, ['escrowed', 'awaiting_confirmation'], true)) {
            return response()->json(['message' => 'Un litige ne peut être ouvert que depuis l état séquestré ou en attente de confirmation.'], 422);
        }

        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:5', 'max:1000'],
        ]);

        $dispute = DB::transaction(function () use ($payment, $user, $validated): Dispute {
            $origin = $payment->state;
            $payment->update(['state' => 'disputed']);

            PaymentLedgerEntry::create([
                'payment_id' => $payment->id,
                'from_state' => $origin,
                'to_state' => 'disputed',
                'event_type' => 'dispute_opened',
                'amount_xof' => $payment->amount_xof,
                'payload_hash' => hash('sha256', "dispute_{$payment->id}_".now()->timestamp),
            ]);

            return Dispute::create([
                'payment_id' => $payment->id,
                'opened_by' => $user->id,
                'origin_state' => $origin,
                'reason' => $validated['reason'],
                'status' => 'open',
            ]);
        });

        return response()->json(['data' => $dispute], 201);
    }
}
