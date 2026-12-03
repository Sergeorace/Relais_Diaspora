<?php

declare(strict_types=1);

use App\Modules\Identity\Presentation\Controllers\AuthController;
use App\Modules\Identity\Presentation\Controllers\PrivacyController;
use App\Modules\Messaging\Presentation\Controllers\CallController;
use App\Modules\Messaging\Presentation\Controllers\MessageController;
use App\Modules\Moderation\Presentation\Controllers\ModerationController;
use App\Modules\Payment\Presentation\Controllers\PaymentController;
use App\Modules\Payment\Presentation\Controllers\WebhookController;
use App\Modules\Requests\Presentation\Controllers\MissionController;
use App\Modules\Requests\Presentation\Controllers\OfferController;
use App\Modules\Requests\Presentation\Controllers\RequestController;
use Illuminate\Support\Facades\Route;

Route::get('/health', fn () => response()->json(['status' => 'ok', 'service' => 'relais-diaspora-api']));

// Authentification & OTP simule
Route::middleware('throttle:auth-strict')->prefix('auth')->group(function (): void {
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/verify-otp', [AuthController::class, 'verifyOtp']);
    Route::post('/login', [AuthController::class, 'login']);
});

// Webhook PSP signe HMAC-SHA256
Route::post('/webhooks/psp', [WebhookController::class, 'handlePsp']);

Route::middleware('auth:sanctum')->group(function (): void {
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);

    // Conformite Loi togolaise n° 2019-014
    Route::get('/me/privacy/export', [PrivacyController::class, 'export']);
    Route::post('/me/privacy/anonymize', [PrivacyController::class, 'anonymize']);

    // Demandes & Offres
    Route::get('/requests', [RequestController::class, 'index']);
    Route::post('/requests', [RequestController::class, 'store']);
    Route::get('/requests/{id}', [RequestController::class, 'show']);
    Route::post('/requests/{id}/offers', [OfferController::class, 'store']);
    Route::post('/offers/{id}/accept', [OfferController::class, 'accept']);

    // Missions, Suivi, Remise & Fichiers
    Route::get('/missions', [MissionController::class, 'index']);
    Route::get('/missions/{id}', [MissionController::class, 'show']);
    Route::post('/missions/{id}/steps', [MissionController::class, 'addStep']);
    Route::post('/missions/{id}/deliver-confirm', [MissionController::class, 'deliverConfirm']);
    Route::post('/missions/{id}/review', [MissionController::class, 'review']);
    Route::get('/files/{id}', [MissionController::class, 'serveFile']);

    // Messagerie & Appels LiveKit
    Route::get('/missions/{id}/messages', [MessageController::class, 'index']);
    Route::post('/missions/{id}/messages', [MessageController::class, 'store'])->middleware('throttle:chat-messages');
    Route::post('/missions/{id}/call-token', [CallController::class, 'issueToken']);

    // Paiements Sequestre & Litiges
    Route::post('/payments', [PaymentController::class, 'initiate'])->middleware('throttle:payments-strict');
    Route::post('/payments/{id}/confirm', [PaymentController::class, 'confirm'])->middleware('throttle:payments-strict');
    Route::post('/payments/{id}/disputes', [PaymentController::class, 'openDispute']);

    // Moderation & Push
    Route::get('/moderation/dashboard', [ModerationController::class, 'dashboard']);
    Route::post('/moderation/intervenants/{id}/verify', [ModerationController::class, 'verifyIntervenant']);
    Route::post('/moderation/disputes/{id}/resolve', [ModerationController::class, 'resolveDispute']);
    Route::post('/push/subscribe', [ModerationController::class, 'subscribePush']);
});
