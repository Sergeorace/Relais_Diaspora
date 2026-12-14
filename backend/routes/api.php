<?php

use App\Http\Controllers\Api\AlertController;
use App\Http\Controllers\Api\CallController;
use App\Http\Controllers\Api\DisputeController;
use App\Http\Controllers\Api\CourseReceiptController;
use App\Http\Controllers\Api\HouseReportController;
use App\Http\Controllers\Api\MessageController;
use App\Http\Controllers\Api\MissionReportController;
use App\Http\Controllers\Api\ProviderIdentityDocumentController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\MissionController;
use App\Http\Controllers\Api\MissionHandoverController;
use App\Http\Controllers\Api\OfferController;
use App\Http\Controllers\Api\PaymentController;
use App\Http\Controllers\Api\PaymentWebhookController;
use App\Http\Controllers\Api\ProviderValidationController;
use App\Http\Controllers\Api\PushSubscriptionController;
use App\Http\Controllers\Api\ReviewController;
use App\Http\Controllers\Api\ServiceRequestController;
use App\Http\Controllers\Api\Spa\SpaAdminController;
use App\Http\Controllers\Api\Spa\SpaAuthController;
use App\Http\Controllers\Api\Spa\SpaMarketplaceController;
use App\Http\Controllers\Api\SupervisionController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Inscription et authentification publiques
Route::post('/register', [AuthController::class, 'register'])
    ->middleware('throttle:3,1');

Route::post('/verify-otp', [AuthController::class, 'verifyOtp'])
    ->middleware('throttle:5,1');

Route::post('/resend-otp', [AuthController::class, 'resendOtp'])
    ->middleware('throttle:3,1');

Route::post('/login', [AuthController::class, 'login'])
    ->middleware('throttle:5,1');

// Notification signée du prestataire de paiement simulé (HMAC + timestamp)
Route::post('/webhooks/psp', [PaymentWebhookController::class, 'store'])
    ->middleware('throttle:60,1');

// Routes protégées par Sanctum
Route::middleware('auth:sanctum')->group(function () {

    // Dépôt de la pièce d'identité par le prestataire connecté
    Route::post('/provider/identity-document', [
        ProviderIdentityDocumentController::class,
        'upload',
    ])->middleware('permission:services.manage');

    // Consultation de la pièce d'identité par un responsable ou administrateur
    Route::get('/providers/profiles/{id}/identity-document', [
        ProviderIdentityDocumentController::class,
        'download',
    ])->middleware('permission:providers.validate');

    // Validation des intervenants : responsable et administrateur
    Route::prefix('providers')
        ->middleware('permission:providers.validate')
        ->group(function () {
            Route::get('/pending', [ProviderValidationController::class, 'index']);
            Route::get('/profiles/{id}', [ProviderValidationController::class, 'show']);
            Route::put('/profiles/{id}/approve', [ProviderValidationController::class, 'approve']);
            Route::put('/profiles/{id}/reject', [ProviderValidationController::class, 'reject']);
        });

    // Création d'une mission à partir d'une offre acceptée
    Route::post('/offers/{offerId}/mission', [MissionController::class, 'store'])
        ->middleware('permission:offers.view');

    // Démarrage d'une mission par le prestataire
    Route::put('/missions/{missionId}/start', [MissionController::class, 'start'])
        ->middleware('permission:services.manage');

    // Fin d'une mission par le prestataire
    Route::put('/missions/{missionId}/complete', [MissionController::class, 'complete'])
        ->middleware('permission:services.manage');

    // Dépôt de la preuve de livraison par le prestataire
    Route::post('/missions/{missionId}/proof', [MissionHandoverController::class, 'uploadProof'])
        ->middleware('permission:services.manage');

    // Consultation de la preuve par le client
    Route::get('/missions/{missionId}/proof', [MissionHandoverController::class, 'showProof'])
        ->middleware('permission:requests.view');

    // Génération du code de remise par le client
    Route::post('/missions/{missionId}/handover-code', [MissionHandoverController::class, 'generateCode'])
        ->middleware([
            'permission:requests.update',
            'throttle:3,1',
        ]);

    // Vérification du code par le prestataire
    Route::post('/missions/{missionId}/verify-handover', [MissionHandoverController::class, 'verifyCode'])
        ->middleware([
            'permission:services.manage',
            'throttle:5,1',
        ]);

    // Dépôt du reçu d'achat par le prestataire (missions de type course)
    Route::post('/missions/{missionId}/receipt', [CourseReceiptController::class, 'upload'])
        ->middleware('permission:services.manage');

    // Consultation du reçu par le client propriétaire de la demande
    Route::get('/missions/{missionId}/receipt', [CourseReceiptController::class, 'download'])
        ->middleware('permission:requests.view');

    // Dépôt du compte rendu par le prestataire (missions de type service)
    Route::post('/missions/{missionId}/report', [MissionReportController::class, 'submit'])
        ->middleware('permission:services.manage');

    // Consultation du compte rendu par le client propriétaire de la demande
    Route::get('/missions/{missionId}/report', [MissionReportController::class, 'show'])
        ->middleware('permission:requests.view');

    // Dépôt d'un rapport photo par le gardien (missions de type maison)
    Route::post('/missions/{missionId}/house-reports', [HouseReportController::class, 'store'])
        ->middleware([
            'permission:services.manage',
            'throttle:20,1',
        ]);

    // Liste des rapports photo par le client propriétaire
    Route::get('/missions/{missionId}/house-reports', [HouseReportController::class, 'index'])
        ->middleware('permission:requests.view');

    // Photo d'un rapport, réservée au client propriétaire
    Route::get('/missions/{missionId}/house-reports/{reportId}/photo', [HouseReportController::class, 'photo'])
        ->middleware('permission:requests.view');

    // Preuves photo datées du chantier (missions de type construction)
    Route::post('/missions/{missionId}/site-reports', [HouseReportController::class, 'store'])
        ->middleware([
            'permission:services.manage',
            'throttle:20,1',
        ]);

    Route::get('/missions/{missionId}/site-reports', [HouseReportController::class, 'index'])
        ->middleware('permission:requests.view');

    Route::get('/missions/{missionId}/site-reports/{reportId}/photo', [HouseReportController::class, 'photo'])
        ->middleware('permission:requests.view');

    // Chat de la mission : envoi et historique
    Route::post('/missions/{missionId}/messages', [MessageController::class, 'store'])
        ->middleware([
            'permission:messages.send',
            'throttle:30,1',
        ]);

    Route::get('/missions/{missionId}/messages', [MessageController::class, 'index'])
        ->middleware('permission:messages.send');

    // Paiement séquestré d'une mission (simulation)
    Route::post('/missions/{missionId}/payments', [PaymentController::class, 'store'])
        ->middleware('permission:payments.create');

    Route::get('/missions/{missionId}/payments', [PaymentController::class, 'indexForMission'])
        ->middleware('permission:payments.view');

    // Paiements de l'utilisateur connecté
    Route::get('/payments', [PaymentController::class, 'index'])
        ->middleware('permission:payments.view');

    // Détail d'un paiement et son journal des écritures
    Route::get('/payments/{id}', [PaymentController::class, 'show'])
        ->middleware('permission:payments.view');

    // Cycle de paiement (CDC 04B)
    Route::post('/payments/{id}/request-confirmation', [PaymentController::class, 'requestConfirmation'])
        ->middleware('permission:payments.view');

    Route::post('/payments/{id}/confirm-receipt', [PaymentController::class, 'confirmReceipt'])
        ->middleware([
            'permission:payments.view',
            'throttle:10,1',
        ]);

    Route::post('/payments/{id}/dispute', [PaymentController::class, 'dispute'])
        ->middleware('permission:payments.view');

    Route::post('/payments/{id}/resolve-dispute', [PaymentController::class, 'resolveDispute'])
        ->middleware('permission:disputes.manage');

    // Tableau de supervision (bonus F17)
    Route::get('/supervision', [SupervisionController::class, 'index'])
        ->middleware('permission:dashboard.view');

    // Alertes pour le responsable
    Route::get('/alerts', [AlertController::class, 'index'])
        ->middleware('permission:alerts.manage');

    Route::put('/alerts/{id}', [AlertController::class, 'update'])
        ->middleware('permission:alerts.manage');

    // Litiges : ouverture par les participants, gestion par le responsable
    Route::post('/missions/{missionId}/disputes', [DisputeController::class, 'store']);

    Route::get('/missions/{missionId}/disputes', [DisputeController::class, 'indexForMission']);

    Route::get('/disputes', [DisputeController::class, 'index'])
        ->middleware('permission:disputes.manage');

    Route::put('/disputes/{id}', [DisputeController::class, 'update'])
        ->middleware('permission:disputes.manage');

    // Jeton d'accès à l'appel audio de la mission (LiveKit)
    Route::post('/missions/{missionId}/call/token', [CallController::class, 'token'])
        ->middleware([
            'permission:messages.send',
            'throttle:10,1',
        ]);

    // Liste des demandes ouvertes pour les candidatures des prestataires
    Route::get('/requests/open', [ServiceRequestController::class, 'open'])
        ->middleware('permission:requests.view');

    // Adresse d'une maison, révélée après le choix du prestataire
    Route::get('/requests/{id}/address', [ServiceRequestController::class, 'address'])
        ->middleware('permission:requests.view');

    // Déclaration "en route" par le prestataire
    Route::put('/missions/{missionId}/en-route', [MissionController::class, 'enRoute'])
        ->middleware('permission:services.manage');

    // Annulation de la mission par le client ou le prestataire
    Route::put('/missions/{missionId}/cancel', [MissionController::class, 'cancel']);

    // Confirmation finale de la mission par le client
    Route::put('/missions/{missionId}/confirm', [MissionController::class, 'confirm'])
        ->middleware('permission:requests.update');

    // Création d'une offre par un prestataire
    Route::post('/offers', [OfferController::class, 'store'])
        ->middleware('permission:offers.create');

    // Acceptation d'une offre par le client
    Route::put('/requests/{requestId}/offers/{offerId}/accept', [OfferController::class, 'accept'])
        ->middleware('permission:offers.view');

    // Consultation des offres reçues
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

    // Évaluer une mission
    Route::post('/missions/{missionId}/reviews', [ReviewController::class, 'store'])
        ->middleware('permission:requests.update');

    // Consulter l'avis d'une mission
    Route::get('/missions/{missionId}/review', [ReviewController::class, 'show'])
        ->middleware('permission:requests.view');

    // Liste des demandes de l'utilisateur connecté
    Route::get('/requests', [ServiceRequestController::class, 'index'])
        ->middleware('permission:requests.view');

    // Création d'une demande
    Route::post('/requests', [ServiceRequestController::class, 'store'])
        ->middleware('permission:requests.create');

    // Abonnements Web Push de l'utilisateur
    Route::post('/push-subscriptions', [PushSubscriptionController::class, 'store']);

    Route::get('/push-subscriptions', [PushSubscriptionController::class, 'index']);

    Route::delete('/push-subscriptions/{id}', [PushSubscriptionController::class, 'destroy']);

    // Informations de l'utilisateur connecté
    Route::get('/user', function (Request $request) {
        return $request->user()->load('roles');
    });

    // Déconnexion
    Route::post('/logout', [AuthController::class, 'logout']);

    // Test des permissions
    Route::get('/test-permission', function () {
        return response()->json([
            'message' => 'Accès autorisé.',
        ]);
    })->middleware('permission:users.manage');
});

// ============================================================================
// API v1 unifiée pour la PWA React (/api/v1/*)
// ============================================================================
Route::prefix('v1')->group(function () {
    Route::post('/auth/login', [SpaAuthController::class, 'login'])
        ->middleware('throttle:5,1');
    Route::post('/auth/register', [SpaAuthController::class, 'register'])
        ->middleware('throttle:3,1');
    Route::post('/auth/verify-otp', [SpaAuthController::class, 'verifyOtp'])
        ->middleware('throttle:5,1');
    Route::get('/settings/receipt', [SpaAdminController::class, 'receiptBranding']);
    Route::post('/webhooks/psp', [PaymentWebhookController::class, 'store'])
        ->middleware('throttle:60,1');

    Route::middleware('auth:sanctum')->group(function () {
        // Auth & Loi 2019-014
        Route::get('/auth/me', [SpaAuthController::class, 'me']);
        Route::post('/auth/logout', [SpaAuthController::class, 'logout']);
        Route::post('/auth/kyc', [SpaAuthController::class, 'kyc'])
            ->middleware('throttle:5,1');
        Route::post('/auth/password', [SpaAuthController::class, 'changePassword'])
            ->middleware('throttle:5,1');
        Route::get('/me/privacy/export', [SpaAuthController::class, 'privacyExport']);
        Route::post('/me/privacy/anonymize', [SpaAuthController::class, 'privacyAnonymize']);

        // Demandes & Offres
        Route::get('/requests', [SpaMarketplaceController::class, 'indexRequests']);
        Route::post('/requests', [SpaMarketplaceController::class, 'storeRequest']);
        Route::get('/requests/{id}', [SpaMarketplaceController::class, 'showRequest']);
        Route::patch('/requests/{id}', [SpaMarketplaceController::class, 'updateRequest']);

        Route::get('/offers', [SpaMarketplaceController::class, 'indexOffers']);
        Route::post('/requests/{requestId}/offers', [SpaMarketplaceController::class, 'storeOffer']);
        Route::patch('/offers/{offerId}', [SpaMarketplaceController::class, 'updateOffer']);
        Route::post('/offers/{offerId}/accept', [SpaMarketplaceController::class, 'acceptOffer']);

        // Missions, étapes, preuves, jalons & avis
        Route::get('/missions', [SpaMarketplaceController::class, 'indexMissions']);
        Route::get('/missions/{missionId}', [SpaMarketplaceController::class, 'showMission']);
        Route::post('/missions/{missionId}/steps', [SpaMarketplaceController::class, 'addMissionStep']);
        Route::post('/missions/{missionId}/confirm-delivery', [SpaMarketplaceController::class, 'confirmDelivery'])
            ->middleware('throttle:5,1');
        Route::post('/missions/{missionId}/milestones/{milestoneId}/validate', [SpaMarketplaceController::class, 'validateMilestone']);
        Route::post('/missions/{missionId}/review', [SpaMarketplaceController::class, 'submitReview']);

        // Messagerie temps réel & LiveKit
        Route::get('/missions/{missionId}/messages', [SpaMarketplaceController::class, 'indexMessages']);
        Route::post('/missions/{missionId}/messages', [SpaMarketplaceController::class, 'storeMessage'])
            ->middleware('throttle:30,1');
        Route::patch('/missions/{missionId}/messages/{messageId}', [SpaMarketplaceController::class, 'editMessage']);
        Route::delete('/missions/{missionId}/messages/{messageId}', [SpaMarketplaceController::class, 'deleteMessage']);
        Route::get('/missions/{missionId}/message-backups', [SpaMarketplaceController::class, 'indexMessageBackups']);
        Route::post('/missions/{missionId}/call-token', [SpaMarketplaceController::class, 'callToken'])
            ->middleware('throttle:10,1');

        // Paiements
        Route::get('/payments', [SpaMarketplaceController::class, 'indexPayments']);
        Route::post('/payments/{paymentId}/initiate', [SpaMarketplaceController::class, 'initiatePayment'])
            ->middleware('throttle:15,1');
        Route::post('/payments/{paymentId}/confirm-release', [SpaMarketplaceController::class, 'confirmRelease'])
            ->middleware('throttle:10,1');
        Route::post('/payments/{paymentId}/confirm-receipt', [SpaMarketplaceController::class, 'confirmReceipt'])
            ->middleware('throttle:15,1');

        // Modération & Litiges
        Route::get('/moderation/alerts', [SpaAdminController::class, 'indexAlerts']);
        Route::post('/moderation/alerts/{alertId}/action', [SpaAdminController::class, 'actionAlert']);
        Route::get('/moderation/disputes', [SpaAdminController::class, 'indexDisputes']);
        Route::post('/moderation/disputes', [SpaAdminController::class, 'openDispute']);
        Route::post('/moderation/disputes/{disputeId}/evidence', [SpaAdminController::class, 'addEvidence']);
        Route::patch('/moderation/disputes/{disputeId}/evidence/{index}', [SpaAdminController::class, 'replaceEvidence']);
        Route::delete('/moderation/disputes/{disputeId}/evidence/{index}', [SpaAdminController::class, 'deleteEvidence']);
        Route::post('/moderation/disputes/{disputeId}/resolve', [SpaAdminController::class, 'resolveDispute']);

        // Administration
        Route::get('/admin/overview', [SpaAdminController::class, 'overview']);
        Route::get('/admin/users', [SpaAdminController::class, 'indexUsers']);
        Route::patch('/admin/users/{userId}', [SpaAdminController::class, 'updateUser']);
        Route::post('/admin/users/{userId}/password', [SpaAdminController::class, 'resetUserPassword']);
        Route::get('/admin/ledger', [SpaAdminController::class, 'indexLedger']);
        Route::get('/admin/message-backups', [SpaAdminController::class, 'indexMessageBackups']);
        Route::get('/admin/settings', [SpaAdminController::class, 'getSettings']);
        Route::put('/admin/settings', [SpaAdminController::class, 'updateSettings']);

        // Notifications & Push
        Route::get('/notifications', [SpaAdminController::class, 'indexNotifications']);
        Route::post('/notifications/{id}/read', [SpaAdminController::class, 'markNotificationRead']);
        Route::post('/notifications/read-all', [SpaAdminController::class, 'markAllNotificationsRead']);
        Route::post('/notifications/test', [SpaAdminController::class, 'testNotification']);
        Route::post('/push/subscribe', [SpaAdminController::class, 'subscribePush']);
    });
});
