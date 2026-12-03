<?php

declare(strict_types=1);

namespace App\Modules\Requests\Presentation\Controllers;

use App\Http\Controllers\Controller;
use App\Models\ServiceRequest;
use App\Models\User;
use App\Modules\Identity\Presentation\Resources\UserPublicResource;
use App\Modules\Moderation\Domain\ContactDetectorService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class RequestController extends Controller
{
    public function __construct(private readonly ContactDetectorService $detector)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = ServiceRequest::with(['client', 'offers.intervenant', 'mission'])
            ->orderByDesc('id');

        if ($type = $request->query('type')) {
            $query->where('type', $type);
        }
        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        $viewer = $request->user();
        $items = $query->paginate(20);

        return response()->json([
            'data' => collect($items->items())->map(fn (ServiceRequest $sr) => $this->serializeRequest($sr, $viewer))->values(),
            'meta' => [
                'current_page' => $items->currentPage(),
                'total' => $items->total(),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'type' => ['required', Rule::in(['course', 'service', 'maison', 'construction'])],
            'title' => ['required', 'string', 'min:3', 'max:160'],
            'description' => ['required', 'string', 'min:5'],
            'public_zone' => ['required', 'string', 'min:2', 'max:120'],
            'private_location' => ['nullable', 'string', 'max:500'],
            'budget_max_xof' => ['required', 'integer', 'min:500'],
            'deadline_at' => ['required', 'date'],
            'details' => ['required', 'array'],
        ]);

        $user = $request->user();
        $check = $this->detector->inspect($validated['description'], $user->id, 'request');

        $nextNumber = (ServiceRequest::max('id') ?? 0) + 1;
        $reference = sprintf('RD-%s-%04d', now()->format('Y'), $nextNumber);

        $created = ServiceRequest::create([
            'reference' => $reference,
            'client_id' => $user->id,
            'type' => $validated['type'],
            'title' => $validated['title'],
            'description' => $check['filtered'],
            'public_zone' => $validated['public_zone'],
            'private_location' => $validated['private_location'] ?? null,
            'budget_max_xof' => $validated['budget_max_xof'],
            'deadline_at' => $validated['deadline_at'],
            'details' => $validated['details'],
            'status' => 'published',
        ]);

        $created->load(['client', 'offers.intervenant', 'mission']);

        return response()->json([
            'data' => $this->serializeRequest($created, $user),
            'moderation_warning' => $check['warning'],
        ], 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $sr = ServiceRequest::with(['client', 'offers.intervenant', 'mission'])->findOrFail($id);

        return response()->json([
            'data' => $this->serializeRequest($sr, $request->user()),
        ]);
    }

    /**
     * Sérialise une demande en masquant `private_location` sauf pour le client, l'intervenant choisi ou le staff.
     *
     * @return array<string, mixed>
     */
    private function serializeRequest(ServiceRequest $sr, User $viewer): array
    {
        $isAssignedIntervenant = $sr->mission && $sr->mission->intervenant_id === $viewer->id;
        $canSeePrivate = $sr->client_id === $viewer->id || $isAssignedIntervenant || $viewer->isStaff();
        $feeXof = max(500, (int) round($sr->budget_max_xof * 0.05));

        return [
            'id' => $sr->id,
            'reference' => $sr->reference,
            'type' => $sr->type,
            'title' => $sr->title,
            'description' => $sr->description,
            'public_zone' => $sr->public_zone,
            'private_location' => $canSeePrivate ? $sr->private_location : null,
            'budget_max_xof' => $sr->budget_max_xof,
            'estimated_fee_xof' => $feeXof,
            'deadline_at' => $sr->deadline_at?->toIso8601String(),
            'details' => $sr->details,
            'status' => $sr->status,
            'client' => new UserPublicResource($sr->client),
            'offers' => $sr->offers->map(fn ($o) => [
                'id' => $o->id,
                'request_id' => $o->request_id,
                'amount_xof' => $o->amount_xof,
                'estimated_delay_hours' => $o->estimated_delay_hours,
                'proposal_note' => $o->proposal_note,
                'status' => $o->status,
                'intervenant' => new UserPublicResource($o->intervenant),
            ])->values(),
        ];
    }
}
