<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PushSubscription;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PushSubscriptionController extends Controller
{
    /**
     * Enregistrer (ou mettre à jour) un abonnement Web Push.
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'endpoint' => ['required', 'url', 'max:500'],
            'keys.p256dh' => ['required', 'string', 'max:255'],
            'keys.auth' => ['required', 'string', 'max:255'],
            'content_encoding' => ['nullable', 'string', 'in:aes128gcm,aesgcm'],
        ]);

        $subscription = DB::transaction(function () use ($request, $validated) {
            return PushSubscription::updateOrCreate(
                ['endpoint' => $validated['endpoint']],
                [
                    'user_id' => $request->user()->id,
                    'p256dh' => $validated['keys']['p256dh'],
                    'auth' => $validated['keys']['auth'],
                    'content_encoding' => $validated['content_encoding'] ?? 'aes128gcm',
                    'user_agent' => $request->userAgent(),
                ]
            );
        });

        return response()->json([
            'message' => 'Abonnement enregistré.',
            'data' => $subscription,
        ], 201);
    }

    /**
     * Lister les abonnements de l'utilisateur connecté.
     */
    public function index(Request $request)
    {
        $subscriptions = $request->user()
            ->pushSubscriptions()
            ->latest()
            ->get(['id', 'endpoint', 'content_encoding', 'created_at']);

        return response()->json([
            'message' => 'Vos abonnements push.',
            'data' => $subscriptions,
        ]);
    }

    /**
     * Supprimer un abonnement (propriétaire uniquement).
     */
    public function destroy(Request $request, int $id)
    {
        $subscription = $request->user()
            ->pushSubscriptions()
            ->whereKey($id)
            ->firstOrFail();

        $subscription->delete();

        return response()->json([
            'message' => 'Abonnement supprimé.',
        ]);
    }
}
