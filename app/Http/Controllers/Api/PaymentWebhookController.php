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
            'reference' => ['required', 'string', 'max:100'],
            'event' => ['required', 'string', 'in:'.implode(',', [
                PaymentWebhookService::EVENT_FUNDS_CONFIRMED,
                PaymentWebhookService::EVENT_FUNDS_FAILED,
                PaymentWebhookService::EVENT_TRANSFER_SENT,
            ])],
            'event_id' => ['nullable', 'string', 'max:100'],
        ]);

        $payment = Payment::where('reference', $validated['reference'])->first();

        abort_if($payment === null, 404, 'Paiement inconnu.');

        $result = $webhookService->dispatch(
            $payment,
            $validated['event'],
            $validated['event_id'] ?? null
        );

        return response()->json([
            'message' => 'Notification reçue.',
            'data' => $result,
        ]);
    }
}
