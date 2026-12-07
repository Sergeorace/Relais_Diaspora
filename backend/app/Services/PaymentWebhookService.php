<?php

namespace App\Services;

use App\Models\Payment;
use Illuminate\Support\Facades\DB;

/**
 * Traitement des notifications du prestataire de paiement simulé.
 * Partagé entre le endpoint webhook HTTP et le simulateur interne,
 * ce qui garantit un comportement identique (idempotence incluse).
 */
class PaymentWebhookService
{
    public const EVENT_FUNDS_CONFIRMED = 'funds_confirmed';

    public const EVENT_FUNDS_FAILED = 'funds_failed';

    public const EVENT_TRANSFER_SENT = 'transfer_sent';

    public function __construct(
        private readonly PaymentStateMachine $stateMachine
    ) {}

    /**
     * Applique un événement provider sur le paiement.
     *
     * Idempotent : un événement rejoué (même event_id) ou arrivant
     * dans un état incompatible ne produit aucun effet supplémentaire.
     *
     * @return array{applied: bool, reason: ?string}
     */
    public function dispatch(
        Payment $payment,
        string $event,
        ?string $eventId = null,
        array $meta = []
    ): array {
        return DB::transaction(function () use ($payment, $event, $eventId, $meta) {
            $payment = Payment::whereKey($payment->id)
                ->lockForUpdate()
                ->firstOrFail();

            // Idempotence : un event_id déjà journalisé est ignoré.
            if ($eventId !== null) {
                $alreadyProcessed = $payment->entries()
                    ->where('type', 'webhook')
                    ->where('reference', $eventId)
                    ->exists();

                if ($alreadyProcessed) {
                    return ['applied' => false, 'reason' => 'duplicate_event'];
                }
            }

            $target = match ($event) {
                self::EVENT_FUNDS_CONFIRMED => Payment::STATUS_SEQUESTRE,
                self::EVENT_FUNDS_FAILED => Payment::STATUS_ECHEC,
                self::EVENT_TRANSFER_SENT => Payment::STATUS_ATTENTE_CONFIRMATION,
                default => null,
            };

            if ($target === null) {
                return ['applied' => false, 'reason' => 'unknown_event'];
            }

            // Seul l'état source attendu déclenche la transition ;
            // tout autre état rend l'événement sans effet (rejeu).
            $expectedFrom = match ($event) {
                self::EVENT_FUNDS_CONFIRMED,
                self::EVENT_FUNDS_FAILED => Payment::STATUS_ATTENTE_FONDS,
                self::EVENT_TRANSFER_SENT => Payment::STATUS_VERSEMENT_ENVOYE,
                default => null,
            };

            if ($payment->status !== $expectedFrom) {
                return ['applied' => false, 'reason' => 'unexpected_state'];
            }

            $applied = $this->stateMachine->transition(
                $payment,
                $target,
                'webhook',
                null,
                $meta,
                $eventId
            );

            // Versement signalé : le bénéficiaire recevra un code OTP
            // pour confirmer sa réception (simulation).
            if ($applied && $event === self::EVENT_TRANSFER_SENT) {
                $this->stateMachine->issueConfirmationCode($payment->fresh());
            }

            return ['applied' => $applied, 'reason' => $applied ? null : 'noop'];
        });
    }
}
