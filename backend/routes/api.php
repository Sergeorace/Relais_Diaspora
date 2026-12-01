<?php

declare(strict_types=1);

use App\Modules\Identity\Presentation\Controllers\AuthController;
use App\Modules\Identity\Presentation\Controllers\PrivacyController;
use Illuminate\Support\Facades\Route;

Route::get('/health', fn () => response()->json(['status' => 'ok', 'service' => 'relais-diaspora-api']));

// Authentification & OTP simule
Route::middleware('throttle:auth-strict')->prefix('auth')->group(function (): void {
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/verify-otp', [AuthController::class, 'verifyOtp']);
    Route::post('/login', [AuthController::class, 'login']);
});

Route::middleware('auth:sanctum')->group(function (): void {
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);

    // Conformite Loi togolaise n° 2019-014
    Route::get('/me/privacy/export', [PrivacyController::class, 'export']);
    Route::post('/me/privacy/anonymize', [PrivacyController::class, 'anonymize']);
});
