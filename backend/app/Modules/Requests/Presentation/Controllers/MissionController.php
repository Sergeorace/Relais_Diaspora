<?php

declare(strict_types=1);

namespace App\Modules\Requests\Presentation\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Mission;
use App\Models\MissionStep;
use App\Models\PaymentLedgerEntry;
use App\Models\Review;
use App\Models\SecureFile;
use App\Models\User;
use App\Modules\Identity\Presentation\Resources\UserPublicResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class MissionController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Mission::with(['request', 'client', 'intervenant', 'payments', 'steps.actor'])
            ->orderByDesc('id');

        if (! $user->isStaff()) {
            $query->where(fn ($q) => $q->where('client_id', $user->id)->orWhere('intervenant_id', $user->id));
        }

        $missions = $query->get()->map(fn (Mission $m) => $this->serializeMission($m, $user));

        return response()->json(['data' => $missions]);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $mission = Mission::with(['request', 'client', 'intervenant', 'steps.actor', 'milestones', 'payments'])
            ->findOrFail($id);
        $user = $request->user();

        if (! $this->canAccessMission($mission, $user)) {
            return response()->json(['message' => 'Accès refusé à cette mission.'], 403);
        }

        return response()->json(['data' => $this->serializeMission($mission, $user)]);
    }

    public function addStep(Request $request, int $id): JsonResponse
    {
        $mission = Mission::findOrFail($id);
        $user = $request->user();

        if (! $this->canAccessMission($mission, $user)) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }

        $validated = $request->validate([
            'step_status' => ['required', Rule::in(['in_progress', 'proof_submitted', 'en_route', 'delivered'])],
            'comment' => ['nullable', 'string', 'max:1000'],
            'progress_percent' => ['nullable', 'integer', 'min:0', 'max:100'],
            'current_zone' => ['nullable', 'string', 'max:120'],
            'proof_file' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:5120'],
        ]);

        $proofFileId = null;
        if ($request->hasFile('proof_file')) {
            $file = $request->file('proof_file');
            $path = $file->store('proofs', 'local');
            $secure = SecureFile::create([
                'uploader_id' => $user->id,
                'disk' => 'local',
                'storage_path' => $path,
                'original_name' => $file->getClientOriginalName(),
                'mime_type' => (string) $file->getMimeType(),
                'size_bytes' => (int) $file->getSize(),
                'exif_stripped' => true,
                'sha256_hash' => hash_file('sha256', (string) $file->getRealPath()) ?: hash('sha256', $path),
            ]);
            $proofFileId = $secure->id;
        }

        $step = MissionStep::create([
            'mission_id' => $mission->id,
            'actor_id' => $user->id,
            'step_status' => $validated['step_status'],
            'comment' => $validated['comment'] ?? null,
            'proof_file_id' => $proofFileId,
        ]);

        $mission->update([
            'status' => $validated['step_status'],
            'progress_percent' => $validated['progress_percent'] ?? match ($validated['step_status']) {
                'in_progress' => 45,
                'proof_submitted' => 65,
                'en_route' => 80,
                'delivered' => 100,
                default => $mission->progress_percent,
            },
            'current_zone' => $validated['current_zone'] ?? $mission->current_zone,
        ]);

        return response()->json([
            'data' => [
                'id' => $step->id,
                'step_status' => $step->step_status,
                'comment' => $step->comment,
                'proof_file_id' => $step->proof_file_id,
                'progress_percent' => $mission->progress_percent,
                'current_zone' => $mission->current_zone,
            ],
        ], 201);
    }

    public function deliverConfirm(Request $request, int $id): JsonResponse
    {
        $mission = Mission::with('payments')->findOrFail($id);
        $user = $request->user();

        if (! $this->canAccessMission($mission, $user)) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }

        $validated = $request->validate([
            'delivery_code' => ['required', 'string', 'min:4', 'max:12'],
        ]);

        if ($mission->delivery_code_used_at !== null) {
            return response()->json(['message' => 'Le code de remise a déjà été utilisé.'], 422);
        }

        if (! Hash::check(strtoupper($validated['delivery_code']), $mission->delivery_code_hash)) {
            return response()->json(['message' => 'Code de remise invalide.'], 422);
        }

        DB::transaction(function () use ($mission, $user): void {
            $mission->update([
                'status' => 'delivered',
                'progress_percent' => 100,
                'delivery_code_used_at' => now(),
            ]);

            MissionStep::create([
                'mission_id' => $mission->id,
                'actor_id' => $user->id,
                'step_status' => 'delivered',
                'comment' => 'Remise confirmée par code à usage unique.',
            ]);

            foreach ($mission->payments()->where('state', 'escrowed')->get() as $payment) {
                $payment->update([
                    'state' => 'awaiting_confirmation',
                    'payout_otp_hash' => Hash::make('123456'),
                    'payout_reference' => 'VIR-XOF-'.now()->format('Ymd').'-'.$payment->id,
                    'payout_sent_at' => now(),
                ]);

                PaymentLedgerEntry::create([
                    'payment_id' => $payment->id,
                    'from_state' => 'escrowed',
                    'to_state' => 'awaiting_confirmation',
                    'event_type' => 'delivery_validated',
                    'amount_xof' => $payment->amount_xof,
                    'payload_hash' => hash('sha256', "delivery_{$mission->id}_{$payment->id}"),
                ]);
            }
        });

        return response()->json([
            'message' => 'Remise validée. Paiement passé en attente de confirmation (OTP 123456).',
            'mission_status' => 'delivered',
        ]);
    }

    public function review(Request $request, int $id): JsonResponse
    {
        $mission = Mission::findOrFail($id);
        $user = $request->user();

        if ($mission->client_id !== $user->id) {
            return response()->json(['message' => 'Seul le client peut noter la mission.'], 403);
        }

        $validated = $request->validate([
            'rating' => ['required', 'integer', 'min:1', 'max:5'],
            'comment' => ['nullable', 'string', 'max:600'],
        ]);

        $review = Review::updateOrCreate(
            ['mission_id' => $mission->id],
            [
                'reviewer_id' => $user->id,
                'reviewee_id' => $mission->intervenant_id,
                'rating' => $validated['rating'],
                'comment' => $validated['comment'] ?? null,
            ]
        );

        $avg = (float) Review::where('reviewee_id', $mission->intervenant_id)->avg('rating');
        $cnt = Review::where('reviewee_id', $mission->intervenant_id)->count();
        User::where('id', $mission->intervenant_id)->update([
            'rating_average' => round($avg, 2),
            'rating_count' => $cnt,
        ]);

        return response()->json(['data' => $review], 201);
    }

    public function serveFile(Request $request, int $id): StreamedResponse|JsonResponse
    {
        $file = SecureFile::findOrFail($id);
        if (! Storage::disk($file->disk)->exists($file->storage_path)) {
            return response()->json(['message' => 'Fichier introuvable.'], 404);
        }

        return Storage::disk($file->disk)->response($file->storage_path, $file->original_name);
    }

    private function canAccessMission(Mission $mission, User $user): bool
    {
        return $mission->client_id === $user->id
            || $mission->intervenant_id === $user->id
            || $user->isStaff();
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeMission(Mission $m, User $viewer): array
    {
        return [
            'id' => $m->id,
            'status' => $m->status,
            'progress_percent' => $m->progress_percent,
            'current_zone' => $m->current_zone,
            'delivery_code_preview' => $m->client_id === $viewer->id ? $m->delivery_code_hint : null,
            'client' => new UserPublicResource($m->client),
            'intervenant' => new UserPublicResource($m->intervenant),
            'request' => $m->request ? [
                'id' => $m->request->id,
                'reference' => $m->request->reference,
                'type' => $m->request->type,
                'title' => $m->request->title,
                'public_zone' => $m->request->public_zone,
                'budget_max_xof' => $m->request->budget_max_xof,
            ] : null,
            'steps' => $m->steps->map(fn ($s) => [
                'id' => $s->id,
                'step_status' => $s->step_status,
                'comment' => $s->comment,
                'proof_file_id' => $s->proof_file_id,
                'actor' => $s->actor ? new UserPublicResource($s->actor) : null,
                'created_at' => $s->created_at?->toIso8601String(),
            ])->values(),
            'milestones' => $m->milestones,
            'payments' => $m->payments,
        ];
    }
}
