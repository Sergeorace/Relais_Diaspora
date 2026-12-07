<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Secret HMAC du webhook du prestataire de paiement simulé (CDC 04B).
    |--------------------------------------------------------------------------
    */
    'webhook_secret' => env('PSP_WEBHOOK_SECRET'),

    /*
    | Tolérance d'horodatage des webhooks (secondes).
    */
    'webhook_tolerance_seconds' => (int) env('PSP_WEBHOOK_TOLERANCE', 300),

    /*
    | Scénario du simulateur de prestataire :
    | success | failure | delay | replay
    */
    'simulator_scenario' => env('PAYMENT_SIMULATOR_SCENARIO', 'success'),

    /*
    | Durée de validité du code OTP de confirmation de réception (minutes).
    */
    'confirmation_code_ttl_minutes' => (int) env('PAYMENT_CONFIRMATION_TTL', 30),

    /*
    | Délai (heures) après lequel le payeur peut contester un paiement
    | resté en attente de confirmation ("non reçu", CDC 04B).
    */
    'dispute_delay_hours' => (int) env('PAYMENT_DISPUTE_DELAY_HOURS', 72),

];
