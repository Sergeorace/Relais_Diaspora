<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Payment;
use App\Services\PaymentWebhookService;
use Illuminate\Http\Request;

/**
 * Endpoint public des notifications du prestataire de paiement
 * simulé. L'authentification se fait par signature HMAC et
 * horodatage (CDC 04B), pas par jeton Sanctum.
 */
class PaymentWebhookController extends Controller
{
    public function store(Request $request, PaymentWebhookService $webhookService)
    {
        $secret = config('payment.webhook_secret');

        abort_if(blank($secret), 503, 'Webhook non configuré.');

        $timestamp = $request->header('X-PSP-Timestamp');
        $signature = $request->header('X-PSP-Signature');

        abort_if(blank($timestamp) || blank($signature), 401, 'Signature manquante.');

        $tolerance = (int) config('payment.webhook_tolerance_seconds', 300);

        abort_if(
            abs(now()->getTimestamp() - (int) $timestamp) > $tolerance,
            401,
            'Horodatage du webhook invalide ou expiré.'
        );

        $expected = hash_hmac(
            'sha256',
            $timestamp.'.'.$request->getContent(),
            $secret
        );

        abort_unless(
            hash_equals($expected, (string) $signature),
            401,
            'Signature du webhook invalide.'
        );

        $validated = $request->validate([
            'reference' => ['required_without:payment_id', 'nullable', 'string', 'max:100'],
            'payment_id' => ['required_without:reference', 'nullable', 'integer'],
            'event' => ['required_without:status', 'nullable', 'string', 'in:'.implode(',', [
                PaymentWebhookService::EVENT_FUNDS_CONFIRMED,
                PaymentWebhookService::EVENT_FUNDS_FAILED,
                PaymentWebhookService::EVENT_TRANSFER_SENT,
            ])],
            'status' => ['required_without:event', 'nullable', 'string', 'in:SUCCEEDED,FAILED'],
            'event_id' => ['nullable', 'string', 'max:100'],
            'external_event_id' => ['nullable', 'string', 'max:100'],
        ]);

        $payment = !empty($validated['reference'])
            ? Payment::where('reference', $validated['reference'])->first()
            : Payment::find($validated['payment_id']);

        abort_if($payment === null, 404, 'Paiement inconnu.');

        $event = $validated['event']
            ?? (($validated['status'] ?? '') === 'FAILED'
                ? PaymentWebhookService::EVENT_FUNDS_FAILED
                : PaymentWebhookService::EVENT_FUNDS_CONFIRMED);
        $eventId = $validated['event_id'] ?? $validated['external_event_id'] ?? null;

        $result = $webhookService->dispatch(
            $payment,
            $event,
            $eventId
        );

        return response()->json([
            'message' => 'Notification reçue.',
            'data' => $result,
        ]);
    }
}
