<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ServiceRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ServiceRequestController extends Controller
{
    /**
     * Règles de validation communes aux champs d'une course.
     */
    private function courseRules(bool $required): array
    {
        $presence = $required ? 'required' : 'sometimes';

        return [
            'budget_plafond' => [$presence, 'integer', 'min:1'],
            'course_location' => [$presence, 'string', 'max:255'],
            'course_deadline' => [$presence, 'date', 'after_or_equal:today'],
            'items' => [$presence, 'array', 'min:1', 'max:50'],
            'items.*.name' => ['required', 'string', 'max:255'],
            'items.*.quantity' => ['nullable', 'integer', 'min:1', 'max:10000'],
            'items.*.details' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /**
     * Synchroniser les articles d'une demande de type course.
     */
    private function syncItems(ServiceRequest $serviceRequest, array $items): void
    {
        $serviceRequest->items()->delete();

        foreach ($items as $item) {
            $serviceRequest->items()->create([
                'name' => $item['name'],
                'quantity' => $item['quantity'] ?? 1,
                'details' => $item['details'] ?? null,
            ]);
        }
    }

    /**
     * Supprimer une demande.
     */
    public function destroy(Request $request, int $id)
    {
        $serviceRequest = $request->user()
            ->serviceRequests()
            ->withCount(['offers', 'missions'])
            ->findOrFail($id);

        if (
            $serviceRequest->offers_count > 0 ||
            $serviceRequest->missions_count > 0
        ) {
            return response()->json([
                'message' => 'Impossible de supprimer une demande ayant déjà reçu des offres ou possédant une mission.',
            ], 409);
        }

        $serviceRequest->delete();

        return response()->json([
            'message' => 'Demande supprimée avec succès.',
        ]);
    }

    /**
     * Modifier une demande.
     */
    public function update(Request $request, int $id)
    {
        $serviceRequest = $request->user()
            ->serviceRequests()
            ->withCount(['missions'])
            ->findOrFail($id);

        $hasAcceptedOffer = $serviceRequest->offers()
            ->where('status', 'acceptee')
            ->exists();

        if ($hasAcceptedOffer || $serviceRequest->missions_count > 0) {
            return response()->json([
                'message' => 'Cette demande ne peut plus être modifiée car une offre a été acceptée ou une mission a été créée.',
            ], 409);
        }

        if ($serviceRequest->status !== 'ouverte') {
            return response()->json([
                'message' => 'Seules les demandes ouvertes peuvent être modifiées.',
            ], 409);
        }

        $rules = [
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'description' => ['sometimes', 'required', 'string'],
        ];

        if ($serviceRequest->isCourse()) {
            $rules += $this->courseRules(false);
        } else {
            $rules += [
                'budget_plafond' => ['prohibited'],
                'course_location' => ['prohibited'],
                'course_deadline' => ['prohibited'],
                'items' => ['prohibited'],
            ];
        }

        $validated = $request->validate($rules);

        DB::transaction(function () use ($serviceRequest, $validated) {
            $items = $validated['items'] ?? null;
            unset($validated['items']);

            $serviceRequest->update($validated);

            if ($items !== null) {
                $this->syncItems($serviceRequest, $items);
            }
        });

        return response()->json([
            'message' => 'Demande modifiée avec succès.',
            'data' => $serviceRequest->load('items'),
        ]);
    }

    /**
     * Consulter une demande précise.
     */
    public function show(Request $request, int $id)
    {
        $serviceRequest = $request->user()
            ->serviceRequests()
            ->with('items')
            ->findOrFail($id);

        return response()->json([
            'message' => 'Détails de la demande.',
            'data' => $serviceRequest,
        ]);
    }

    /**
     * Créer une demande.
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'type' => ['required', 'string', 'in:'.implode(',', ServiceRequest::TYPES)],
            'title' => ['required', 'string', 'max:255'],
            'description' => ['required', 'string'],
        ] + ($request->input('type') === ServiceRequest::TYPE_COURSE
            ? $this->courseRules(true)
            : [
                'budget_plafond' => ['prohibited'],
                'course_location' => ['prohibited'],
                'course_deadline' => ['prohibited'],
                'items' => ['prohibited'],
            ]));

        $serviceRequest = DB::transaction(function () use ($request, $validated) {
            $items = $validated['items'] ?? null;
            unset($validated['items']);

            $serviceRequest = $request->user()
                ->serviceRequests()
                ->create($validated);

            if ($items !== null) {
                $this->syncItems($serviceRequest, $items);
            }

            return $serviceRequest;
        });

        return response()->json([
            'message' => 'Demande créée avec succès.',
            'data' => $serviceRequest->load('items'),
        ], 201);
    }

    /**
     * Lister les demandes de l'utilisateur connecté.
     */
    public function index(Request $request)
    {
        $query = $request->user()
            ->serviceRequests()
            ->with('items')
            ->latest();

        $type = $request->query('type');

        if ($type !== null) {
            abort_unless(
                in_array($type, ServiceRequest::TYPES, true),
                422,
                'Type de demande invalide.'
            );

            $query->where('type', $type);
        }

        return response()->json([
            'message' => 'Liste de vos demandes.',
            'data' => $query->get(),
        ]);
    }
}
