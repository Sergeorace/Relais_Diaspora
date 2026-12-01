<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('missions.{missionId}', function ($user, int $missionId): bool {
    return \App\Modules\Requests\Infrastructure\Models\Mission::where('id', $missionId)
        ->where(function ($query) use ($user): void {
            $query->where('client_id', $user->id)
                ->orWhere('intervenant_id', $user->id);
        })
        ->exists() || $user->isStaff();
});
