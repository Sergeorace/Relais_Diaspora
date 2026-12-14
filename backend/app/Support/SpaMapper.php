<?php

namespace App\Support;

use App\Models\Alert;
use App\Models\AppNotification;
use App\Models\Dispute;
use App\Models\Message;
use App\Models\MessageBackup;
use App\Models\Mission;
use App\Models\Offer;
use App\Models\Payment;
use App\Models\PaymentEntry;
use App\Models\PlatformSetting;
use App\Models\ServiceRequest;
use App\Models\User;

class SpaMapper
{
    public static function frontendRole(User $user): string
    {
        $slug = $user->roles->first()?->slug ?? 'client';

        return $slug === 'prestataire' ? 'intervenant' : $slug;
    }

    public static function backendRole(string $role): string
    {
        return $role === 'intervenant' ? 'prestataire' : $role;
    }

    public static function verificationStatus(User $user): string
    {
        if ($user->is_restricted) {
            return 'restricted';
        }

        $role = self::frontendRole($user);
        if ($role === 'intervenant') {
            $status = $user->providerProfile?->status ?? 'en_attente';

            return match ($status) {
                'valide' => 'approved',
                'rejete' => 'rejected',
                default => 'pending',
            };
        }

        return 'approved';
    }

    public static function publicUser(User $user): array
    {
        $user->loadMissing('roles', 'providerProfile');

        $reviewsCount = (int) $user->reviewsReceived()->count();
        $ratingAvg = $reviewsCount > 0
            ? round((float) $user->reviewsReceived()->avg('rating'), 1)
            : 4.8;
        $completedMissions = (int) Mission::where('status', 'terminee')
            ->where(fn ($q) => $q
                ->where('provider_id', $user->id)
                ->orWhereHas('serviceRequest', fn ($sq) => $sq->where('user_id', $user->id)))
            ->count();

        return [
            'id' => $user->id,
            'pseudonym' => $user->name,
            'role' => self::frontendRole($user),
            'verification_status' => self::verificationStatus($user),
            'rating_average' => $ratingAvg,
            'rating_count' => $reviewsCount,
            'completed_missions_count' => $completedMissions,
            'is_restricted' => (bool) $user->is_restricted,
            'id_document_uploaded' => filled($user->providerProfile?->identity_document_path),
        ];
    }

    public static function frontendRequestStatus(string $status): string
    {
        return match ($status) {
            'ouverte' => 'published',
            'annulee' => 'cancelled',
            'terminee' => 'completed',
            default => 'assigned',
        };
    }

    public static function offer(Offer $offer): array
    {
        $offer->loadMissing('provider.roles', 'provider.providerProfile');

        return [
            'id' => $offer->id,
            'request_id' => $offer->service_request_id,
            'amount_xof' => (int) $offer->price,
            'estimated_delay_hours' => max(1, (int) ($offer->estimated_days ?? 1) * 24),
            'proposal_note' => $offer->description,
            'status' => match ($offer->status) {
                'acceptee' => 'accepted',
                'refusee' => 'rejected',
                default => 'pending',
            },
            'created_at' => $offer->created_at?->toISOString() ?? now()->toISOString(),
            'intervenant' => self::publicUser($offer->provider),
        ];
    }

    public static function serviceRequest(ServiceRequest $req, ?User $viewer = null, bool $withOffers = false): array
    {
        $req->loadMissing('user.roles', 'user.providerProfile', 'items', 'offers.provider.roles', 'offers.provider.providerProfile', 'missions');

        $isOwner = $viewer && $viewer->id === $req->user_id;
        $isAdmin = $viewer && self::frontendRole($viewer) === 'admin';
        $isAssignedProvider = $viewer && $req->missions->contains(fn (Mission $m) => $m->provider_id === $viewer->id);

        $details = is_array($req->details) ? $req->details : [];
        if ($req->items->isNotEmpty() && !isset($details['items'])) {
            $details['items'] = $req->items->map(fn ($i) => [
                'name' => $i->name,
                'quantity' => $i->quantity,
                'details' => $i->details,
            ])->values()->all();
        }
        if ($req->service_category && !isset($details['service_category'])) {
            $details['service_category'] = $req->service_category;
        }
        if ($req->house_period_start && !isset($details['house_period_start'])) {
            $details['house_period_start'] = $req->house_period_start->toDateString();
        }
        if ($req->house_period_end && !isset($details['house_period_end'])) {
            $details['house_period_end'] = $req->house_period_end->toDateString();
        }

        $publicZone = $req->public_zone
            ?: $req->course_location
            ?: $req->construction_location
            ?: 'Lomé';

        $privateLocation = ($isOwner || $isAdmin || $isAssignedProvider)
            ? ($req->house_address ?: ($details['private_location'] ?? null))
            : null;

        $deadline = $req->deadline_at
            ?? $req->course_deadline
            ?? $req->service_appointment
            ?? $req->created_at?->copy()->addDays(3)
            ?? now()->addDays(3);

        $data = [
            'id' => $req->id,
            'reference' => $req->reference ?: sprintf('RD-2026-%04d', $req->id),
            'type' => $req->type,
            'title' => $req->title,
            'description' => $req->description,
            'public_zone' => $publicZone,
            'private_location' => $privateLocation,
            'budget_max_xof' => (int) ($req->budget_max_xof ?? $req->budget_plafond ?? 0),
            'deadline_at' => $deadline->toISOString(),
            'details' => $details,
            'photos' => is_array($req->photos) ? $req->photos : [],
            'status' => self::frontendRequestStatus($req->status),
            'client' => self::publicUser($req->user),
            'offers_count' => $req->offers->count(),
            'mission_id' => $req->missions->sortByDesc('id')->first()?->id,
            'created_at' => $req->created_at?->toISOString() ?? now()->toISOString(),
        ];

        if ($withOffers && ($isOwner || $isAdmin)) {
            $data['offers'] = $req->offers->map(fn (Offer $o) => self::offer($o))->values()->all();
        }

        return $data;
    }

    public static function frontendMissionStatus(Mission $mission): string
    {
        return match ($mission->status) {
            'en_attente' => 'assigned',
            'en_cours' => $mission->proof_path || $mission->proof_original_name ? 'proof_submitted' : 'in_progress',
            'en_route' => 'en_route',
            'attente_confirmation' => 'delivered',
            'terminee' => 'confirmed',
            'annulee' => 'cancelled',
            default => 'assigned',
        };
    }

    public static function mission(Mission $mission, ?User $viewer = null): array
    {
        $mission->loadMissing(
            'serviceRequest.user.roles',
            'serviceRequest.user.providerProfile',
            'provider.roles',
            'provider.providerProfile',
            'offer',
            'review'
        );

        $req = $mission->serviceRequest;
        $status = self::frontendMissionStatus($mission);
        $isClient = $viewer && $req && $viewer->id === $req->user_id;
        $isProvider = $viewer && $viewer->id === $mission->provider_id;

        $progress = $mission->progress_percent ?? match ($status) {
            'assigned' => 20,
            'in_progress' => 45,
            'proof_submitted' => 70,
            'en_route' => 85,
            'delivered' => 92,
            'confirmed' => 100,
            default => 0,
        };

        $providerName = $mission->provider?->name;
        $steps = is_array($mission->steps_json) && $mission->steps_json !== []
            ? array_map(static function (array $step) use ($providerName): array {
                if (
                    $providerName &&
                    ($step['comment'] ?? null) === 'Offre acceptée, mission attribuée à l\'intervenant.'
                ) {
                    $step['comment'] = "Offre acceptée, mission attribuée à {$providerName}.";
                }

                return $step;
            }, $mission->steps_json)
            : [[
                'id' => 1,
                'step_status' => $status,
                'comment' => $providerName
                    ? "Mission initialisée, attribuée à {$providerName}."
                    : 'Mission initialisée suite à l\'acceptation de l\'offre.',
                'proof_url' => null,
                'proof_label' => null,
                'actor' => self::publicUser($mission->provider),
                'created_at' => $mission->created_at?->toISOString() ?? now()->toISOString(),
            ]];

        $milestones = is_array($mission->milestones_json) ? $mission->milestones_json : [];

        return [
            'id' => $mission->id,
            'reference' => $mission->reference ?: sprintf('RD-2026-%04d', $mission->service_request_id),
            'status' => $status,
            'progress_percent' => (int) $progress,
            'current_zone' => $mission->current_zone ?: ($req->public_zone ?: $req->course_location ?: $req->construction_location ?: 'Lomé'),
            'delivery_code_preview' => $isClient ? $mission->delivery_code_preview : null,
            'client' => self::publicUser($req->user),
            'intervenant' => self::publicUser($mission->provider),
            'request' => [
                'id' => $req->id,
                'reference' => $req->reference ?: sprintf('RD-2026-%04d', $req->id),
                'type' => $req->type,
                'title' => $req->title,
                'public_zone' => $req->public_zone ?: $req->course_location ?: $req->construction_location ?: 'Lomé',
                'private_location' => ($isClient || $isProvider) ? $req->house_address : null,
                'budget_max_xof' => (int) ($req->budget_max_xof ?? $req->budget_plafond ?? 0),
            ],
            'amount_xof' => (int) ($mission->offer?->price ?? $req->budget_max_xof ?? $req->budget_plafond ?? 0),
            'steps' => $steps,
            'milestones' => $milestones,
            'review' => $mission->review ? [
                'rating' => (int) $mission->review->rating,
                'comment' => $mission->review->comment,
            ] : null,
        ];
    }

    public static function chatMessage(Message $msg): array
    {
        $msg->loadMissing('user.roles', 'user.providerProfile');
        $isDeleted = $msg->deleted_at !== null;

        return [
            'id' => $msg->id,
            'mission_id' => $msg->mission_id,
            'body_filtered' => $isDeleted ? 'Message supprimé' : $msg->body,
            'moderation_action' => $msg->moderation_action ?: 'allowed',
            'moderation_reason' => $msg->moderation_reason,
            'risk_score' => (int) ($msg->risk_score ?? 0),
            'attachment_url' => $isDeleted ? null : $msg->attachment_url,
            'sender' => self::publicUser($msg->user),
            'status' => $msg->read_at !== null ? 'read' : 'sent',
            'edited_at' => $msg->edited_at?->toISOString(),
            'deleted_at' => $msg->deleted_at?->toISOString(),
            'created_at' => $msg->created_at?->toISOString() ?? now()->toISOString(),
        ];
    }

    public static function frontendPaymentState(string $status): string
    {
        return match ($status) {
            Payment::STATUS_INITIE => 'initiated',
            Payment::STATUS_ATTENTE_FONDS => 'awaiting_funds',
            Payment::STATUS_SEQUESTRE => 'escrowed',
            Payment::STATUS_VERSEMENT_ENVOYE => 'payout_sent',
            Payment::STATUS_ATTENTE_CONFIRMATION => 'awaiting_confirmation',
            Payment::STATUS_CLOTURE => 'closed',
            Payment::STATUS_CONTESTE => 'disputed',
            Payment::STATUS_REMBOURSE => 'refunded',
            default => 'initiated',
        };
    }

    public static function calculateCommissionXof(int $amount, ?PlatformSetting $settings = null): int
    {
        $settings ??= PlatformSetting::current();
        $percent = max(0, (int) $settings->commission_percent);
        if ($amount <= 0 || $percent === 0) {
            return 0;
        }

        return max(500, (int) round($amount * $percent / 100));
    }

    public static function effectiveFeeXof(Payment $payment, ?PlatformSetting $settings = null): int
    {
        if ($payment->fee_xof > 0) {
            return (int) $payment->fee_xof;
        }
        if ($payment->total_xof > 0 && (int) $payment->total_xof === (int) $payment->amount) {
            return 0;
        }

        return self::calculateCommissionXof((int) $payment->amount, $settings);
    }

    public static function payment(Payment $payment): array
    {
        $payment->loadMissing('mission.serviceRequest', 'payer', 'payee');
        $amount = (int) $payment->amount;
        $fee = self::effectiveFeeXof($payment);
        $total = $payment->total_xof > 0 ? (int) $payment->total_xof : ($amount + $fee);
        $mission = $payment->mission;
        $req = $mission?->serviceRequest;

        return [
            'id' => $payment->id,
            'mission_id' => $payment->mission_id,
            'mission_reference' => $mission?->reference ?: sprintf('RD-2026-%04d', $mission?->service_request_id ?? $payment->mission_id),
            'mission_title' => $req?->title ?? 'Mission',
            'client_pseudonym' => $payment->payer?->name,
            'intervenant_pseudonym' => $payment->payee?->name,
            'amount_xof' => $amount,
            'fee_xof' => $fee,
            'total_xof' => $total,
            'exchange_rate_note' => $payment->exchange_rate_note ?: '1 EUR ≈ 655,957 XOF (indicatif)',
            'method' => $payment->method ?: 'mobile_money',
            'state' => self::frontendPaymentState($payment->status),
            'payout_reference' => $payment->receipt_reference ?: $payment->reference,
            'created_at' => $payment->created_at?->toISOString() ?? now()->toISOString(),
            'closed_at' => $payment->released_at?->toISOString() ?? $payment->refunded_at?->toISOString(),
        ];
    }

    public static function ledgerEntry(PaymentEntry $entry): array
    {
        $entry->loadMissing('payment.mission');
        $payment = $entry->payment;
        $mission = $payment?->mission;

        $direction = match ($entry->to_status) {
            Payment::STATUS_SEQUESTRE => 'credit',
            Payment::STATUS_CLOTURE, Payment::STATUS_VERSEMENT_ENVOYE, Payment::STATUS_REMBOURSE => 'debit',
            default => 'ignored',
        };

        return [
            'id' => $entry->id,
            'payment_id' => $entry->payment_id,
            'mission_reference' => $mission?->reference ?: sprintf('RD-2026-%04d', $mission?->service_request_id ?? ($payment?->mission_id ?? 0)),
            'from_state' => $entry->from_status ? self::frontendPaymentState($entry->from_status) : null,
            'to_state' => self::frontendPaymentState($entry->to_status),
            'event_type' => $entry->type,
            'amount_xof' => (int) ($payment?->amount ?? 0),
            'external_event_id' => $entry->reference,
            'direction' => $direction,
            'created_at' => $entry->created_at?->toISOString() ?? now()->toISOString(),
        ];
    }

    public static function alert(Alert $alert): array
    {
        $alert->loadMissing('user', 'mission');

        $alertStatus = match ($alert->status) {
            'warned', 'dismissed', 'restricted', 'open' => $alert->status,
            Alert::STATUS_EN_COURS => 'warned',
            Alert::STATUS_TRAITEE => 'dismissed',
            default => 'open',
        };

        $details = is_array($alert->details) ? $alert->details : [];

        return [
            'id' => $alert->id,
            'user_id' => (int) ($alert->user_id ?? 0),
            'user_pseudonym' => $alert->user?->name ?? 'Utilisateur',
            'mission_reference' => $alert->mission?->reference ?: ($alert->mission_id ? sprintf('RD-2026-%04d', $alert->mission->service_request_id) : 'Général'),
            'category' => $alert->category ?: ($details['category'] ?? 'phone'),
            'excerpt' => $alert->excerpt ?: ($details['excerpt'] ?? 'Tentative de partage de contact détectée'),
            'score' => (int) ($alert->score ?: ($details['score'] ?? 40)),
            'alert_status' => $alertStatus,
            'created_at' => $alert->created_at?->toISOString() ?? now()->toISOString(),
        ];
    }

    public static function dispute(Dispute $dispute): array
    {
        $dispute->loadMissing('mission.payments', 'mission.serviceRequest');
        $mission = $dispute->mission;
        $payment = $dispute->payment_id
            ? Payment::find($dispute->payment_id)
            : $mission?->payments->sortByDesc('id')->first();

        $hours = (int) PlatformSetting::current()->dispute_timeout_hours;
        $over = $dispute->status !== Dispute::STATUS_RESOLUE
            && $dispute->created_at
            && $dispute->created_at->diffInHours(now()) >= $hours;

        return [
            'id' => $dispute->id,
            'payment_id' => (int) ($payment?->id ?? 0),
            'mission_id' => $dispute->mission_id,
            'mission_reference' => $mission?->reference ?: sprintf('RD-2026-%04d', $mission?->service_request_id ?? $dispute->mission_id),
            'amount_xof' => (int) ($payment?->amount ?? $mission?->offer?->price ?? 0),
            'origin_state' => $payment ? self::frontendPaymentState($payment->status) : 'escrowed',
            'reason' => $dispute->reason,
            'evidence_urls' => is_array($dispute->evidence_urls) ? $dispute->evidence_urls : [],
            'timeline_notes' => is_array($dispute->timeline_notes) ? $dispute->timeline_notes : [],
            'status' => $dispute->status === Dispute::STATUS_RESOLUE ? 'resolved' : 'open',
            'decision' => $dispute->decision,
            'decision_note' => $dispute->decision_note ?: $dispute->resolution,
            'over_72h' => $over,
            'timeout_hours' => $hours,
        ];
    }

    public static function settings(PlatformSetting $settings): array
    {
        return [
            'recidive_threshold' => (int) $settings->recidive_threshold,
            'recidive_window_days' => (int) $settings->recidive_window_days,
            'dispute_timeout_hours' => (int) $settings->dispute_timeout_hours,
            'retention_months' => (int) $settings->retention_months,
            'commission_percent' => (int) $settings->commission_percent,
            'receipt_signer_name' => $settings->receipt_signer_name,
            'receipt_signer_title' => $settings->receipt_signer_title,
            'receipt_signature_data_url' => $settings->receipt_signature_data_url,
        ];
    }

    public static function notification(AppNotification $notif): array
    {
        return [
            'id' => $notif->id,
            'title' => $notif->title,
            'body' => $notif->body,
            'category' => $notif->category,
            'target_url' => $notif->target_url,
            'read' => (bool) $notif->read,
            'created_at' => $notif->created_at?->toISOString() ?? now()->toISOString(),
        ];
    }

    public static function messageBackup(MessageBackup $backup, bool $includeRaw = false): array
    {
        $backup->loadMissing('mission', 'sender.roles', 'sender.providerProfile', 'actor');
        $mission = $backup->mission;

        return [
            'id' => $backup->id,
            'message_id' => $backup->message_id,
            'mission_id' => $backup->mission_id,
            'mission_reference' => $mission?->reference ?: sprintf('RD-2026-%04d', $mission?->service_request_id ?? $backup->mission_id),
            'event_type' => $backup->event_type,
            'original_body' => $backup->original_body,
            'raw_body' => $includeRaw ? $backup->raw_body : null,
            'attachment_url' => $backup->attachment_url,
            'moderation_action' => $backup->moderation_action ?: 'allowed',
            'sender' => $backup->sender ? self::publicUser($backup->sender) : null,
            'actor_pseudonym' => $backup->actor?->name,
            'created_at' => $backup->created_at?->toISOString() ?? now()->toISOString(),
        ];
    }
}
