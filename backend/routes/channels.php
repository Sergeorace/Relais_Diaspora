<?php

use App\Models\Mission;
use Illuminate\Support\Facades\Broadcast;

/*
|--------------------------------------------------------------------------
| Canaux de broadcast
|--------------------------------------------------------------------------
|
| Le chat est privé : seuls le client propriétaire de la demande et le
| prestataire assigné à la mission peuvent s'abonner au canal.
|
*/

Broadcast::channel('App.Models.User.{id}', function ($user, $id) {
    return (string) $user->id === (string) $id;
});

Broadcast::channel('mission.{id}', function ($user, string $id) {
    $mission = Mission::with('serviceRequest')->find((int) $id);

    if (!$mission) {
        return false;
    }

    $role = \App\Support\SpaMapper::frontendRole($user);

    return $mission->provider_id === $user->id
        || $mission->serviceRequest?->user_id === $user->id
        || in_array($role, ['admin', 'responsable'], true);
});

// Endpoint d'authentification broadcasting pour les clients API (Sanctum).
Broadcast::routes(['prefix' => 'api', 'middleware' => ['auth:sanctum']]);
