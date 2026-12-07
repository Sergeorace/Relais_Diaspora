<?php

namespace App\Services;

use App\Models\PushSubscription;
use App\Models\User;
use Illuminate\Support\Facades\Log;
use Minishlink\WebPush\Subscription;
use Minishlink\WebPush\WebPush;

class WebPushService
{
    /**
     * Envoyer une notification push à tous les appareils
     * enregistrés d'un utilisateur.
     */
    public function sendToUser(
        User $user,
        string $title,
        string $body,
        ?string $url = null,
        array $data = []
    ): int {
        $subscriptions = $user->pushSubscriptions()->get();

        if ($subscriptions->isEmpty()) {
            return 0;
        }

        $payload = json_encode(array_merge([
            'title' => $title,
            'body' => $body,
            'url' => $url,
        ], $data));

        $webPush = $this->makeWebPush();

        $sent = 0;

        foreach ($subscriptions as $subscription) {
            try {
                $report = $webPush->sendOneNotification(
                    $this->toSubscription($subscription),
                    $payload,
                    ['TTL' => config('webpush.ttl', 2419200)]
                );

                if ($report->isSuccess()) {
                    $sent++;
                    continue;
                }

                // Abonnement expiré ou révoqué : on le supprime.
                if (in_array($report->getResponse()?->getStatusCode(), [404, 410], true)) {
                    $subscription->delete();
                }
            } catch (\Throwable $exception) {
                Log::warning('Web Push envoi échoué', [
                    'user_id' => $user->id,
                    'error' => $exception->getMessage(),
                ]);
            }
        }

        $webPush->flush();

        return $sent;
    }

    private function makeWebPush(): WebPush
    {
        return new WebPush([
            'VAPID' => [
                'subject' => config('webpush.vapid_subject'),
                'publicKey' => config('webpush.vapid_public_key'),
                'privateKey' => config('webpush.vapid_private_key'),
            ],
        ]);
    }

    private function toSubscription(PushSubscription $subscription): Subscription
    {
        return Subscription::create([
            'endpoint' => $subscription->endpoint,
            'publicKey' => $subscription->p256dh,
            'authToken' => $subscription->auth,
            'contentEncoding' => $subscription->content_encoding,
        ]);
    }
}
