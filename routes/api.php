<?php

use App\Http\Controllers\Api\MissionController;
use App\Http\Controllers\Api\OfferController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\ProviderIdentityDocumentController;
use App\Http\Controllers\Api\ProviderValidationController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\ServiceRequestController;
use App\Http\Controllers\Api\ReviewController;

// Inscription et authentification publiques
Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:3,1');
Route::post('/verify-otp', [AuthController::class, 'verifyOtp'])->middleware('throttle:5,1');
Route::post('/resend-otp', [AuthController::class, 'resendOtp'])->middleware('throttle:3,1');
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:5,1');

// Routes protégées par Sanctum
Route::middleware('auth:sanctum')->group(function () {
    // Validation des intervenants : responsable et administrateur
    Route::prefix("providers")
        ->middleware("permission:providers.validate")
        ->group(function () {
            Route::get("/pending", [ProviderValidationController::class, "index"]);
            Route::get("/profiles/{id}", [ProviderValidationController::class, "show"]);
            Route::put("/profiles/{id}/approve", [ProviderValidationController::class, "approve"]);
            Route::put("/profiles/{id}/reject", [ProviderValidationController::class, "reject"]);
        });

// Création d'une mission à partir d'une offre acceptée
    // Dépôt de la pièce d’identité par le prestataire connecté
    Route::post("/provider/identity-document", [ProviderIdentityDocumentController::class, "upload"])->middleware("permission:services.manage");

    // Consultation de la pièce d’identité par un responsable ou administrateur
    Route::get("/providers/profiles/{id}/identity-document", [ProviderIdentityDocumentController::class, "download"])->middleware("permission:providers.validate");

Route::post('/offers/{offerId}/mission', [MissionController::class, 'store'])
    ->middleware('permission:offers.view');

// Démarrage d'une mission par le prestataire
Route::put('/missions/{missionId}/start', [MissionController::class, 'start'])
    ->middleware('permission:services.manage');
Route::put('/missions/{missionId}/confirm', [MissionController::class, 'confirm'])
    ->middleware('permission:requests.update');

// Fin d'une mission par le prestataire
Route::put('/missions/{missionId}/complete', [MissionController::class, 'complete'])
    ->middleware('permission:services.manage');

// Création d'une offre par un prestataire
Route::post('/offers', [OfferController::class, 'store'])
    ->middleware('permission:offers.create');

Route::put(
    '/requests/{requestId}/offers/{offerId}/accept',
    [OfferController::class, 'accept']
)->middleware('permission:offers.view');

Route::get('/requests/{requestId}/offers', [OfferController::class, 'index'])
    ->middleware('permission:offers.view');
    // Supprimer une demande
Route::delete('/requests/{id}', [ServiceRequestController::class, 'destroy'])
    ->middleware('permission:requests.delete');

    // Modifier une demande
Route::put('/requests/{id}', [ServiceRequestController::class, 'update'])
    ->middleware('permission:requests.update');

    // Consulter une demande précise
Route::get('/requests/{id}', [ServiceRequestController::class, 'show'])
    ->middleware('permission:requests.view');

Route::post('/missions/{missionId}/reviews', [ReviewController::class, 'store'])
    ->middleware('permission:requests.update');

    // Liste des demandes de l'utilisateur connecté
Route::get('/requests', [ServiceRequestController::class, 'index'])
    ->middleware('permission:requests.view');
    // Création d'une demande
    Route::post('/requests', [ServiceRequestController::class, 'store'])
    ->middleware('permission:requests.create');

    // Informations de l'utilisateur connecté
    Route::get('/user', function (Request $request) {
        return $request->user()->load('roles');
    });

    // Déconnexion
    Route::post('/logout', [AuthController::class, 'logout']);

    // Route de test des permissions
    Route::get('/test-permission', function () {
    return response()->json([
        'message' => 'Accès autorisé.',
    ]);
    })->middleware('permission:users.manage');

});