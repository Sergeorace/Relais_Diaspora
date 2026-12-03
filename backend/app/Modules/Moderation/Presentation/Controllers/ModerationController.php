<?php

declare(strict_types=1);

namespace App\Modules\Moderation\Presentation\Controllers;

use App\Http\Controllers\Controller;
use App\Models\ContactDetection;
use App\Models\Dispute;
use App\Models\PaymentLedgerEntry;
use App\Models\PushSubscription;
use App\Models\User;
use App\Modules\Identity\Presentation\Resources\UserPublicResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ModerationController extends Controller
{
    public function dashboard(Request $request): JsonResponse
    {
        if (! $request->user()->isStaff()) {
            return response()->json(['message' => 'Accès réservé au responsable ou administrateur.'], 403);
        }

        return response()->json([
            'pending_intervenants' => UserPublicResource::collection(
                User::where('role', 'intervenant')->where('verification_status', 'pending')->get()
            ),
            'open_alerts' => ContactDetection::with('user')->where('alert_status', 'open')->orderByDesc('id')->get(),
            'open_disputes' => Dispute::with(['payment', 'opener'])->where('status', 'open')->orderByDesc('id')->get(),
            'metrics' => [
                'total_users' => User::count(),
                'restricted_users' => User::where('is_restricted', true)->count(),
                'open_alerts_count' => ContactDetection::where('alert_status', 'open')->count(),
                'open_disputes_count' => Dispute::where('status', 'open')->count(),
            ],
        ]);
    }

    public function verifyIntervenant(Request $request, int $id): JsonResponse
    {
        if (! $request->user()->isStaff()) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }

        $validated = $request->validate([
            'status' => ['required', Rule::in(['approved', 'rejected', 'restricted'])],
        ]);

        $target = User::findOrFail($id);
        $target->update([
            'verification_status' => $validated['status'],
            'is_restricted' => $validated['status'] === 'restricted',
        ]);

        return response()->json([
            'message' => 'Statut intervenant mis à jour.',
            'user' => new UserPublicResource($target),
        ]);
    }

    public function resolveDispute(Request $request, int $id): JsonResponse
    {
        if (! $request->user()->isStaff()) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }

        $dispute = Dispute::with('payment')->findOrFail($id);
        if ($dispute->status === 'resolved') {
            return response()->json(['message' => 'Litige déjà résolu.', 'data' => $dispute], 200);
        }

        $validated = $request->validate([
            'decision' => ['required', Rule::in(['release_to_intervenant', 'refund_to_client'])],
            'decision_note' => ['nullable', 'string', 'max:1000'],
        ]);

        $user = $request->user();
        DB::transaction(function () use ($dispute, $validated, $user): void {
            $nextPaymentState = $validated['decision'] === 'release_to_intervenant' ? 'closed' : 'refunded';
            $payment = $dispute->payment;
            $from = $payment->state;

            $payment->update([
                'state' => $nextPaymentState,
                'closed_at' => $nextPaymentState === 'closed' ? now() : null,
            ]);

            PaymentLedgerEntry::create([
                'payment_id' => $payment->id,
                'from_state' => $from,
                'to_state' => $nextPaymentState,
                'event_type' => 'dispute_resolved',
                'amount_xof' => $payment->amount_xof,
                'payload_hash' => hash('sha256', "resolve_{$dispute->id}_{$nextPaymentState}"),
            ]);

            $dispute->update([
                'status' => 'resolved',
                'decision' => $validated['decision'],
                'decided_by' => $user->id,
                'decision_note' => $validated['decision_note'] ?? null,
                'resolved_at' => now(),
            ]);
        });

        return response()->json([
            'message' => 'Litige arbitré avec succès.',
            'data' => $dispute->fresh('payment'),
        ]);
    }

    public function subscribePush(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'endpoint' => ['required', 'string', 'max:1000'],
            'public_key' => ['nullable', 'string', 'max:255'],
            'auth_token' => ['nullable', 'string', 'max:255'],
        ]);

        $sub = PushSubscription::updateOrCreate(
            ['user_id' => $request->user()->id, 'endpoint' => $validated['endpoint']],
            ['public_key' => $validated['public_key'] ?? null, 'auth_token' => $validated['auth_token'] ?? null]
        );

        return response()->json(['data' => $sub], 201);
    }
}
