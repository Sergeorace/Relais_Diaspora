<?php

use App\Http\Controllers\Api\MissionController;
use App\Http\Controllers\Api\OfferController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\ServiceRequestController;
use App\Http\Controllers\Api\ReviewController;

// Routes publiques : inscription et connexion
Route::post('/register', [AuthController::class, 'register']);
Route::post('/login', [AuthController::class, 'login']);

// Routes protégées par Sanctum
Route::middleware('auth:sanctum')->group(function () {
// Création d'une mission à partir d'une offre acceptée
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