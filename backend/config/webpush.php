<?php

return [
    /*
     * Clés VAPID pour l'authentification des notifications Web Push.
     * Générer avec : php -r "var_export(Minishlink\WebPush\VAPID::createVapidKeys());"
     */
    'vapid_public_key' => env('VAPID_PUBLIC_KEY'),

    'vapid_private_key' => env('VAPID_PRIVATE_KEY'),

    'vapid_subject' => env('VAPID_SUBJECT', 'mailto:contact@relais-diaspora.app'),

    'ttl' => (int) env('WEBPUSH_TTL', 2419200),
];
