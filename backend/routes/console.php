<?php

use App\Models\Alert;
use App\Models\AppNotification;
use App\Models\ContactDetection;
use App\Models\Dispute;
use App\Models\Message;
use App\Models\PlatformSetting;
use App\Models\UserOtp;
use App\Services\StaffNotificationService;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Facades\Schema;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('relais:enforce-retention', function () {
    if (!Schema::hasTable('platform_settings')) {
        $this->warn('Table platform_settings absente.');
        return 0;
    }

    $months = max(1, (int) PlatformSetting::current()->retention_months);
    $cutoff = now()->subMonths($months);

    $deletedNotifications = Schema::hasTable('app_notifications')
        ? AppNotification::where('read', true)->where('created_at', '<', $cutoff)->delete()
        : 0;
    $deletedOtps = Schema::hasTable('user_otps')
        ? UserOtp::where('created_at', '<', $cutoff)->delete()
        : 0;
    $deletedDetections = Schema::hasTable('contact_detections')
        ? ContactDetection::where('created_at', '<', $cutoff)->delete()
        : 0;
    $deletedAlerts = Schema::hasTable('alerts')
        ? Alert::whereIn('status', ['dismissed', 'warned', Alert::STATUS_TRAITEE])
            ->where('created_at', '<', $cutoff)
            ->delete()
        : 0;
    $deletedMessages = Schema::hasTable('messages')
        ? Message::whereNotNull('deleted_at')->where('deleted_at', '<', $cutoff)->delete()
        : 0;

    $this->info(
        "Rétention ({$months} mois, avant {$cutoff->toDateString()}) : "
        . "{$deletedNotifications} notif(s), {$deletedOtps} OTP, "
        . "{$deletedDetections} détection(s), {$deletedAlerts} alerte(s), "
        . "{$deletedMessages} message(s) supprimé(s)."
    );

    return 0;
})->purpose('Purge les données opérationnelles non financières dépassant la durée légale de conservation');

Artisan::command('relais:check-dispute-timeouts', function (StaffNotificationService $staffNotifier) {
    if (!Schema::hasTable('platform_settings') || !Schema::hasTable('disputes')) {
        return 0;
    }

    $hours = max(1, (int) PlatformSetting::current()->dispute_timeout_hours);
    $cutoff = now()->subHours($hours);
    $marker = '[Escalade automatique]';

    $overdueDisputes = Dispute::with('mission')
        ->where('status', '!=', Dispute::STATUS_RESOLUE)
        ->where('created_at', '<=', $cutoff)
        ->get();

    $escalated = 0;
    foreach ($overdueDisputes as $dispute) {
        $notes = is_array($dispute->timeline_notes) ? $dispute->timeline_notes : [];
        if (str_contains(implode(' ', $notes), $marker)) {
            continue;
        }

        DB::transaction(function () use ($dispute, $notes, $hours, $marker) {
            $locked = Dispute::whereKey($dispute->id)->lockForUpdate()->first();
            if (!$locked || $locked->status === Dispute::STATUS_RESOLUE) {
                return;
            }
            $currentNotes = is_array($locked->timeline_notes) ? $locked->timeline_notes : $notes;
            if (str_contains(implode(' ', $currentNotes), $marker)) {
                return;
            }
            $currentNotes[] = "{$marker} Délai de {$hours} h dépassé — priorité modération.";
            $locked->update(['timeline_notes' => $currentNotes]);
        });

        $ref = $dispute->mission?->reference
            ?: sprintf('RD-2026-%04d', $dispute->mission?->service_request_id ?? $dispute->mission_id);
        $staffNotifier->notifyAdminsAndModerators(
            'Litige en dépassement de délai',
            "{$ref} · Ouvert depuis plus de {$hours} h sans résolution.",
            'moderation',
            '/moderation/disputes'
        );
        $escalated++;
    }

    $this->info("Vérification litiges (>{$hours}h) : {$escalated} escalade(s) notifiée(s).");

    return 0;
})->purpose('Escalade les litiges ouverts dépassant le délai configuré');

Schedule::command('relais:enforce-retention')->daily();
Schedule::command('relais:check-dispute-timeouts')->hourly();
