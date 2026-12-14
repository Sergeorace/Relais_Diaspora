<?php

namespace App\Http\Controllers\Api\Spa;

use App\Events\MessageSent;
use App\Events\MessagesRead;
use App\Http\Controllers\Api\Concerns\GuardsContacts;
use App\Http\Controllers\Controller;
use App\Models\Alert;
use App\Models\AppNotification;
use App\Models\Message;
use App\Models\MessageBackup;
use App\Models\Mission;
use App\Models\Offer;
use App\Models\Payment;
use App\Models\PlatformSetting;
use App\Models\Review;
use App\Models\ServiceRequest;
use App\Services\LiveKitTokenService;
use App\Services\PaymentSimulator;
use App\Services\PaymentStateMachine;
use App\Services\StaffNotificationService;
use App\Support\MediaUrlValidator;
use App\Support\SpaMapper;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use RuntimeException;

class SpaMarketplaceController extends Controller
{
    use GuardsContacts;

    private function notifyUser(?int $userId, string $title, string $body, string $category, string $targetUrl): void
    {
        app(StaffNotificationService::class)->notifyUser($userId, $title, $body, $category, $targetUrl);
    }

    // ==================== DEMANDES ====================

    public function indexRequests(Request $request)
    {
        $user = $request->user();
        $scope = $request->query('scope', 'all');
        $role = SpaMapper::frontendRole($user);

        $query = ServiceRequest::with([
            'user.roles',
            'user.providerProfile',
            'items',
            'offers.provider.roles',
            'offers.provider.providerProfile',
            'missions',
        ])->latest();

        if ($scope === 'mine' || ($scope === 'all' && $role === 'client')) {
            $query->where('user_id', $user->id);
        } elseif ($scope === 'available' || ($scope === 'all' && $role === 'intervenant')) {
            $query->where('status', 'ouverte');
        }

        $items = $query->get()->map(
            fn (ServiceRequest $r) => SpaMapper::serviceRequest($r, $user, true)
        );

        return response()->json(['data' => $items]);
    }

    public function showRequest(Request $request, int $id)
    {
        $user = $request->user();
        $req = ServiceRequest::findOrFail($id);
        $role = SpaMapper::frontendRole($user);

        if ($req->user_id !== $user->id && $role === 'client') {
            abort(404);
        }

        return response()->json([
            'data' => SpaMapper::serviceRequest($req, $user, true),
        ]);
    }

    public function storeRequest(Request $request)
    {
        $validated = $request->validate([
            'type' => ['required', 'string', 'in:' . implode(',', ServiceRequest::TYPES)],
            'title' => ['required', 'string', 'max:255'],
            'description' => ['required', 'string'],
            'public_zone' => ['required', 'string', 'max:255'],
            'private_location' => ['nullable', 'string', 'max:255'],
            'budget_max_xof' => ['required', 'integer', 'min:100'],
            'deadline_at' => ['required', 'date'],
            'details' => ['nullable', 'array'],
            'photos' => ['nullable', 'array', 'max:6'],
            'photos.*' => MediaUrlValidator::safeMediaUrlRule(),
        ]);

        $user = $request->user();
        $scan = $this->scanContacts($user, [
            'title' => $validated['title'],
            'description' => $validated['description'],
        ]);

        if ($scan['restricted']) {
            return $this->contactRestrictionResponse($user, 'request');
        }

        $title = $scan['masked']['title'] ?? $validated['title'];
        $description = $scan['masked']['description'] ?? $validated['description'];
        $details = $validated['details'] ?? [];
        unset($details['private_location']);

        $sr = DB::transaction(function () use ($user, $validated, $title, $description, $details) {
            $nextNumber = (ServiceRequest::max('id') ?? 0) + 1;

            $attrs = [
                'user_id' => $user->id,
                'type' => $validated['type'],
                'title' => $title,
                'description' => $description,
                'reference' => sprintf('RD-2026-%04d', $nextNumber),
                'public_zone' => $validated['public_zone'],
                'house_address' => !empty($validated['private_location'])
                    ? $validated['private_location']
                    : null,
                'budget_max_xof' => (int) $validated['budget_max_xof'],
                'deadline_at' => $validated['deadline_at'],
                'details' => $details,
                'photos' => $validated['photos'] ?? [],
                'status' => 'ouverte',
            ];

            if ($validated['type'] === ServiceRequest::TYPE_COURSE) {
                $attrs['budget_plafond'] = (int) $validated['budget_max_xof'];
                $attrs['course_location'] = $validated['public_zone'];
                $attrs['course_deadline'] = $validated['deadline_at'];
            } elseif ($validated['type'] === ServiceRequest::TYPE_SERVICE) {
                $attrs['service_category'] = (string) ($details['service_category'] ?? 'Aide à domicile');
                $attrs['service_appointment'] = $validated['deadline_at'];
            } elseif ($validated['type'] === ServiceRequest::TYPE_MAISON) {
                $attrs['house_address'] = $validated['private_location'] ?? $validated['public_zone'];
                $attrs['house_period_start'] = $details['house_period_start'] ?? now()->toDateString();
                $attrs['house_period_end'] = $details['house_period_end'] ?? now()->addDays(7)->toDateString();
            } elseif ($validated['type'] === ServiceRequest::TYPE_CONSTRUCTION) {
                $attrs['construction_location'] = $validated['public_zone'];
            }

            $sr = ServiceRequest::create($attrs);

            if (!empty($details['items']) && is_array($details['items'])) {
                foreach ($details['items'] as $item) {
                    if (!empty($item['name'])) {
                        $sr->items()->create([
                            'name' => (string) $item['name'],
                            'quantity' => (int) ($item['quantity'] ?? 1),
                            'details' => $item['details'] ?? null,
                        ]);
                    }
                }
            }

            return $sr;
        });

        $this->recordContactFindings($user, 'request', $sr->id, $scan['detections']);

        return response()->json([
            'message' => 'Demande créée avec succès.',
            'data' => SpaMapper::serviceRequest($sr, $user, true),
        ], 201);
    }

    public function updateRequest(Request $request, int $id)
    {
        $user = $request->user();
        $sr = ServiceRequest::where('user_id', $user->id)->findOrFail($id);

        if ($sr->status !== 'ouverte') {
            abort(409, 'Cette demande ne peut plus être modifiée.');
        }

        if ($request->input('status') === 'cancelled') {
            $sr->update(['status' => 'annulee']);
        } else {
            $validated = $request->validate([
                'title' => ['sometimes', 'string', 'max:255'],
                'description' => ['sometimes', 'string'],
            ]);

            $fieldsToScan = array_intersect_key($validated, array_flip(['title', 'description']));
            if ($fieldsToScan !== []) {
                $scan = $this->scanContacts($user, $fieldsToScan);
                if ($scan['restricted']) {
                    return $this->contactRestrictionResponse($user, 'request');
                }
                foreach ($scan['masked'] as $key => $maskedValue) {
                    $validated[$key] = $maskedValue;
                }
                $this->recordContactFindings($user, 'request', $sr->id, $scan['detections']);
            }

            $sr->update($validated);
        }

        return response()->json([
            'data' => SpaMapper::serviceRequest($sr->fresh(), $user, true),
        ]);
    }

    // ==================== OFFRES ====================

    public function indexOffers(Request $request)
    {
        $user = $request->user();
        $role = SpaMapper::frontendRole($user);

        $query = Offer::with([
            'serviceRequest.user',
            'serviceRequest.missions',
            'provider.roles',
            'provider.providerProfile',
        ])->latest();

        if ($role === 'intervenant') {
            $query->where('provider_id', $user->id);
        } elseif ($role === 'client') {
            $query->whereHas('serviceRequest', fn ($q) => $q->where('user_id', $user->id));
        }

        $items = $query->get()->map(function (Offer $o) {
            $mission = $o->serviceRequest?->missions?->firstWhere('provider_id', $o->provider_id);

            return array_merge(SpaMapper::offer($o), [
                'request_title' => $o->serviceRequest?->title ?? 'Demande',
                'public_zone' => $o->serviceRequest?->public_zone
                    ?: ($o->serviceRequest?->course_location ?: 'Lomé'),
                'mission_id' => $mission?->id,
                'budget_max_xof' => (int) ($o->serviceRequest?->budget_max_xof ?? $o->serviceRequest?->budget_plafond ?? 0),
            ]);
        });

        return response()->json(['data' => $items]);
    }

    public function storeOffer(Request $request, int $requestId)
    {
        $user = $request->user();
        $role = SpaMapper::frontendRole($user);

        if (!in_array($role, ['intervenant', 'admin'], true)) {
            return response()->json(['message' => 'Seuls les intervenants peuvent soumettre des offres.'], 403);
        }
        if ($user->is_restricted) {
            return response()->json(['message' => 'Compte restreint : vous ne pouvez pas soumettre d’offre actuellement.'], 403);
        }
        if ($role === 'intervenant' && $user->providerProfile?->status !== 'valide') {
            return response()->json([
                'message' => 'Votre profil intervenant doit être validé par un administrateur avant de soumettre des offres.',
            ], 403);
        }

        $validated = $request->validate([
            'amount_xof' => ['required', 'integer', 'min:100'],
            'estimated_delay_hours' => ['required', 'integer', 'min:1'],
            'proposal_note' => ['required', 'string', 'min:5'],
        ]);

        $scan = $this->scanContacts($user, ['description' => $validated['proposal_note']]);
        if ($scan['restricted']) {
            return $this->contactRestrictionResponse($user, 'offer');
        }

        $note = $scan['masked']['description'] ?? $validated['proposal_note'];

        $offer = DB::transaction(function () use ($user, $requestId, $validated, $note) {
            $sr = ServiceRequest::whereKey($requestId)->lockForUpdate()->firstOrFail();

            if ($sr->status !== 'ouverte') {
                abort(409, 'Cette demande n\'est plus ouverte aux offres.');
            }

            if ($sr->offers()->where('provider_id', $user->id)->exists()) {
                abort(409, 'Vous avez déjà soumis une offre pour cette demande.');
            }

            return $sr->offers()->create([
                'provider_id' => $user->id,
                'description' => $note,
                'price' => (int) $validated['amount_xof'],
                'estimated_days' => max(1, (int) ceil($validated['estimated_delay_hours'] / 24)),
                'status' => 'en_attente',
            ]);
        });

        $this->recordContactFindings($user, 'offer', $offer->id, $scan['detections']);

        $this->notifyUser(
            $offer->serviceRequest->user_id,
            'Nouvelle offre reçue',
            "{$user->name} a proposé une offre de " . number_format($offer->price, 0, ',', ' ') . ' FCFA.',
            'offer',
            "/offers/{$requestId}"
        );

        return response()->json([
            'data' => SpaMapper::offer($offer),
        ], 201);
    }

    public function updateOffer(Request $request, int $offerId)
    {
        $user = $request->user();
        $role = SpaMapper::frontendRole($user);

        if ($user->is_restricted) {
            return response()->json(['message' => 'Compte restreint : vous ne pouvez pas modifier d’offre actuellement.'], 403);
        }

        $validated = $request->validate([
            'amount_xof' => ['required', 'integer', 'min:100'],
            'estimated_delay_hours' => ['required', 'integer', 'min:1'],
            'proposal_note' => ['required', 'string', 'min:5'],
        ]);

        $scan = $this->scanContacts($user, ['description' => $validated['proposal_note']]);
        if ($scan['restricted']) {
            return $this->contactRestrictionResponse($user, 'offer');
        }

        $note = $scan['masked']['description'] ?? $validated['proposal_note'];

        $offer = DB::transaction(function () use ($user, $role, $offerId, $validated, $note) {
            $offer = Offer::with('serviceRequest')->whereKey($offerId)->lockForUpdate()->firstOrFail();

            if ($offer->provider_id !== $user->id && $role !== 'admin') {
                abort(403, 'Accès refusé.');
            }

            if ($offer->status !== 'en_attente' || $offer->serviceRequest?->status !== 'ouverte') {
                abort(409, 'Cette offre ne peut plus être modifiée.');
            }

            $offer->update([
                'description' => $note,
                'price' => (int) $validated['amount_xof'],
                'estimated_days' => max(1, (int) ceil($validated['estimated_delay_hours'] / 24)),
            ]);

            return $offer->fresh();
        });

        $this->recordContactFindings($user, 'offer', $offer->id, $scan['detections']);

        return response()->json([
            'data' => SpaMapper::offer($offer),
        ]);
    }

    public function acceptOffer(Request $request, int $offerId)
    {
        $user = $request->user();
        $settings = PlatformSetting::current();

        $result = DB::transaction(function () use ($user, $offerId, $settings) {
            $offer = Offer::with('serviceRequest', 'provider')
                ->whereKey($offerId)
                ->lockForUpdate()
                ->firstOrFail();

            $sr = $offer->serviceRequest;
            $role = SpaMapper::frontendRole($user);

            if ($sr->user_id !== $user->id && $role !== 'admin') {
                abort(403, 'Accès refusé.');
            }

            if ($sr->status !== 'ouverte' || $offer->status !== 'en_attente') {
                abort(409, 'Cette offre ne peut plus être acceptée.');
            }

            $offer->update(['status' => 'acceptee']);
            $sr->offers()->where('id', '!=', $offer->id)->update(['status' => 'refusee']);
            $sr->update(['status' => 'attribuee']);

            $deliveryCode = (string) random_int(100000, 999999);
            $milestones = $sr->type === ServiceRequest::TYPE_CONSTRUCTION
                ? [
                    ['id' => 1, 'title' => 'Fondations & implantation', 'sequence_order' => 1, 'amount_xof' => (int) round($offer->price * 0.35), 'status' => 'funded', 'proof_urls' => []],
                    ['id' => 2, 'title' => 'Élévation & maçonnerie', 'sequence_order' => 2, 'amount_xof' => (int) round($offer->price * 0.35), 'status' => 'pending', 'proof_urls' => []],
                    ['id' => 3, 'title' => 'Finitions & remise', 'sequence_order' => 3, 'amount_xof' => (int) ($offer->price - 2 * round($offer->price * 0.35)), 'status' => 'pending', 'proof_urls' => []],
                ]
                : [];

            $ref = $sr->reference ?: sprintf('RD-2026-%04d', $sr->id);

            $mission = Mission::create([
                'offer_id' => $offer->id,
                'service_request_id' => $sr->id,
                'provider_id' => $offer->provider_id,
                'status' => 'en_attente',
                'reference' => $ref,
                'current_zone' => $sr->public_zone ?: ($sr->course_location ?: 'Lomé'),
                'progress_percent' => 20,
                'delivery_code_preview' => $deliveryCode,
                'handover_code_hash' => Hash::make($deliveryCode),
                'handover_code_expires_at' => now()->addDays(14),
                'steps_json' => [[
                    'id' => 1,
                    'step_status' => 'assigned',
                    'comment' => "Offre acceptée, mission attribuée à {$offer->provider->name}.",
                    'proof_url' => null,
                    'proof_label' => null,
                    'actor' => SpaMapper::publicUser($user),
                    'created_at' => now()->toISOString(),
                ]],
                'milestones_json' => $milestones,
            ]);

            $amount = (int) $offer->price;
            $fee = SpaMapper::calculateCommissionXof($amount, $settings);

            $payment = Payment::create([
                'mission_id' => $mission->id,
                'payer_id' => $sr->user_id,
                'payee_id' => $offer->provider_id,
                'amount' => $amount,
                'fee_xof' => $fee,
                'total_xof' => $amount + $fee,
                'method' => 'mobile_money',
                'exchange_rate_note' => '1 EUR ≈ 655,957 XOF (indicatif)',
                'status' => Payment::STATUS_INITIE,
                'reference' => 'SIM-' . strtoupper(Str::random(10)),
            ]);

            return [$mission, $payment];
        });

        [$mission, $payment] = $result;

        $this->notifyUser(
            $mission->provider_id,
            'Offre acceptée !',
            "Votre offre sur {$mission->reference} a été retenue.",
            'mission',
            "/missions/{$mission->id}"
        );

        return response()->json([
            'mission' => SpaMapper::mission($mission, $user),
            'payment' => SpaMapper::payment($payment),
        ]);
    }

    // ==================== MISSIONS ====================

    public function indexMissions(Request $request)
    {
        $user = $request->user();
        $role = SpaMapper::frontendRole($user);

        $query = Mission::with([
            'serviceRequest.user.roles',
            'serviceRequest.user.providerProfile',
            'provider.roles',
            'provider.providerProfile',
            'offer',
            'review',
        ])->latest();

        if ($role === 'client') {
            $query->whereHas('serviceRequest', fn ($q) => $q->where('user_id', $user->id));
        } elseif ($role === 'intervenant') {
            $query->where('provider_id', $user->id);
        }

        $items = $query->get()->map(fn (Mission $m) => SpaMapper::mission($m, $user));

        return response()->json(['data' => $items]);
    }

    public function showMission(Request $request, int $missionId)
    {
        $user = $request->user();
        $mission = Mission::with('serviceRequest')->findOrFail($missionId);
        $role = SpaMapper::frontendRole($user);

        $isParticipant = $mission->provider_id === $user->id
            || $mission->serviceRequest->user_id === $user->id
            || in_array($role, ['admin', 'responsable'], true);

        abort_unless($isParticipant, 404);

        return response()->json([
            'data' => SpaMapper::mission($mission, $user),
        ]);
    }

    public function addMissionStep(Request $request, int $missionId)
    {
        $validated = $request->validate([
            'step_status' => ['required', 'string', 'in:assigned,in_progress,proof_submitted,en_route,delivered,confirmed,cancelled'],
            'comment' => ['nullable', 'string', 'max:1000'],
            'proof_url' => array_merge(['nullable'], MediaUrlValidator::safeMediaUrlRule()),
            'current_zone' => ['nullable', 'string', 'max:255'],
        ]);

        $user = $request->user();

        $mission = DB::transaction(function () use ($user, $missionId, $validated) {
            $mission = Mission::with('serviceRequest')->whereKey($missionId)->lockForUpdate()->firstOrFail();

            $role = SpaMapper::frontendRole($user);
            $isProvider = $mission->provider_id === $user->id;
            $isClient = $mission->serviceRequest->user_id === $user->id;
            $isAdmin = $role === 'admin';
            abort_unless($isProvider || $isClient || $isAdmin, 403);

            if (in_array($mission->status, ['terminee', 'annulee'], true)) {
                abort(409, 'Cette mission est déjà clôturée.');
            }

            $stepStatus = $validated['step_status'];
            if ($stepStatus === 'confirmed' && !$isAdmin) {
                abort(422, 'La confirmation finale doit utiliser le code de remise à usage unique.');
            }
            if (in_array($stepStatus, ['in_progress', 'proof_submitted', 'en_route', 'delivered'], true)
                && !$isProvider
                && !$isAdmin
            ) {
                abort(403, 'Seul l’intervenant assigné peut déclarer cette étape.');
            }

            $statusMap = [
                'assigned' => ['status' => 'en_attente', 'progress' => 20],
                'in_progress' => ['status' => 'en_cours', 'progress' => 45],
                'proof_submitted' => ['status' => 'en_cours', 'progress' => 70],
                'en_route' => ['status' => 'en_route', 'progress' => 85],
                'delivered' => ['status' => 'attente_confirmation', 'progress' => 92],
                'confirmed' => ['status' => 'terminee', 'progress' => 100],
                'cancelled' => ['status' => 'annulee', 'progress' => 0],
            ];

            $target = $statusMap[$validated['step_status']];
            $steps = is_array($mission->steps_json) ? $mission->steps_json : [];
            $steps[] = [
                'id' => count($steps) + 1,
                'step_status' => $validated['step_status'],
                'comment' => $validated['comment'] ?? null,
                'proof_url' => $validated['proof_url'] ?? null,
                'proof_label' => !empty($validated['proof_url']) ? 'Preuve jointe' : null,
                'actor' => SpaMapper::publicUser($user),
                'created_at' => now()->toISOString(),
            ];

            $updates = [
                'status' => $target['status'],
                'progress_percent' => $target['progress'],
                'steps_json' => $steps,
            ];

            if (!empty($validated['current_zone'])) {
                $updates['current_zone'] = $validated['current_zone'];
            }
            if ($validated['step_status'] === 'in_progress' && !$mission->started_at) {
                $updates['started_at'] = now();
            }
            if (!empty($validated['proof_url'])) {
                $updates['proof_path'] = 'spa-proof';
                $updates['proof_original_name'] = 'preuve.jpg';
                $updates['proof_uploaded_at'] = now();
            }
            if ($validated['step_status'] === 'delivered') {
                $updates['completed_at'] = now();
                if (!$mission->delivery_code_preview) {
                    $code = (string) random_int(100000, 999999);
                    $updates['delivery_code_preview'] = $code;
                    $updates['handover_code_hash'] = Hash::make($code);
                    $updates['handover_code_expires_at'] = now()->addDays(7);
                }
            }

            $mission->update($updates);

            return $mission->fresh();
        });

        $recipientId = $mission->serviceRequest->user_id === $user->id
            ? $mission->provider_id
            : $mission->serviceRequest->user_id;

        $this->notifyUser(
            $recipientId,
            'Mise à jour mission',
            "Mission {$mission->reference} : étape « {$validated['step_status']} ».",
            'mission',
            "/missions/{$mission->id}"
        );

        return response()->json([
            'data' => SpaMapper::mission($mission, $user),
        ]);
    }

    public function confirmDelivery(Request $request, int $missionId, PaymentSimulator $simulator)
    {
        $validated = $request->validate([
            'delivery_code' => ['required', 'string', 'min:4', 'max:12'],
        ]);

        $user = $request->user();

        $result = DB::transaction(function () use ($user, $missionId, $validated, $simulator) {
            $mission = Mission::with('serviceRequest', 'payments')->whereKey($missionId)->lockForUpdate()->firstOrFail();

            $role = SpaMapper::frontendRole($user);
            $isParticipant = $mission->serviceRequest->user_id === $user->id
                || $mission->provider_id === $user->id
                || $role === 'admin';
            abort_unless($isParticipant, 403);

            if ($mission->handover_code_used_at !== null) {
                return ['error' => [409, 'Ce code de remise a déjà été utilisé.']];
            }
            if ($mission->handover_code_expires_at && $mission->handover_code_expires_at->isPast()) {
                return ['error' => [422, 'Ce code de remise a expiré.']];
            }
            if ($mission->handover_code_attempts >= 5) {
                return ['error' => [429, 'Trop de tentatives invalides. Contactez le support.']];
            }

            $codeOk = ($mission->handover_code_hash && Hash::check($validated['delivery_code'], $mission->handover_code_hash))
                || ($mission->delivery_code_preview && hash_equals($mission->delivery_code_preview, $validated['delivery_code']));

            if (!$codeOk) {
                $attempts = $mission->handover_code_attempts + 1;
                $mission->update(['handover_code_attempts' => $attempts]);
                return [
                    'error' => $attempts >= 5
                        ? [429, 'Trop de tentatives invalides. Code bloqué, contactez le support.']
                        : [422, 'Code de remise invalide.'],
                ];
            }

            $steps = is_array($mission->steps_json) ? $mission->steps_json : [];
            $steps[] = [
                'id' => count($steps) + 1,
                'step_status' => 'confirmed',
                'comment' => 'Remise confirmée par code unique à usage unique.',
                'proof_url' => null,
                'proof_label' => null,
                'actor' => SpaMapper::publicUser($user),
                'created_at' => now()->toISOString(),
            ];

            $mission->update([
                'status' => 'terminee',
                'progress_percent' => 100,
                'handover_code_used_at' => now(),
                'handover_code_hash' => null,
                'delivery_code_preview' => null,
                'steps_json' => $steps,
            ]);

            $mission->serviceRequest->update(['status' => 'terminee']);

            $releasedPaymentIds = [];
            foreach ($mission->payments as $payment) {
                if ($payment->status === Payment::STATUS_SEQUESTRE) {
                    $simulator->sendPayout($payment);
                    $releasedPaymentIds[] = $payment->id;
                }
            }

            return ['mission' => $mission->fresh(), 'released' => $releasedPaymentIds];
        });

        if (isset($result['error'])) {
            [$status, $message] = $result['error'];
            abort($status, $message);
        }

        $mission = $result['mission'];
        $releasedPaymentIds = $result['released'];

        foreach ($releasedPaymentIds as $releasedPaymentId) {
            $this->notifyAdminsForPayment(Payment::find($releasedPaymentId), 'payout_sent', $user->id);
        }

        if ($mission->serviceRequest?->user_id !== $user->id) {
            $this->notifyUser(
                $mission->serviceRequest?->user_id,
                'Remise confirmée',
                "La remise de la mission {$mission->reference} a été confirmée.",
                'mission',
                "/missions/{$mission->id}"
            );
        }
        if ($mission->provider_id !== $user->id) {
            $this->notifyUser(
                $mission->provider_id,
                'Remise confirmée',
                "Le client a confirmé la remise sur {$mission->reference}.",
                'mission',
                "/missions/{$mission->id}"
            );
        }

        return response()->json([
            'data' => SpaMapper::mission($mission, $user),
        ]);
    }

    public function validateMilestone(Request $request, int $missionId, int $milestoneId)
    {
        $validated = $request->validate([
            'action' => ['required', 'string', 'in:validate,correction,complete'],
        ]);

        $user = $request->user();
        $role = SpaMapper::frontendRole($user);
        $mission = Mission::with('serviceRequest')->findOrFail($missionId);

        if ($validated['action'] === 'complete') {
            abort_unless($mission->provider_id === $user->id || $role === 'admin', 403);
        } else {
            abort_unless($mission->serviceRequest->user_id === $user->id || $role === 'admin', 403);
        }

        $milestones = is_array($mission->milestones_json) ? $mission->milestones_json : [];
        foreach ($milestones as &$m) {
            if ((int) ($m['id'] ?? 0) === $milestoneId) {
                $m['status'] = match ($validated['action']) {
                    'complete' => 'completed',
                    'validate' => 'paid',
                    default => 'correction_requested',
                };
            }
        }
        unset($m);

        $mission->update(['milestones_json' => $milestones]);

        if ($validated['action'] === 'complete') {
            $this->notifyUser(
                $mission->serviceRequest->user_id,
                'Jalon terminé à valider',
                "L'intervenant a marqué le jalon #{$milestoneId} terminé sur {$mission->reference}.",
                'mission',
                "/missions/{$mission->id}"
            );
        } else {
            $isApproved = $validated['action'] === 'validate';
            $this->notifyUser(
                $mission->provider_id,
                $isApproved ? 'Jalon validé' : 'Correction demandée sur jalon',
                $isApproved
                    ? "Le client a validé le jalon #{$milestoneId} sur {$mission->reference}."
                    : "Le client demande une correction sur le jalon #{$milestoneId} ({$mission->reference}).",
                'mission',
                "/missions/{$mission->id}"
            );
        }

        return response()->json([
            'data' => SpaMapper::mission($mission->fresh(), $user),
        ]);
    }

    public function submitReview(Request $request, int $missionId)
    {
        $validated = $request->validate([
            'rating' => ['required', 'integer', 'min:1', 'max:5'],
            'comment' => ['nullable', 'string', 'max:1000'],
        ]);

        $user = $request->user();
        $mission = Mission::with('serviceRequest')->findOrFail($missionId);
        abort_unless($mission->serviceRequest->user_id === $user->id, 403);

        Review::updateOrCreate(
            ['mission_id' => $mission->id],
            [
                'client_id' => $user->id,
                'provider_id' => $mission->provider_id,
                'rating' => (int) $validated['rating'],
                'comment' => $validated['comment'] ?? null,
            ]
        );

        $this->notifyUser(
            $mission->provider_id,
            'Nouvel avis client',
            "Vous avez reçu une note de {$validated['rating']}/5 sur {$mission->reference}.",
            'mission',
            "/missions/{$mission->id}"
        );

        return response()->json([
            'data' => SpaMapper::mission($mission->fresh(), $user),
        ]);
    }

    // ==================== MESSAGERIE & APPELS ====================

    private function participantMission(Request $request, int $missionId): Mission
    {
        $mission = Mission::with('serviceRequest')->findOrFail($missionId);
        $user = $request->user();
        $role = SpaMapper::frontendRole($user);

        $ok = $mission->provider_id === $user->id
            || $mission->serviceRequest->user_id === $user->id
            || in_array($role, ['admin', 'responsable'], true);
        abort_unless($ok, 404);

        return $mission;
    }

    private function markIncomingMessagesRead(Mission $mission, \App\Models\User $user): void
    {
        $isParticipant = $mission->provider_id === $user->id
            || $mission->serviceRequest?->user_id === $user->id;
        if (!$isParticipant) {
            return;
        }

        $updated = $mission->messages()
            ->where('user_id', '!=', $user->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        if ($updated > 0) {
            try {
                MessagesRead::dispatch($mission->id, $user->id);
            } catch (\Throwable) {
                // Broadcast optionnel si Reverb indisponible en CLI/test
            }
        }
    }

    private function recordMessageBackup(
        Message $message,
        string $eventType,
        string $originalBody,
        ?string $rawBody,
        ?string $attachmentUrl,
        int $actorId
    ): void {
        MessageBackup::create([
            'message_id' => $message->id,
            'mission_id' => $message->mission_id,
            'sender_id' => $message->user_id,
            'actor_id' => $actorId,
            'event_type' => $eventType,
            'original_body' => $originalBody,
            'raw_body' => $rawBody,
            'attachment_url' => $attachmentUrl,
            'moderation_action' => $message->moderation_action ?: 'allowed',
            'created_at' => now(),
        ]);
    }

    public function indexMessages(Request $request, int $missionId)
    {
        $mission = $this->participantMission($request, $missionId);
        $this->markIncomingMessagesRead($mission, $request->user());
        $messages = $mission->messages()
            ->with('user.roles', 'user.providerProfile')
            ->orderBy('id')
            ->get()
            ->map(fn (Message $m) => SpaMapper::chatMessage($m));

        return response()->json(['data' => $messages]);
    }

    public function storeMessage(Request $request, int $missionId)
    {
        $validated = $request->validate([
            'body' => ['required', 'string', 'min:1', 'max:2000'],
            'attachment_url' => array_merge(['nullable'], MediaUrlValidator::safeMediaUrlRule()),
        ]);

        $user = $request->user();
        $mission = $this->participantMission($request, $missionId);
        $this->markIncomingMessagesRead($mission, $user);

        $scan = $this->scanContacts($user, ['body' => $validated['body']]);

        $detections = $scan['detections'] ?? [];
        $flatDetections = $detections === [] ? [] : array_merge(...array_values($detections));
        $score = (int) array_sum(array_column($flatDetections, 'score'));
        $isRestricted = (bool) ($scan['restricted'] ?? false);
        $moderated = $flatDetections !== [];

        $action = $isRestricted ? 'blocked' : ($moderated ? 'masked' : 'allowed');
        $filteredBody = $isRestricted
            ? '[Message bloqué : partage de contact interdit]'
            : ($scan['masked']['body'] ?? $validated['body']);

        $message = $mission->messages()->create([
            'user_id' => $user->id,
            'body' => $filteredBody,
            'attachment_url' => $validated['attachment_url'] ?? null,
            'moderation_action' => $action,
            'moderation_reason' => $moderated ? 'Coordonnées ou contournement détecté et masqué.' : null,
            'risk_score' => $score,
        ]);

        $this->recordMessageBackup(
            $message,
            'created',
            $filteredBody,
            $validated['body'],
            $message->attachment_url,
            $user->id
        );

        if ($moderated) {
            $this->recordContactFindings($user, 'message', $message->id, $detections, $mission->id);
            $firstType = $flatDetections[0]['type'] ?? 'telephone';
            $category = match ($firstType) {
                'email', 'lien', 'reseau_social' => 'email_link_social',
                'demande_contact' => 'manager_contact',
                'contournement' => 'bypass',
                default => 'phone',
            };
            Alert::where('user_id', $user->id)
                ->where('mission_id', $mission->id)
                ->latest('id')
                ->limit(1)
                ->update([
                    'category' => $category,
                    'excerpt' => Str::limit($validated['body'], 140),
                    'score' => max(40, $score),
                ]);
        }

        $message->load('user.roles', 'user.providerProfile');
        try {
            MessageSent::dispatch($message);
        } catch (\Throwable) {
            // Broadcast optionnel si Reverb indisponible en CLI/test
        }

        $recipientId = $mission->provider_id === $user->id
            ? $mission->serviceRequest->user_id
            : $mission->provider_id;

        $this->notifyUser(
            $recipientId,
            'Nouveau message',
            "{$user->name} : " . Str::limit($filteredBody, 60),
            'message',
            "/messages/{$mission->id}"
        );

        return response()->json([
            'data' => SpaMapper::chatMessage($message),
            'moderated' => $moderated,
        ], 201);
    }

    public function editMessage(Request $request, int $missionId, int $messageId)
    {
        $validated = $request->validate([
            'body' => ['required', 'string', 'min:1', 'max:2000'],
        ]);

        $user = $request->user();
        $mission = $this->participantMission($request, $missionId);
        $this->markIncomingMessagesRead($mission, $user);
        $message = $mission->messages()->whereKey($messageId)->firstOrFail();
        abort_unless($message->user_id === $user->id, 403);
        abort_if($message->deleted_at !== null, 409, 'Message déjà supprimé.');
        abort_if($message->moderation_action !== 'allowed', 403, 'Ce message modéré ne peut pas être modifié.');

        if (!MessageBackup::where('message_id', $message->id)->exists()) {
            $this->recordMessageBackup(
                $message,
                'created',
                $message->body,
                $message->body,
                $message->attachment_url,
                $message->user_id
            );
        }

        $scan = $this->scanContacts($user, ['body' => $validated['body']]);
        $detections = $scan['detections'] ?? [];
        $flatDetections = $detections === [] ? [] : array_merge(...array_values($detections));
        $newBody = $scan['masked']['body'] ?? $validated['body'];

        $message->update([
            'body' => $newBody,
            'moderation_action' => $flatDetections !== [] ? 'masked' : 'allowed',
            'moderation_reason' => $flatDetections !== [] ? 'Coordonnées détectées et masquées.' : null,
            'risk_score' => (int) array_sum(array_column($flatDetections, 'score')),
            'edited_at' => now(),
        ]);

        $this->recordMessageBackup(
            $message,
            'edited',
            $newBody,
            $validated['body'],
            $message->attachment_url,
            $user->id
        );

        $fresh = $message->fresh(['user.roles', 'user.providerProfile']);
        try {
            MessageSent::dispatch($fresh);
        } catch (\Throwable) {
        }

        return response()->json([
            'data' => SpaMapper::chatMessage($fresh),
        ]);
    }

    public function deleteMessage(Request $request, int $missionId, int $messageId)
    {
        $user = $request->user();
        $mission = $this->participantMission($request, $missionId);
        $this->markIncomingMessagesRead($mission, $user);
        $message = $mission->messages()->whereKey($messageId)->firstOrFail();
        $isAdmin = SpaMapper::frontendRole($user) === 'admin';
        abort_unless($message->user_id === $user->id || $isAdmin, 403);
        abort_if($message->moderation_action !== 'allowed' && !$isAdmin, 403, 'Ce message modéré ne peut pas être supprimé.');

        if ($message->deleted_at === null) {
            if (!MessageBackup::where('message_id', $message->id)->exists()) {
                $this->recordMessageBackup(
                    $message,
                    'created',
                    $message->body,
                    $message->body,
                    $message->attachment_url,
                    $message->user_id
                );
            }

            $this->recordMessageBackup(
                $message,
                'deleted',
                $message->body,
                $message->body,
                $message->attachment_url,
                $user->id
            );

            $message->update([
                'body' => 'Message supprimé',
                'attachment_url' => null,
                'deleted_at' => now(),
            ]);
        }

        $fresh = $message->fresh(['user.roles', 'user.providerProfile']);
        try {
            MessageSent::dispatch($fresh);
        } catch (\Throwable) {
        }

        return response()->json([
            'data' => SpaMapper::chatMessage($fresh),
        ]);
    }

    public function indexMessageBackups(Request $request, int $missionId)
    {
        $user = $request->user();
        $role = SpaMapper::frontendRole($user);
        $mission = Mission::with('serviceRequest')->findOrFail($missionId);

        $isAssignedProvider = $mission->provider_id === $user->id;
        $isModerator = in_array($role, ['admin', 'responsable'], true);
        abort_unless($isAssignedProvider || $isModerator, 403);

        $backups = MessageBackup::where('mission_id', $mission->id)
            ->with('mission', 'sender.roles', 'sender.providerProfile', 'actor')
            ->latest('id')
            ->get()
            ->map(fn (MessageBackup $b) => SpaMapper::messageBackup($b, $isModerator));

        return response()->json(['data' => $backups]);
    }

    public function callToken(Request $request, int $missionId)
    {
        $validated = $request->validate([
            'kind' => ['nullable', 'string', 'in:audio,video'],
        ]);

        $mission = $this->participantMission($request, $missionId);
        $user = $request->user();
        $isClient = $mission->serviceRequest->user_id === $user->id;
        $isProvider = $mission->provider_id === $user->id;
        abort_unless($isClient || $isProvider, 403);
        if (in_array($mission->status, ['terminee', 'annulee'], true)) {
            abort(409, 'Les appels ne sont plus disponibles sur une mission clôturée ou annulée.');
        }
        $room = "mission-{$mission->id}";
        $identity = "m{$mission->id}-" . ($isClient ? 'client' : 'provider');
        $displayName = $isClient ? 'Client' : 'Intervenant';

        try {
            $token = app(LiveKitTokenService::class)->createAccessToken($identity, $displayName, $room);
        } catch (RuntimeException) {
            if (app()->isProduction()) {
                return response()->json([
                    'message' => 'Le service d\'appel audio/vidéo est temporairement indisponible.',
                ], 503);
            }

            $token = 'mock-livekit-fallback-' . $mission->id;
        }

        return response()->json([
            'ws_url' => config('livekit.url', 'ws://localhost:7880'),
            'room_name' => $room,
            'token' => $token,
            'kind' => $validated['kind'] ?? 'audio',
        ]);
    }

    // ==================== PAIEMENTS ====================

    public function indexPayments(Request $request)
    {
        $user = $request->user();
        $role = SpaMapper::frontendRole($user);

        $query = Payment::with('mission.serviceRequest', 'payer', 'payee')->latest();

        if (!in_array($role, ['admin', 'responsable'], true)) {
            $query->where(fn ($q) => $q->where('payer_id', $user->id)->orWhere('payee_id', $user->id));
        }

        return response()->json([
            'data' => $query->get()->map(fn (Payment $p) => SpaMapper::payment($p)),
        ]);
    }

    public function initiatePayment(Request $request, int $paymentId, PaymentSimulator $simulator)
    {
        $validated = $request->validate([
            'method' => ['required', 'string', 'in:mobile_money,card'],
        ]);

        $user = $request->user();
        $payment = Payment::findOrFail($paymentId);
        abort_unless($payment->payer_id === $user->id || SpaMapper::frontendRole($user) === 'admin', 403);

        $payment->update(['method' => $validated['method']]);

        if ($payment->status === Payment::STATUS_INITIE) {
            $simulator->processFunding($payment);
        }

        $this->notifyUser(
            $payment->payee_id,
            'Fonds séquestrés',
            'Le paiement de la mission a été sécurisé en séquestre.',
            'payment',
            '/payments'
        );

        $freshPayment = $payment->fresh();
        $this->notifyAdminsForPayment($freshPayment, 'escrowed', $user->id);

        return response()->json([
            'data' => SpaMapper::payment($freshPayment),
        ]);
    }

    public function confirmRelease(
        Request $request,
        int $paymentId,
        PaymentStateMachine $stateMachine,
        PaymentSimulator $simulator
    ) {
        $validated = $request->validate([
            'otp' => ['required', 'string', 'min:4', 'max:12'],
        ]);

        $user = $request->user();
        $payment = Payment::with('mission')->findOrFail($paymentId);
        abort_unless($payment->payer_id === $user->id || SpaMapper::frontendRole($user) === 'admin', 403);

        $otp = trim($validated['otp']);
        $mission = $payment->mission;
        $isDevOtp = app()->environment('local', 'testing') && $otp === '123456';

        if ($mission && $mission->handover_code_used_at === null && ($mission->handover_code_hash || $mission->delivery_code_preview)) {
            $codeOk = ($mission->handover_code_hash && Hash::check($otp, $mission->handover_code_hash))
                || ($mission->delivery_code_preview && hash_equals($mission->delivery_code_preview, $otp))
                || $isDevOtp;
            if (!$codeOk) {
                abort(422, 'Code OTP de libération invalide.');
            }
        } elseif (!preg_match('/^[0-9]{4,12}$/', $otp)) {
            abort(422, 'Format de code OTP invalide.');
        }

        if ($payment->status === Payment::STATUS_SEQUESTRE) {
            $simulator->sendPayout($payment);
        } elseif ($payment->status === Payment::STATUS_VERSEMENT_ENVOYE) {
            $stateMachine->transition($payment, Payment::STATUS_ATTENTE_CONFIRMATION, 'awaiting_provider_confirmation', $user);
            $stateMachine->transition($payment, Payment::STATUS_CLOTURE, 'client_release_confirmed', $user);
        } elseif ($payment->status === Payment::STATUS_ATTENTE_CONFIRMATION) {
            $stateMachine->transition($payment, Payment::STATUS_CLOTURE, 'client_release_confirmed', $user);
        }

        $this->notifyUser(
            $payment->payee_id,
            'Versement envoyé',
            'Le client a validé la libération du paiement. Confirmez la réception.',
            'payment',
            '/payments'
        );

        $freshPayment = $payment->fresh();
        $this->notifyAdminsForPayment(
            $freshPayment,
            $freshPayment->status === Payment::STATUS_CLOTURE ? 'closed' : 'payout_sent',
            $user->id
        );

        return response()->json([
            'data' => SpaMapper::payment($freshPayment),
        ]);
    }

    public function confirmReceipt(Request $request, int $paymentId, PaymentStateMachine $stateMachine)
    {
        $user = $request->user();
        $payment = Payment::findOrFail($paymentId);
        abort_unless($payment->payee_id === $user->id || SpaMapper::frontendRole($user) === 'admin', 403);

        if ($payment->status === Payment::STATUS_VERSEMENT_ENVOYE) {
            $stateMachine->transition($payment, Payment::STATUS_ATTENTE_CONFIRMATION, 'awaiting_provider_confirmation', $user);
        }
        if ($payment->status === Payment::STATUS_ATTENTE_CONFIRMATION) {
            $stateMachine->transition($payment, Payment::STATUS_CLOTURE, 'provider_receipt_confirmed', $user);
        }

        $freshPayment = $payment->fresh();
        if ($freshPayment && $freshPayment->payer_id !== $user->id) {
            $this->notifyUser(
                $freshPayment->payer_id,
                'Paiement clôturé',
                "L'intervenant a confirmé la réception du versement.",
                'payment',
                '/payments'
            );
        }
        $this->notifyAdminsForPayment($freshPayment, 'closed', $user->id);

        return response()->json([
            'data' => SpaMapper::payment($freshPayment),
        ]);
    }

    private function notifyAdminsForPayment(?Payment $payment, string $stage, ?int $excludeUserId = null): void
    {
        if (!$payment) {
            return;
        }
        $payment->loadMissing('mission');
        $ref = $payment->mission?->reference ?: sprintf('RD-2026-%04d', $payment->mission?->service_request_id ?? $payment->mission_id);
        $amount = number_format((int) $payment->amount, 0, ',', ' ');
        $fee = number_format(SpaMapper::effectiveFeeXof($payment), 0, ',', ' ');

        [$title, $body] = match ($stage) {
            'escrowed' => [
                'Paiement sécurisé en séquestre',
                "{$ref} · {$amount} FCFA bloqués (frais {$fee} FCFA).",
            ],
            'payout_sent' => [
                'Versement envoyé à l’intervenant',
                "{$ref} · {$amount} FCFA envoyés.",
            ],
            default => [
                'Paiement clôturé',
                "{$ref} · {$amount} FCFA clôturés (commission {$fee} FCFA).",
            ],
        };

        app(StaffNotificationService::class)->notifyAdmins(
            $title,
            $body,
            'payment',
            '/admin/ledger',
            $excludeUserId
        );
    }
}
