<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Api\Concerns\GuardsContacts;
use App\Http\Controllers\Controller;
use App\Models\ServiceRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

class ServiceRequestController extends Controller
{
    use GuardsContacts;

    /**
     * Champs propres à chaque type de demande.
     */
    private const TYPE_FIELDS = [
        ServiceRequest::TYPE_COURSE => [
            'budget_plafond',
            'course_location',
            'course_deadline',
            'items',
        ],
        ServiceRequest::TYPE_SERVICE => [
            'service_category',
            'service_appointment',
        ],
        ServiceRequest::TYPE_MAISON => [
            'house_address',
            'house_period_start',
            'house_period_end',
        ],
        ServiceRequest::TYPE_CONSTRUCTION => [
            'construction_location',
        ],
    ];

    /**
     * Règles de validation des champs spécifiques à un type.
     */
    private function typeRules(string $type, bool $required): array
    {
        $presence = $required ? 'required' : 'sometimes';

        if ($type === ServiceRequest::TYPE_COURSE) {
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

        if ($type === ServiceRequest::TYPE_SERVICE) {
            return [
                'service_category' => [$presence, 'string', 'max:100'],
                'service_appointment' => [$presence, 'date', 'after_or_equal:today'],
            ];
        }

        if ($type === ServiceRequest::TYPE_MAISON) {
            return [
                'house_address' => [$presence, 'string', 'max:255'],
                'house_period_start' => [$presence, 'date'],
                'house_period_end' => [$presence, 'date'],
            ];
        }

        if ($type === ServiceRequest::TYPE_CONSTRUCTION) {
            return [
                'construction_location' => [$presence, 'string', 'max:255'],
            ];
        }

        return [];
    }

    /**
     * Vérifier la cohérence de la période de gardiennage.
     */
    private function housePeriodIsValid(?string $start, ?string $end): bool
    {
        if (!$start || !$end) {
            return true;
        }

        return strtotime($end) > strtotime($start);
    }

    /**
     * Champs spécifiques aux autres types : interdits pour ce type.
     */
    private function prohibitedRulesFor(string $type): array
    {
        $all = array_merge(...array_values(self::TYPE_FIELDS));

        $foreign = array_diff($all, self::TYPE_FIELDS[$type] ?? []);

        return array_fill_keys($foreign, ['prohibited']);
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
     * Champs texte saisis par l'utilisateur, y compris les articles.
     */
    private function contactFields(array $validated): array
    {
        $fields = [];

        foreach (['title', 'description'] as $key) {
            if (isset($validated[$key]) && is_string($validated[$key])) {
                $fields[$key] = $validated[$key];
            }
        }

        foreach (($validated['items'] ?? []) as $index => $item) {
            if (isset($item['name'])) {
                $fields["items.$index.name"] = $item['name'];
            }

            if (!empty($item['details'])) {
                $fields["items.$index.details"] = $item['details'];
            }
        }

        return $fields;
    }

    /**
     * Appliquer les masquages issus de la détection de contacts.
     */
    private function applyMaskedFields(array &$validated, array $masked): void
    {
        foreach ($masked as $key => $value) {
            Arr::set($validated, $key, $value);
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

        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'description' => ['sometimes', 'required', 'string'],
        ] + $this->typeRules($serviceRequest->type, false)
            + $this->prohibitedRulesFor($serviceRequest->type));

        $scan = $this->scanContacts(
            $request->user(),
            $this->contactFields($validated)
        );

        if ($scan['restricted']) {
            return $this->contactRestrictionResponse(
                $request->user(),
                'request',
                $serviceRequest->id
            );
        }

        $this->applyMaskedFields($validated, $scan['masked']);

        if ($serviceRequest->isMaison()) {
            $start = $validated['house_period_start']
                ?? $serviceRequest->house_period_start?->toDateString();
            $end = $validated['house_period_end']
                ?? $serviceRequest->house_period_end?->toDateString();

            if (!$this->housePeriodIsValid($start, $end)) {
                return response()->json([
                    'message' => 'La date de fin de période doit être postérieure à la date de début.',
                    'errors' => ['house_period_end' => ['Date de fin invalide.']],
                ], 422);
            }
        }

        DB::transaction(function () use ($serviceRequest, $validated) {
            $items = $validated['items'] ?? null;
            unset($validated['items']);

            $serviceRequest->update($validated);

            if ($items !== null) {
                $this->syncItems($serviceRequest, $items);
            }
        });

        $this->recordContactFindings(
            $request->user(),
            'request',
            $serviceRequest->id,
            $scan['detections']
        );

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
        $type = $request->input('type');

        $validated = $request->validate([
            'type' => ['required', 'string', 'in:'.implode(',', ServiceRequest::TYPES)],
            'title' => ['required', 'string', 'max:255'],
            'description' => ['required', 'string'],
        ] + $this->typeRules(
            is_string($type) ? $type : '',
            true
        ) + $this->prohibitedRulesFor(
            is_string($type) ? $type : ''
        ));

        $scan = $this->scanContacts(
            $request->user(),
            $this->contactFields($validated)
        );

        if ($scan['restricted']) {
            return $this->contactRestrictionResponse(
                $request->user(),
                'request'
            );
        }

        $this->applyMaskedFields($validated, $scan['masked']);

        if (
            $type === ServiceRequest::TYPE_MAISON &&
            !$this->housePeriodIsValid(
                $validated['house_period_start'] ?? null,
                $validated['house_period_end'] ?? null
            )
        ) {
            return response()->json([
                'message' => 'La date de fin de période doit être postérieure à la date de début.',
                'errors' => ['house_period_end' => ['Date de fin invalide.']],
            ], 422);
        }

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

        $this->recordContactFindings(
            $request->user(),
            'request',
            $serviceRequest->id,
            $scan['detections']
        );

        return response()->json([
            'message' => 'Demande créée avec succès.',
            'data' => $serviceRequest->load('items'),
        ], 201);
    }

    /**
     * Lister les demandes ouvertes, pour permettre aux prestataires
     * de candidater. L'adresse des maisons n'y figure jamais.
     */
    public function open(Request $request)
    {
        $query = ServiceRequest::with('items')
            ->where('status', 'ouverte')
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
            'message' => 'Demandes ouvertes.',
            'data' => $query->get(),
        ]);
    }

    /**
     * Révéler l'adresse d'une maison : uniquement au client
     * propriétaire ou au prestataire déjà choisi (mission créée).
     */
    public function address(Request $request, int $id)
    {
        $serviceRequest = ServiceRequest::findOrFail($id);

        abort_unless($serviceRequest->isMaison(), 404);

        $user = $request->user();

        $isOwner = $serviceRequest->user_id === $user->id;

        $isAssignedProvider = $serviceRequest->missions()
            ->where('provider_id', $user->id)
            ->exists();

        abort_unless($isOwner || $isAssignedProvider, 404);

        abort_unless($serviceRequest->house_address, 404);

        return response()->json([
            'message' => 'Adresse de la maison.',
            'data' => [
                'address' => $serviceRequest->house_address,
            ],
        ]);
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
