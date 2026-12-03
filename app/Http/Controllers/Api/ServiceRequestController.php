<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ServiceRequest;
use Illuminate\Http\Request;

class ServiceRequestController extends Controller
{

    public function destroy(Request $request, int $id)
{
    $serviceRequest = $request->user()
        ->serviceRequests()
        ->findOrFail($id);

    $serviceRequest->delete();

    return response()->json([
        'message' => 'Demande supprimée avec succès.',
    ]);
}
    public function update(Request $request, int $id)
{
    $serviceRequest = $request->user()
        ->serviceRequests()
        ->findOrFail($id);

    $validated = $request->validate([
        'title' => ['sometimes', 'required', 'string', 'max:255'],
        'description' => ['sometimes', 'required', 'string'],
    ]);

    $serviceRequest->update($validated);

    return response()->json([
        'message' => 'Demande modifiée avec succès.',
        'data' => $serviceRequest,
    ]);
}

    public function show(Request $request, int $id)
{
    $serviceRequest = $request->user()
        ->serviceRequests()
        ->findOrFail($id);

    return response()->json([
        'message' => 'Détails de la demande.',
        'data' => $serviceRequest,
    ]);
}
    public function store(Request $request)
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'description' => ['required', 'string'],
        ]);

        $serviceRequest = $request->user()
            ->serviceRequests()
            ->create($validated);

        return response()->json([
            'message' => 'Demande créée avec succès.',
            'data' => $serviceRequest,
        ], 201);
    }

    public function index(Request $request)
    {
        $requests = $request->user()
            ->serviceRequests()
            ->latest()
            ->get();

        return response()->json([
            'message' => 'Liste de vos demandes.',
            'data' => $requests,
        ]);
    }
}