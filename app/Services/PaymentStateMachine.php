<?php

namespace App\Services;

use App\Models\Payment;
use App\Models\PaymentEntry;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Machine à états du paiement (CDC section 04B) :
 *
 *   initie → attente_fonds → sequestre → versement_envoye
 *     → attente_confirmation → cloture
 *
 *   Échecs : echoue (fonds jamais confirmés), rembourse, conteste.
 *
 * Toute transition non prévue est refusée et chaque transition
 * est journalisée dans le ledger immuable payment_entries.
 */
class PaymentStateMachine
{
    public const TRANSITIONS = [
        Payment::STATUS_INITIE => [
            Payment::STATUS_ATTENTE_FONDS,
            Payment::STATUS_REMBOURSE,
        ],
        Payment::STATUS_ATTENTE_FONDS => [
            Payment::STATUS_SEQUESTRE,
            Payment::STATUS_ECHEC,
            Payment::STATUS_REMBOURSE,
        ],
        Payment::STATUS_SEQUESTRE => [
            Payment::STATUS_VERSEMENT_ENVOYE,
            Payment::STATUS_CONTESTE,
            Payment::STATUS_REMBOURSE,
        ],
        Payment::STATUS_VERSEMENT_ENVOYE => [
            Payment::STATUS_ATTENTE_CONFIRMATION,
            Payment::STATUS_REMBOURSE,
        ],
        Payment::STATUS_ATTENTE_CONFIRMATION => [
            Payment::STATUS_CLOTURE,
            Payment::STATUS_CONTESTE,
        ],
        Payment::STATUS_CONTESTE => [
            Payment::STATUS_CLOTURE,
            Payment::STATUS_REMBOURSE,
        ],
        Payment::STATUS_CLOTURE => [],
        Payment::STATUS_ECHEC => [],
        Payment::STATUS_REMBOURSE => [],
    ];

    /**
     * Applique une transition après vérification.
     * Idempotent : une transition vers l'état courant est un no-op.
     *
     * @return bool true si la transition a été appliquée
     */
    public function transition(
        Payment $payment,
        string $to,
        string $type,
        ?User $actor = null,
        array $meta = [],
        ?string $reference = null
    ): bool {
        $from = $payment->status;

        if ($from === $to) {
            return false;
        }

        if (!in_array($to, self::TRANSITIONS[$from] ?? [], true)) {
            throw new HttpException(
                409,
                "Transition de paiement impossible : {$from} → {$to}."
            );
        }

        $payment->status = $to;

        match ($to) {
            Payment::STATUS_SEQUESTRE => $payment->paid_at ??= now(),
            Payment::STATUS_VERSEMENT_ENVOYE => $payment->versement_sent_at ??= now(),
            Payment::STATUS_ATTENTE_CONFIRMATION => $payment->attente_confirmation_at = now(),
            Payment::STATUS_CLOTURE => $payment->released_at = now(),
            Payment::STATUS_REMBOURSE => $payment->refunded_at = now(),
            default => null,
        };

        $payment->save();

        PaymentEntry::create([
            'payment_id' => $payment->id,
            'type' => $type,
            'from_status' => $from,
            'to_status' => $to,
            'actor_type' => $actor ? $actor->getMorphClass() : null,
            'actor_id' => $actor?->id,
            'reference' => $reference,
            'meta' => $meta === [] ? null : $meta,
            'created_at' => now(),
        ]);

        return true;
    }

    /**
     * Ouvre une contestation sur le paiement et la fait passer
     * en état "conteste".
     */
    public function dispute(Payment $payment, User $actor, string $reason): void
    {
        DB::transaction(function () use ($payment, $actor, $reason) {
            $payment = Payment::whereKey($payment->id)->lockForUpdate()->firstOrFail();

            $this->transition(
                $payment,
                Payment::STATUS_CONTESTE,
                'dispute_opened',
                $actor,
                ['reason' => $reason]
            );

            $payment->update([
                'disputed_at' => now(),
                'disputed_by' => $actor->id,
                'dispute_reason' => $reason,
            ]);
        });
    }

    /**
     * Génère un code OTP de confirmation de réception pour le
     * bénéficiaire (simulation : le code est retourné à l'appelant).
     */
    public function issueConfirmationCode(Payment $payment): string
    {
        $code = (string) random_int(100000, 999999);

        $payment->update([
            'confirmation_code_hash' => Hash::make($code),
            'confirmation_code_expires_at' => now()->addMinutes(
                (int) config('payment.confirmation_code_ttl_minutes', 30)
            ),
            'confirmation_code_attempts' => 0,
        ]);

        return $code;
    }

    /**
     * Vérifie le code OTP de confirmation de réception.
     *
     * @return string 'ok' | 'incorrect' | 'expired' | 'too_many_attempts' | 'missing'
     */
    public function checkConfirmationCode(Payment $payment, string $code): string
    {
        if (!$payment->confirmation_code_hash) {
            return 'missing';
        }

        if ($payment->confirmation_code_attempts >= 5) {
            return 'too_many_attempts';
        }

        if (
            !$payment->confirmation_code_expires_at ||
            $payment->confirmation_code_expires_at->isPast()
        ) {
            return 'expired';
        }

        if (!Hash::check($code, $payment->confirmation_code_hash)) {
            $payment->increment('confirmation_code_attempts');

            return $payment->confirmation_code_attempts >= 5
                ? 'too_many_attempts'
                : 'incorrect';
        }

        return 'ok';
    }
}
