<?php

namespace App\Services;

use App\Models\AppNotification;
use App\Models\User;
use Illuminate\Support\Facades\Schema;

/**
 * Diffuse des notifications applicatives aux comptes administrateur
 * et responsable pour les événements nécessitant suivi ou modération.
 */
class StaffNotificationService
{
    /**
     * @param  array<int, string>  $roleSlugs
     */
    public function notifyRoles(
        array $roleSlugs,
        string $title,
        string $body,
        string $category,
        string $targetUrl,
        ?int $excludeUserId = null
    ): void {
        if ($roleSlugs === [] || !Schema::hasTable('app_notifications')) {
            return;
        }

        $recipientIds = User::query()
            ->where('is_restricted', false)
            ->whereHas('roles', fn ($q) => $q->whereIn('slug', $roleSlugs))
            ->when($excludeUserId !== null, fn ($q) => $q->whereKeyNot($excludeUserId))
            ->pluck('id')
            ->unique();

        foreach ($recipientIds as $recipientId) {
            AppNotification::create([
                'user_id' => $recipientId,
                'title' => $title,
                'body' => $body,
                'category' => $category,
                'target_url' => $targetUrl,
                'read' => false,
            ]);
        }
    }

    public function notifyAdminsAndModerators(
        string $title,
        string $body,
        string $category,
        string $targetUrl,
        ?int $excludeUserId = null
    ): void {
        $this->notifyRoles(['admin', 'responsable'], $title, $body, $category, $targetUrl, $excludeUserId);
    }

    public function notifyAdmins(
        string $title,
        string $body,
        string $category,
        string $targetUrl,
        ?int $excludeUserId = null
    ): void {
        $this->notifyRoles(['admin'], $title, $body, $category, $targetUrl, $excludeUserId);
    }

    public function notifyUser(
        ?int $userId,
        string $title,
        string $body,
        string $category,
        string $targetUrl
    ): void {
        if (!$userId || !Schema::hasTable('app_notifications')) {
            return;
        }

        AppNotification::create([
            'user_id' => $userId,
            'title' => $title,
            'body' => $body,
            'category' => $category,
            'target_url' => $targetUrl,
            'read' => false,
        ]);
    }
}
