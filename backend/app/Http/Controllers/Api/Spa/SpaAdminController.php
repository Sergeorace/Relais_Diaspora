<?php

namespace App\Http\Controllers\Api\Spa;

use App\Http\Controllers\Controller;
use App\Models\Alert;
use App\Models\AppNotification;
use App\Models\ContactDetection;
use App\Models\Dispute;
use App\Models\MessageBackup;
use App\Models\Mission;
use App\Models\Payment;
use App\Models\PaymentEntry;
use App\Models\PlatformSetting;
use App\Models\ProviderProfile;
use App\Models\Role;
use App\Models\User;
use App\Services\PaymentStateMachine;
use App\Services\StaffNotificationService;
use App\Support\MediaUrlValidator;
use App\Support\SpaMapper;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class SpaAdminController extends Controller
{
    private function ensureModeratorOrAdmin(Request $request): void
    {
        $role = SpaMapper::frontendRole($request->user());
        abort_unless(in_array($role, ['admin', 'responsable'], true), 403);
    }

    private function ensureAdmin(Request $request): void
    {
        abort_unless(SpaMapper::frontendRole($request->user()) === 'admin', 403);
    }

    // ==================== MODÉRATION & LITIGES ====================

    public function indexAlerts(Request $request)
    {
        $this->ensureModeratorOrAdmin($request);
        $alerts = Alert::with('user', 'mission')->latest()->get()->map(
            fn (Alert $a) => SpaMapper::alert($a)
        );

        return response()->json(['data' => $alerts]);
    }

    public function actionAlert(Request $request, int $alertId, StaffNotificationService $staffNotifier)
    {
        $this->ensureModeratorOrAdmin($request);
        $validated = $request->validate([
            'action' => ['required', 'string', 'in:open,warned,dismissed,restricted'],
        ]);

        $alert = DB::transaction(function () use ($request, $alertId, $validated) {
            $alert = Alert::with('user')->whereKey($alertId)->lockForUpdate()->firstOrFail();

            $alert->update([
                'status' => $validated['action'],
                'resolved_by' => $validated['action'] === 'open' ? null : $request->user()->id,
                'resolved_at' => $validated['action'] === 'open' ? null : now(),
            ]);

            if ($alert->user) {
                $hasOtherRestriction = Alert::where('user_id', $alert->user_id)
                    ->where('id', '!=', $alert->id)
                    ->where('status', 'restricted')
                    ->exists();
                $alert->user->update([
                    'is_restricted' => $validated['action'] === 'restricted' || $hasOtherRestriction,
                ]);
            }

            return $alert->fresh(['user', 'mission']);
        });

        if ($alert->user_id && in_array($validated['action'], ['warned', 'restricted'], true)) {
            $isRestricted = $validated['action'] === 'restricted';
            $staffNotifier->notifyUser(
                $alert->user_id,
                $isRestricted ? 'Compte temporairement restreint' : 'Avertissement de modération',
                $isRestricted
                    ? 'Suite à une alerte de sécurité, votre compte a été restreint par la modération.'
                    : 'Un avertissement a été émis suite à une tentative de partage de coordonnées.',
                'moderation',
                '/profile'
            );
        }

        return response()->json([
            'data' => SpaMapper::alert($alert),
        ]);
    }

    public function indexDisputes(Request $request)
    {
        $this->ensureModeratorOrAdmin($request);
        $disputes = Dispute::with('mission.payments', 'mission.serviceRequest')
            ->latest()
            ->get()
            ->map(fn (Dispute $d) => SpaMapper::dispute($d));

        return response()->json(['data' => $disputes]);
    }

    public function openDispute(
        Request $request,
        PaymentStateMachine $stateMachine,
        StaffNotificationService $staffNotifier
    ) {
        $validated = $request->validate([
            'payment_id' => ['nullable', 'integer', 'exists:payments,id'],
            'mission_id' => ['nullable', 'integer', 'exists:missions,id'],
            'reason' => ['required', 'string', 'min:5', 'max:2000'],
            'evidence_urls' => ['nullable', 'array', 'max:6'],
            'evidence_urls.*' => MediaUrlValidator::safeMediaUrlRule(),
        ]);

        $user = $request->user();
        $payment = !empty($validated['payment_id']) ? Payment::find($validated['payment_id']) : null;
        $missionId = $validated['mission_id'] ?? $payment?->mission_id;
        abort_unless($missionId, 422, 'Mission requise pour ouvrir un litige.');

        $mission = Mission::with('serviceRequest', 'payments')->findOrFail($missionId);
        $payment ??= $mission->payments->sortByDesc('id')->first();
        $role = SpaMapper::frontendRole($user);
        $isParticipant = $mission->provider_id === $user->id
            || $mission->serviceRequest->user_id === $user->id
            || in_array($role, ['admin', 'responsable'], true);
        abort_unless($isParticipant, 403);

        $dispute = DB::transaction(function () use ($user, $mission, $payment, $validated, $stateMachine) {
            if ($payment && $payment->status === Payment::STATUS_VERSEMENT_ENVOYE) {
                $stateMachine->transition($payment, Payment::STATUS_ATTENTE_CONFIRMATION, 'awaiting_confirmation_before_dispute', $user);
            }
            if ($payment && in_array($payment->status, [
                Payment::STATUS_SEQUESTRE,
                Payment::STATUS_ATTENTE_CONFIRMATION,
            ], true)) {
                $stateMachine->transition($payment, Payment::STATUS_CONTESTE, 'dispute_opened', $user, [
                    'reason' => $validated['reason'],
                ]);
            }

            return Dispute::create([
                'mission_id' => $mission->id,
                'payment_id' => $payment?->id,
                'opened_by' => $user->id,
                'reason' => $validated['reason'],
                'status' => Dispute::STATUS_OUVERTE,
                'evidence_urls' => $validated['evidence_urls'] ?? [],
                'timeline_notes' => ['Litige ouvert par ' . $user->name],
            ]);
        });

        $missionRef = $mission->reference ?: sprintf('RD-2026-%04d', $mission->service_request_id);
        $staffNotifier->notifyAdminsAndModerators(
            'Nouveau litige ouvert',
            "{$missionRef} · {$user->name} : " . Str::limit($validated['reason'], 70),
            'moderation',
            '/moderation/disputes',
            $user->id
        );

        foreach (array_unique([$mission->serviceRequest?->user_id, $mission->provider_id]) as $participantId) {
            if ($participantId && $participantId !== $user->id) {
                $staffNotifier->notifyUser(
                    $participantId,
                    'Litige ouvert sur une mission',
                    "{$missionRef} · Un litige a été ouvert : " . Str::limit($validated['reason'], 70),
                    'moderation',
                    '/payments'
                );
            }
        }

        return response()->json([
            'data' => SpaMapper::dispute($dispute->fresh()),
        ], 201);
    }

    public function addEvidence(Request $request, int $disputeId)
    {
        $this->ensureModeratorOrAdmin($request);
        $validated = $request->validate([
            'note' => ['nullable', 'string', 'max:1000'],
            'evidence_url' => array_merge(['nullable'], MediaUrlValidator::safeMediaUrlRule()),
        ]);

        abort_if(
            empty($validated['note']) && empty($validated['evidence_url']),
            422,
            'Une note ou une pièce justificative est requise.'
        );

        $dispute = Dispute::findOrFail($disputeId);
        $urls = is_array($dispute->evidence_urls) ? $dispute->evidence_urls : [];
        $notes = is_array($dispute->timeline_notes) ? $dispute->timeline_notes : [];
        $isResolved = $dispute->status === Dispute::STATUS_RESOLUE;

        if (!empty($validated['evidence_url'])) {
            $urls[] = $validated['evidence_url'];
            if ($isResolved && empty($validated['note'])) {
                $notes[] = '[Post-résolution] Pièce justificative archivée par ' . $request->user()->name . '.';
            }
        }
        if (!empty($validated['note'])) {
            $notes[] = $isResolved
                ? '[Post-résolution] ' . $validated['note']
                : $validated['note'];
        }

        $dispute->update([
            'evidence_urls' => $urls,
            'timeline_notes' => $notes,
        ]);

        return response()->json(['data' => SpaMapper::dispute($dispute->fresh())]);
    }

    public function replaceEvidence(Request $request, int $disputeId, int $index)
    {
        $this->ensureModeratorOrAdmin($request);
        $validated = $request->validate([
            'evidence_url' => array_merge(['required'], MediaUrlValidator::safeMediaUrlRule()),
        ]);

        $dispute = Dispute::findOrFail($disputeId);
        abort_if(
            $dispute->status === Dispute::STATUS_RESOLUE,
            409,
            'Impossible de modifier une preuve sur un litige résolu (intégrité d’audit).'
        );
        $urls = is_array($dispute->evidence_urls) ? array_values($dispute->evidence_urls) : [];
        abort_unless(array_key_exists($index, $urls), 404);

        $urls[$index] = $validated['evidence_url'];
        $dispute->update(['evidence_urls' => $urls]);

        return response()->json(['data' => SpaMapper::dispute($dispute->fresh())]);
    }

    public function deleteEvidence(Request $request, int $disputeId, int $index)
    {
        $this->ensureModeratorOrAdmin($request);
        $dispute = Dispute::findOrFail($disputeId);
        abort_if(
            $dispute->status === Dispute::STATUS_RESOLUE,
            409,
            'Impossible de supprimer une preuve sur un litige résolu (intégrité d’audit).'
        );
        $urls = is_array($dispute->evidence_urls) ? array_values($dispute->evidence_urls) : [];
        abort_unless(array_key_exists($index, $urls), 404);

        array_splice($urls, $index, 1);
        $dispute->update(['evidence_urls' => $urls]);

        return response()->json(['data' => SpaMapper::dispute($dispute->fresh())]);
    }

    public function resolveDispute(
        Request $request,
        int $disputeId,
        PaymentStateMachine $stateMachine,
        StaffNotificationService $staffNotifier
    ) {
        $this->ensureModeratorOrAdmin($request);
        $validated = $request->validate([
            'decision' => ['required', 'string', 'in:release_to_intervenant,refund_to_client'],
            'decision_note' => ['required', 'string', 'min:3', 'max:2000'],
        ]);

        $dispute = DB::transaction(function () use ($request, $disputeId, $validated, $stateMachine) {
            $dispute = Dispute::with('mission.payments')->whereKey($disputeId)->lockForUpdate()->firstOrFail();
            abort_if(
                $dispute->status === Dispute::STATUS_RESOLUE,
                409,
                'Ce litige a déjà été résolu.'
            );
            $notes = is_array($dispute->timeline_notes) ? $dispute->timeline_notes : [];
            $notes[] = 'Décision : ' . $validated['decision'] . ' — ' . $validated['decision_note'];

            $dispute->update([
                'status' => Dispute::STATUS_RESOLUE,
                'decision' => $validated['decision'],
                'decision_note' => $validated['decision_note'],
                'resolution' => $validated['decision_note'],
                'resolved_by' => $request->user()->id,
                'resolved_at' => now(),
                'timeline_notes' => $notes,
            ]);

            $payment = $dispute->payment_id
                ? Payment::whereKey($dispute->payment_id)->lockForUpdate()->first()
                : $dispute->mission?->payments->sortByDesc('id')->first();

            if ($payment) {
                if ($payment->status === Payment::STATUS_VERSEMENT_ENVOYE) {
                    $stateMachine->transition(
                        $payment,
                        Payment::STATUS_ATTENTE_CONFIRMATION,
                        'awaiting_confirmation_before_dispute',
                        $request->user()
                    );
                }
                if (in_array($payment->status, [
                    Payment::STATUS_SEQUESTRE,
                    Payment::STATUS_ATTENTE_CONFIRMATION,
                ], true)) {
                    $stateMachine->transition(
                        $payment,
                        Payment::STATUS_CONTESTE,
                        'dispute_opened',
                        $request->user(),
                        ['reason' => $dispute->reason]
                    );
                }
                if ($payment->status === Payment::STATUS_CONTESTE) {
                    $targetStatus = $validated['decision'] === 'release_to_intervenant'
                        ? Payment::STATUS_CLOTURE
                        : Payment::STATUS_REMBOURSE;
                    $stateMachine->transition(
                        $payment,
                        $targetStatus,
                        'dispute_resolved',
                        $request->user(),
                        ['decision' => $validated['decision']]
                    );
                }
            }

            return $dispute->fresh(['mission.serviceRequest']);
        });

        $mission = $dispute->mission;
        if ($mission) {
            $missionRef = $mission->reference ?: sprintf('RD-2026-%04d', $mission->service_request_id);
            $decisionLabel = $validated['decision'] === 'release_to_intervenant'
                ? 'Fonds libérés à l’intervenant'
                : 'Fonds remboursés au client';
            foreach (array_unique([$mission->serviceRequest?->user_id, $mission->provider_id]) as $participantId) {
                if ($participantId && $participantId !== $request->user()->id) {
                    $staffNotifier->notifyUser(
                        $participantId,
                        'Litige tranché',
                        "{$missionRef} · {$decisionLabel}.",
                        'moderation',
                        '/payments'
                    );
                }
            }
        }

        return response()->json(['data' => SpaMapper::dispute($dispute)]);
    }

    // ==================== ADMINISTRATION ====================

    public function overview(Request $request)
    {
        $this->ensureAdmin($request);

        $openAlerts = Alert::whereIn('status', ['open', Alert::STATUS_OUVERTE, Alert::STATUS_EN_COURS])->count();
        $openDisputes = Dispute::where('status', '!=', Dispute::STATUS_RESOLUE)->count();
        $pendingProviders = User::where('is_restricted', false)
            ->whereHas('roles', fn ($q) => $q->where('slug', 'prestataire'))
            ->where(fn ($q) => $q
                ->whereDoesntHave('providerProfile')
                ->orWhereHas('providerProfile', fn ($pq) => $pq->where('status', 'en_attente')))
            ->count();
        $restrictedUsers = User::where('is_restricted', true)->count();

        $days = [];
        for ($i = 6; $i >= 0; $i--) {
            $day = now()->subDays($i)->toDateString();
            $days[] = (int) ContactDetection::whereDate('created_at', $day)->count();
        }

        return response()->json([
            'kpis' => [
                'open_alerts' => $openAlerts,
                'open_disputes' => $openDisputes,
                'pending_providers' => $pendingProviders,
                'restricted_users' => $restrictedUsers,
            ],
            'detections_7d' => $days,
        ]);
    }

    public function indexUsers(Request $request)
    {
        $this->ensureAdmin($request);
        $users = User::with('roles', 'providerProfile')
            ->orderBy('id')
            ->get()
            ->map(fn (User $u) => SpaMapper::publicUser($u));

        return response()->json(['data' => $users]);
    }

    public function updateUser(Request $request, int $userId, StaffNotificationService $staffNotifier)
    {
        $this->ensureAdmin($request);
        $validated = $request->validate([
            'role' => ['sometimes', 'string', 'in:client,intervenant,prestataire,responsable,admin'],
            'verification_status' => ['sometimes', 'string', 'in:pending,approved,rejected,restricted'],
            'is_restricted' => ['sometimes', 'boolean'],
        ]);

        $target = DB::transaction(function () use ($request, $userId, $validated) {
            $target = User::with('roles', 'providerProfile')->findOrFail($userId);

            if ($request->user()->id === $target->id) {
                $wantsRestrict = ($validated['is_restricted'] ?? false) === true
                    || ($validated['verification_status'] ?? null) === 'restricted';
                $wantsDemote = isset($validated['role']) && $validated['role'] !== 'admin';
                abort_if(
                    $wantsRestrict || $wantsDemote,
                    422,
                    'Impossible de restreindre ou rétrograder votre propre compte administrateur.'
                );
            }

            if (isset($validated['role'])) {
                $slug = SpaMapper::backendRole($validated['role']);
                $role = Role::where('slug', $slug)->firstOrFail();
                $target->roles()->sync([$role->id]);

                if ($slug === 'prestataire' && !$target->providerProfile) {
                    $target->providerProfile()->create(['status' => 'en_attente']);
                }
            }

            if (isset($validated['verification_status'])) {
                $status = $validated['verification_status'];
                if ($status === 'restricted') {
                    $target->update(['is_restricted' => true]);
                } else {
                    $target->update(['is_restricted' => false]);
                    $targetRole = SpaMapper::frontendRole($target->fresh('roles'));
                    if ($targetRole === 'intervenant') {
                        $profileStatus = match ($status) {
                            'approved' => 'valide',
                            'rejected' => 'rejete',
                            default => 'en_attente',
                        };
                        $profile = $target->providerProfile()->firstOrCreate([], ['status' => $profileStatus]);
                        $profile->update([
                            'status' => $profileStatus,
                            'validated_by' => $request->user()->id,
                            'validated_at' => now(),
                        ]);
                    }
                }
            }

            if (array_key_exists('is_restricted', $validated)) {
                $target->update(['is_restricted' => (bool) $validated['is_restricted']]);
            }

            return $target->fresh(['roles', 'providerProfile']);
        });

        if ($target->id !== $request->user()->id) {
            if (($validated['verification_status'] ?? null) === 'approved') {
                $staffNotifier->notifyUser(
                    $target->id,
                    'Compte intervenant validé',
                    'Votre dossier KYC a été approuvé. Vous pouvez désormais soumettre des offres.',
                    'moderation',
                    '/provider/missions'
                );
            } elseif (($validated['verification_status'] ?? null) === 'rejected') {
                $staffNotifier->notifyUser(
                    $target->id,
                    'Vérification KYC refusée',
                    'Votre justificatif d’identité a été refusé. Déposez un nouveau document depuis votre profil.',
                    'moderation',
                    '/profile'
                );
            } elseif (array_key_exists('is_restricted', $validated)) {
                $staffNotifier->notifyUser(
                    $target->id,
                    $target->is_restricted ? 'Compte restreint' : 'Restriction levée',
                    $target->is_restricted
                        ? 'Votre compte a été temporairement restreint par un administrateur.'
                        : 'La restriction sur votre compte a été levée.',
                    'moderation',
                    '/profile'
                );
            }
        }

        return response()->json([
            'data' => SpaMapper::publicUser($target),
        ]);
    }

    public function resetUserPassword(Request $request, int $userId)
    {
        $this->ensureAdmin($request);
        $validated = $request->validate([
            'new_password' => ['required', 'string', 'min:8'],
        ]);

        $target = User::findOrFail($userId);
        $target->update([
            'password' => Hash::make($validated['new_password']),
        ]);

        return response()->json([
            'message' => 'Mot de passe réinitialisé avec succès.',
        ]);
    }

    public function indexLedger(Request $request)
    {
        $this->ensureAdmin($request);
        $entries = PaymentEntry::with('payment.mission')
            ->latest('id')
            ->limit(200)
            ->get()
            ->map(fn (PaymentEntry $e) => SpaMapper::ledgerEntry($e));

        $settings = PlatformSetting::current();
        $payments = Payment::all(['id', 'amount', 'fee_xof', 'status']);

        $collectedFeesXof = 0;
        $escrowedVolumeXof = 0;
        $releasedVolumeXof = 0;

        foreach ($payments as $payment) {
            if (in_array($payment->status, Payment::FUNDS_COMMITTED, true)) {
                $collectedFeesXof += SpaMapper::effectiveFeeXof($payment, $settings);
            }
            if (in_array($payment->status, [Payment::STATUS_SEQUESTRE, Payment::STATUS_CONTESTE], true)) {
                $escrowedVolumeXof += (int) $payment->amount;
            }
            if (in_array($payment->status, [
                Payment::STATUS_VERSEMENT_ENVOYE,
                Payment::STATUS_ATTENTE_CONFIRMATION,
                Payment::STATUS_CLOTURE,
            ], true)) {
                $releasedVolumeXof += (int) $payment->amount;
            }
        }

        return response()->json([
            'data' => $entries,
            'summary' => [
                'collected_fees_xof' => $collectedFeesXof,
                'escrowed_volume_xof' => $escrowedVolumeXof,
                'released_volume_xof' => $releasedVolumeXof,
                'commission_percent' => (float) $settings->commission_percent,
            ],
        ]);
    }

    public function indexMessageBackups(Request $request)
    {
        $this->ensureModeratorOrAdmin($request);
        $backups = MessageBackup::with('mission', 'sender.roles', 'sender.providerProfile', 'actor')
            ->latest('id')
            ->limit(200)
            ->get()
            ->map(fn (MessageBackup $b) => SpaMapper::messageBackup($b, true));

        return response()->json(['data' => $backups]);
    }

    public function getSettings(Request $request)
    {
        $this->ensureAdmin($request);

        return response()->json([
            'data' => SpaMapper::settings(PlatformSetting::current()),
        ]);
    }

    public function updateSettings(Request $request)
    {
        $this->ensureAdmin($request);
        $validated = $request->validate([
            'recidive_threshold' => ['required', 'integer', 'min:1', 'max:20'],
            'recidive_window_days' => ['required', 'integer', 'min:1', 'max:90'],
            'dispute_timeout_hours' => ['required', 'integer', 'min:1', 'max:720'],
            'retention_months' => ['required', 'integer', 'min:1', 'max:120'],
            'commission_percent' => ['required', 'integer', 'min:0', 'max:30'],
            'receipt_signer_name' => ['required', 'string', 'max:255'],
            'receipt_signer_title' => ['required', 'string', 'max:255'],
            'receipt_signature_data_url' => array_merge(['nullable'], MediaUrlValidator::rasterDataUriRule()),
        ]);

        $settings = PlatformSetting::current();
        $settings->update($validated);

        return response()->json([
            'data' => SpaMapper::settings($settings->fresh()),
        ]);
    }

    public function receiptBranding()
    {
        $s = PlatformSetting::current();

        return response()->json([
            'data' => [
                'receipt_signer_name' => $s->receipt_signer_name,
                'receipt_signer_title' => $s->receipt_signer_title,
                'receipt_signature_data_url' => $s->receipt_signature_data_url,
            ],
        ]);
    }

    // ==================== NOTIFICATIONS & PUSH ====================

    public function indexNotifications(Request $request)
    {
        $notifs = AppNotification::where('user_id', $request->user()->id)
            ->latest('id')
            ->limit(50)
            ->get()
            ->map(fn (AppNotification $n) => SpaMapper::notification($n));

        return response()->json(['data' => $notifs]);
    }

    public function markNotificationRead(Request $request, int $id)
    {
        $notif = AppNotification::where('user_id', $request->user()->id)->findOrFail($id);
        $notif->update(['read' => true]);

        return response()->json(['data' => SpaMapper::notification($notif)]);
    }

    public function markAllNotificationsRead(Request $request)
    {
        AppNotification::where('user_id', $request->user()->id)->update(['read' => true]);

        return response()->json(['message' => 'Toutes les notifications sont lues.']);
    }

    public function testNotification(Request $request)
    {
        $notif = AppNotification::create([
            'user_id' => $request->user()->id,
            'title' => 'Notification de test diaspo',
            'body' => 'Votre canal de notifications PostgreSQL/PWA est opérationnel.',
            'category' => 'mission',
            'target_url' => '/notifications',
            'read' => false,
        ]);

        return response()->json(['data' => SpaMapper::notification($notif)], 201);
    }

    public function subscribePush(Request $request)
    {
        $validated = $request->validate([
            'endpoint' => ['required', 'url', 'max:500'],
            'keys' => ['required', 'array'],
            'keys.p256dh' => ['required', 'string', 'max:255'],
            'keys.auth' => ['required', 'string', 'max:255'],
            'content_encoding' => ['nullable', 'string', 'in:aes128gcm,aesgcm'],
        ]);

        $sub = $request->user()->pushSubscriptions()->updateOrCreate(
            ['endpoint' => $validated['endpoint']],
            [
                'p256dh' => $validated['keys']['p256dh'],
                'auth' => $validated['keys']['auth'],
                'content_encoding' => $validated['content_encoding'] ?? 'aes128gcm',
                'user_agent' => $request->userAgent(),
            ]
        );

        return response()->json(['data' => $sub], 201);
    }
}
