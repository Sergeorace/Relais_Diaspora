<?php

namespace App\Services;

use App\Models\Payment;
use Illuminate\Support\Str;

/**
 * Simulateur du prestataire de paiement (CDC 04B) :
 * succès, échec, retard et rejeu. Il passe par le même
 * PaymentWebhookService que le endpoint webhook HTTP.
 */
class PaymentSimulator
{
    public function __construct(
        private readonly PaymentStateMachine $stateMachine,
        private readonly PaymentWebhookService $webhookService
    ) {}

    /**
     * Fait passer le paiement de "initie" à "attente_fonds" puis
     * applique le scénario configuré pour la confirmation des fonds.
     */
    public function processFunding(Payment $payment): void
    {
        $this->stateMachine->transition(
            $payment,
            Payment::STATUS_ATTENTE_FONDS,
            'simulator_funding_request'
        );

        $scenario = (string) config('payment.simulator_scenario', 'success');

        match ($scenario) {
            'failure' => $this->webhookService->dispatch(
                $payment->fresh(),
                PaymentWebhookService::EVENT_FUNDS_FAILED,
                'SIM-'.$payment->reference.'-fail'
            ),
            'delay' => null, // les fonds restent en attente : webhook ultérieur
            'replay' => $this->replay($payment),
            default => $this->webhookService->dispatch(
                $payment->fresh(),
                PaymentWebhookService::EVENT_FUNDS_CONFIRMED,
                'SIM-'.$payment->reference.'-ok'
            ),
        };
    }

    /**
     * Scénario "rejeu" : le webhook de confirmation est envoyé deux
     * fois ; la seconde livraison ne doit produire aucun effet.
     */
    private function replay(Payment $payment): void
    {
        $eventId = 'SIM-'.$payment->reference.'-replay';

        $this->webhookService->dispatch(
            $payment->fresh(),
            PaymentWebhookService::EVENT_FUNDS_CONFIRMED,
            $eventId
        );

        $this->webhookService->dispatch(
            $payment->fresh(),
            PaymentWebhookService::EVENT_FUNDS_CONFIRMED,
            $eventId
        );
    }

    /**
     * Après validation de la remise par le client, le versement
     * est simulé comme envoyé puis le bénéficiaire est invité à
     * confirmer sa réception.
     */
    public function sendPayout(Payment $payment): void
    {
        $this->stateMachine->transition(
            $payment,
            Payment::STATUS_VERSEMENT_ENVOYE,
            'payout_sent',
            null,
            ['provider_reference' => 'VIR-'.strtoupper(Str::random(10))]
        );
    }
}
