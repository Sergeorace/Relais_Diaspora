<?php

declare(strict_types=1);

namespace App\Modules\Payment\Presentation\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Payment;
use App\Models\PaymentLedgerEntry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class WebhookController extends Controller
{
    /**
     * Traitement idempotent et signé HMAC-SHA256 des webhooks PSP.
     */
    public function handlePsp(Request $request): JsonResponse
    {
        $signature = (string) $request->header('X-PSP-Signature', '');
        $timestamp = (string) $request->header('X-PSP-Timestamp', '');
        $rawBody = (string) $request->getContent();
        $secret = (string) env('PSP_WEBHOOK_SECRET', 'change_me_psp_hmac_secret');

        if ($signature === '' || $timestamp === '') {
            return response()->json(['message' => 'En-têtes HMAC manquants.'], 401);
        }

        $expected = hash_hmac('sha256', "{$timestamp}.{$rawBody}", $secret);
        if (! hash_equals($expected, $signature)) {
            return response()->json(['message' => 'Signature HMAC invalide.'], 401);
        }

        $validated = $request->validate([
            'external_event_id' => ['required', 'string', 'max:120'],
            'payment_id' => ['required', 'integer', 'exists:payments,id'],
            'status' => ['required', 'string'],
            'provider_reference' => ['nullable', 'string', 'max:120'],
        ]);

        if (PaymentLedgerEntry::where('external_event_id', $validated['external_event_id'])->exists()) {
            return response()->json([
                'status' => 'already_processed',
                'external_event_id' => $validated['external_event_id'],
            ], 200);
        }

        $payment = Payment::findOrFail($validated['payment_id']);
        $succeeded = strtoupper($validated['status']) === 'SUCCEEDED';

        DB::transaction(function () use ($payment, $validated, $succeeded, $rawBody): void {
            $from = $payment->state;
            $to = $succeeded && $from === 'awaiting_funds' ? 'escrowed' : $from;

            if ($to !== $from) {
                $payment->update([
                    'state' => $to,
                    'payout_reference' => $validated['provider_reference'] ?? $payment->payout_reference,
                ]);
            }

            PaymentLedgerEntry::create([
                'payment_id' => $payment->id,
                'from_state' => $from,
                'to_state' => $to,
                'event_type' => $succeeded ? 'webhook_funds' : 'webhook_failed',
                'amount_xof' => $payment->amount_xof,
                'external_event_id' => $validated['external_event_id'],
                'payload_hash' => hash('sha256', $rawBody),
            ]);
        });

        return response()->json([
            'status' => 'processed',
            'payment_id' => $payment->id,
            'payment_state' => $payment->fresh()->state,
        ], 200);
    }
}
