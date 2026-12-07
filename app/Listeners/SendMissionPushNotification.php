<?php

namespace App\Listeners;

use App\Events\MessageSent;
use App\Models\User;
use App\Services\WebPushService;

class SendMissionPushNotification
{
    public function __construct(
        private WebPushService $webPush
    ) {}

    /**
     * Notifier l'autre participant de la mission par Web Push.
     */
    public function handle(MessageSent $event): void
    {
        $message = $event->message->loadMissing(['user', 'mission.serviceRequest']);

        $mission = $message->mission;

        if (!$mission) {
            return;
        }

        $recipientId = $mission->serviceRequest->user_id === $message->user_id
            ? $mission->provider_id
            : $mission->serviceRequest->user_id;

        $recipient = User::find($recipientId);

        if (!$recipient) {
            return;
        }

        $this->webPush->sendToUser(
            $recipient,
            'Nouveau message',
            $message->user?->name.': '.\Illuminate\Support\Str::limit($message->body, 80),
            "/missions/{$mission->id}/chat",
            [
                'type' => 'message',
                'mission_id' => $mission->id,
                'message_id' => $message->id,
            ]
        );
    }
}
