<?php

namespace Tests\Feature;

use App\Models\Mission;
use App\Models\Payment;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SpaApiIntegrationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_login_me_and_otp_flows_work_for_seeded_accounts(): void
    {
        $login = $this->postJson('/api/v1/auth/login', [
            'email' => 'akouvi.montreal@example.test',
            'password' => 'Diaspora@2026!',
        ]);

        $login->assertOk()
            ->assertJsonPath('user.role', 'client')
            ->assertJsonStructure(['token', 'access_token', 'user' => ['id', 'pseudonym', 'role']]);

        $token = $login->json('token');

        $this->withToken($token)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('user.pseudonym', 'Akouvi D.');

        $otp = $this->postJson('/api/v1/auth/verify-otp', [
            'email' => 'koffi.lome@example.test',
            'code' => '123456',
        ]);

        $otp->assertOk()
            ->assertJsonPath('user.role', 'intervenant');
    }

    public function test_register_and_kyc_flow_creates_pending_intervenant(): void
    {
        $register = $this->postJson('/api/v1/auth/register', [
            'email' => 'nouveau.intervenant@example.test',
            'password' => 'Secret@2026!',
            'role' => 'intervenant',
            'pseudonym' => 'Komlan T.',
        ]);

        $register->assertCreated()
            ->assertJsonPath('user.role', 'intervenant')
            ->assertJsonPath('user.verification_status', 'pending');

        $token = $register->json('token');

        $this->withToken($token)
            ->postJson('/api/v1/auth/kyc', [
                'documentPreview' => 'data:image/png;base64,AAAA',
                'fileName' => 'cni-komlan.png',
            ])
            ->assertOk()
            ->assertJsonPath('user.id_document_uploaded', true);
    }

    public function test_full_marketplace_lifecycle_request_offer_mission_chat_payment_and_review(): void
    {
        $client = User::where('email', 'akouvi.montreal@example.test')->firstOrFail();
        $provider = User::where('email', 'koffi.lome@example.test')->firstOrFail();

        // 1. Client crée une demande
        Sanctum::actingAs($client);
        $reqRes = $this->postJson('/api/v1/requests', [
            'type' => 'construction',
            'title' => 'Clôture terrain Baguida',
            'description' => 'Montage mur de clôture 15m avec suivi photo.',
            'public_zone' => 'Baguida, Lomé',
            'private_location' => 'Parcelle 42, Rue Océan',
            'budget_max_xof' => 150000,
            'deadline_at' => now()->addDays(10)->toISOString(),
        ]);

        $reqRes->assertCreated()
            ->assertJsonPath('data.status', 'published')
            ->assertJsonPath('data.private_location', 'Parcelle 42, Rue Océan');

        $requestId = $reqRes->json('data.id');

        // 2. Intervenant soumet une offre
        Sanctum::actingAs($provider);
        $offerRes = $this->postJson("/api/v1/requests/{$requestId}/offers", [
            'amount_xof' => 140000,
            'estimated_delay_hours' => 72,
            'proposal_note' => 'Disponible dès demain avec équipe complète.',
        ]);

        $offerRes->assertCreated()
            ->assertJsonPath('data.amount_xof', 140000)
            ->assertJsonPath('data.status', 'pending');

        $offerId = $offerRes->json('data.id');

        // 2b. Intervenant modifie son offre en attente
        $this->patchJson("/api/v1/offers/{$offerId}", [
            'amount_xof' => 138000,
            'estimated_delay_hours' => 72,
            'proposal_note' => 'Disponible dès demain avec équipe complète et matériel.',
        ])->assertOk()->assertJsonPath('data.amount_xof', 138000);

        // 3. Client accepte l'offre -> Mission + Jalons + Paiement créés
        Sanctum::actingAs($client);
        $acceptRes = $this->postJson("/api/v1/offers/{$offerId}/accept");
        $acceptRes->assertOk()
            ->assertJsonStructure(['mission' => ['id', 'delivery_code_preview', 'milestones'], 'payment' => ['id', 'state']]);

        $missionId = $acceptRes->json('mission.id');
        $paymentId = $acceptRes->json('payment.id');
        $deliveryCode = $acceptRes->json('mission.delivery_code_preview');
        $this->assertNotEmpty($deliveryCode);
        $this->assertCount(3, $acceptRes->json('mission.milestones'));

        // 4. Client finance le séquestre
        $this->postJson("/api/v1/payments/{$paymentId}/initiate", ['method' => 'mobile_money'])
            ->assertOk()
            ->assertJsonPath('data.state', 'escrowed');

        // 5. Chat avec détection de contact + édition + suppression + jeton LiveKit
        Sanctum::actingAs($provider);
        $msgRes = $this->postJson("/api/v1/missions/{$missionId}/messages", [
            'body' => 'Appelez-moi au +228 90 11 22 33 svp',
        ]);

        $msgRes->assertCreated()
            ->assertJsonPath('moderated', true)
            ->assertJsonPath('data.moderation_action', 'masked')
            ->assertJsonPath('data.status', 'sent');

        $msgId = $msgRes->json('data.id');

        // Un message modéré ne peut pas être modifié ni supprimé par l'auteur
        Sanctum::actingAs($provider);
        $this->patchJson("/api/v1/missions/{$missionId}/messages/{$msgId}", [
            'body' => 'Tentative de modification',
        ])->assertForbidden();

        // Message normal : lecture par le client -> "read" (✓✓), puis édition & suppression par l'auteur
        $cleanMsgRes = $this->postJson("/api/v1/missions/{$missionId}/messages", [
            'body' => 'Je suis en route vers le chantier.',
        ])->assertCreated()->assertJsonPath('data.moderation_action', 'allowed');
        $cleanMsgId = $cleanMsgRes->json('data.id');

        Sanctum::actingAs($client);
        $this->getJson("/api/v1/missions/{$missionId}/messages")
            ->assertOk()
            ->assertJsonPath('data.0.status', 'read')
            ->assertJsonPath('data.1.status', 'read');

        Sanctum::actingAs($provider);

        $this->patchJson("/api/v1/missions/{$missionId}/messages/{$cleanMsgId}", [
            'body' => 'Je suis arrivé sur le chantier.',
        ])->assertOk()->assertJsonPath('data.body_filtered', 'Je suis arrivé sur le chantier.');

        $this->deleteJson("/api/v1/missions/{$missionId}/messages/{$cleanMsgId}")
            ->assertOk()
            ->assertJsonPath('data.body_filtered', 'Message supprimé');

        // L'intervenant assigné à la mission peut consulter la sauvegarde en lecture seule (sans raw_body modération)
        $providerBackups = $this->getJson("/api/v1/missions/{$missionId}/message-backups")
            ->assertOk()
            ->json('data');
        $this->assertNotEmpty($providerBackups);
        $this->assertNull($providerBackups[0]['raw_body']);
        $this->assertContains('deleted', array_column($providerBackups, 'event_type'));

        // La sauvegarde est strictement immuable au niveau modèle
        $backupModel = \App\Models\MessageBackup::firstOrFail();
        $thrown = false;
        try {
            $backupModel->update(['original_body' => 'falsifié']);
        } catch (\RuntimeException) {
            $thrown = true;
        }
        $this->assertTrue($thrown, 'MessageBackup doit refuser toute modification.');

        $deleteThrown = false;
        try {
            $backupModel->delete();
        } catch (\RuntimeException) {
            $deleteThrown = true;
        }
        $this->assertTrue($deleteThrown, 'MessageBackup doit refuser toute suppression.');

        // Un client ne peut pas lire la sauvegarde immuable
        Sanctum::actingAs($client);
        $this->getJson("/api/v1/missions/{$missionId}/message-backups")->assertForbidden();

        Sanctum::actingAs($provider);

        $this->postJson("/api/v1/missions/{$missionId}/call-token", ['kind' => 'video'])
            ->assertOk()
            ->assertJsonStructure(['ws_url', 'room_name', 'token', 'kind']);

        // 6. Consultation & progression mission + remise par code unique (et refus d'une 2e utilisation)
        $this->getJson("/api/v1/missions/{$missionId}")
            ->assertOk()
            ->assertJsonPath('data.id', $missionId);

        $this->postJson("/api/v1/missions/{$missionId}/steps", [
            'step_status' => 'in_progress',
            'comment' => 'Travaux démarrés.',
        ])->assertOk()->assertJsonPath('data.status', 'in_progress');

        Sanctum::actingAs($client);
        $this->postJson("/api/v1/missions/{$missionId}/milestones/1/validate", ['action' => 'validate'])
            ->assertOk()
            ->assertJsonPath('data.milestones.0.status', 'paid');

        $this->postJson("/api/v1/missions/{$missionId}/confirm-delivery", ['delivery_code' => $deliveryCode])
            ->assertOk()
            ->assertJsonPath('data.status', 'confirmed')
            ->assertJsonPath('data.delivery_code_preview', null);

        $this->postJson("/api/v1/missions/{$missionId}/confirm-delivery", ['delivery_code' => $deliveryCode])
            ->assertStatus(409);

        // 7. Intervenant confirme la réception du virement (transition versement_envoye -> attente_confirmation -> cloture)
        Sanctum::actingAs($provider);
        $this->postJson("/api/v1/payments/{$paymentId}/confirm-receipt")
            ->assertOk()
            ->assertJsonPath('data.state', 'closed');

        // 8. Client laisse un avis
        Sanctum::actingAs($client);
        $this->postJson("/api/v1/missions/{$missionId}/review", [
            'rating' => 5,
            'comment' => 'Travail propre et sérieux.',
        ])->assertOk()->assertJsonPath('data.review.rating', 5);
    }

    public function test_moderation_dispute_admin_and_notifications_endpoints(): void
    {
        $responsable = User::where('email', 'afi.responsable@example.test')->firstOrFail();
        $admin = User::where('email', 'admin@relais-diaspora.test')->firstOrFail();

        Sanctum::actingAs($responsable);
        $alerts = $this->getJson('/api/v1/moderation/alerts')->assertOk()->json('data');
        $this->assertNotEmpty($alerts);

        $alertId = $alerts[0]['id'];
        $this->postJson("/api/v1/moderation/alerts/{$alertId}/action", ['action' => 'warned'])
            ->assertOk()
            ->assertJsonPath('data.alert_status', 'warned');

        $disputes = $this->getJson('/api/v1/moderation/disputes')->assertOk()->json('data');
        $this->assertNotEmpty($disputes);
        $disputeId = $disputes[0]['id'];

        $this->postJson("/api/v1/moderation/disputes/{$disputeId}/evidence", [
            'note' => 'Pièce complémentaire',
            'evidence_url' => 'data:text/plain;base64,QQ==',
        ])->assertOk();

        $this->postJson("/api/v1/moderation/disputes/{$disputeId}/resolve", [
            'decision' => 'refund_to_client',
            'decision_note' => 'Remboursement validé suite aux preuves.',
        ])->assertOk()->assertJsonPath('data.status', 'resolved');

        // Audit post-résolution : modification/suppression bloquées (409), ajout d'archive tracé
        $this->patchJson("/api/v1/moderation/disputes/{$disputeId}/evidence/0", [
            'evidence_url' => 'data:text/plain;base64,Qg==',
        ])->assertStatus(409);

        $this->deleteJson("/api/v1/moderation/disputes/{$disputeId}/evidence/0")
            ->assertStatus(409);

        $this->postJson("/api/v1/moderation/disputes/{$disputeId}/resolve", [
            'decision' => 'release_to_intervenant',
            'decision_note' => 'Double résolution interdite.',
        ])->assertStatus(409);

        $archiveRes = $this->postJson("/api/v1/moderation/disputes/{$disputeId}/evidence", [
            'note' => 'Reçu virement archivé',
            'evidence_url' => 'data:text/plain;base64,Qw==',
        ])->assertOk();
        $notes = $archiveRes->json('data.timeline_notes');
        $this->assertStringStartsWith('[Post-résolution]', end($notes));

        Sanctum::actingAs($admin);
        $this->getJson('/api/v1/admin/overview')->assertOk()->assertJsonStructure(['kpis', 'detections_7d']);
        $this->getJson('/api/v1/admin/users')->assertOk()->assertJsonStructure(['data']);
        $ledgerRes = $this->getJson('/api/v1/admin/ledger')
            ->assertOk()
            ->assertJsonStructure([
                'data',
                'summary' => [
                    'collected_fees_xof',
                    'escrowed_volume_xof',
                    'released_volume_xof',
                    'commission_percent',
                ],
            ]);
        $ledger = $ledgerRes->json('data');
        $this->assertContains('dispute_resolved', array_column($ledger, 'event_type'));
        $this->getJson('/api/v1/admin/settings')->assertOk()->assertJsonStructure(['data' => ['commission_percent']]);

        $notif = $this->postJson('/api/v1/notifications/test')->assertCreated();
        $notifId = $notif->json('data.id');
        $this->postJson("/api/v1/notifications/{$notifId}/read")
            ->assertOk()
            ->assertJsonPath('data.read', true);
    }

    public function test_admin_and_moderator_receive_automatic_notifications_and_ledger_totals(): void
    {
        $client = User::where('email', 'akouvi.montreal@example.test')->firstOrFail();
        $provider = User::where('email', 'koffi.lome@example.test')->firstOrFail();
        $responsable = User::where('email', 'afi.responsable@example.test')->firstOrFail();
        $admin = User::where('email', 'admin@relais-diaspora.test')->firstOrFail();

        // 1. Inscription d'un nouvel intervenant + dépôt KYC -> notifie l'admin
        $this->postJson('/api/v1/auth/register', [
            'email' => 'nouveau.intervenant@example.test',
            'password' => 'Password123!',
            'role' => 'intervenant',
            'pseudonym' => 'Sena K.',
            'consent' => true,
        ])->assertCreated();

        $newProvider = User::where('email', 'nouveau.intervenant@example.test')->firstOrFail();
        Sanctum::actingAs($newProvider);
        $this->postJson('/api/v1/auth/kyc', [
            'documentPreview' => 'data:image/png;base64,QQ==',
            'fileName' => 'cni.png',
        ])->assertOk();

        // 2. Paiement séquestré + alerte chat + ouverture de litige
        Sanctum::actingAs($client);
        $reqRes = $this->postJson('/api/v1/requests', [
            'type' => 'course',
            'title' => 'Course notifiée',
            'description' => 'Vérification notifications admin.',
            'public_zone' => 'Tokoin, Lomé',
            'budget_max_xof' => 30000,
            'deadline_at' => now()->addDays(2)->toISOString(),
        ])->assertCreated();
        $requestId = $reqRes->json('data.id');

        Sanctum::actingAs($provider);
        $offerRes = $this->postJson("/api/v1/requests/{$requestId}/offers", [
            'amount_xof' => 20000,
            'estimated_delay_hours' => 12,
            'proposal_note' => 'Disponible pour effectuer la course.',
        ])->assertCreated();
        $offerId = $offerRes->json('data.id');

        Sanctum::actingAs($client);
        $acceptRes = $this->postJson("/api/v1/offers/{$offerId}/accept")->assertOk();
        $missionId = $acceptRes->json('mission.id');
        $paymentId = $acceptRes->json('payment.id');

        $this->postJson("/api/v1/payments/{$paymentId}/initiate", ['method' => 'mobile_money'])->assertOk();

        // Alerte contact dans le chat -> notifie admin + responsable
        Sanctum::actingAs($provider);
        $this->postJson("/api/v1/missions/{$missionId}/messages", [
            'body' => 'Ecrivez moi sur WhatsApp 90112233 svp',
        ])->assertCreated();

        // Ouverture de litige -> notifie admin + responsable
        Sanctum::actingAs($client);
        $this->postJson('/api/v1/moderation/disputes', [
            'payment_id' => $paymentId,
            'mission_id' => $missionId,
            'reason' => 'Colis endommagé lors de la livraison.',
        ])->assertCreated();

        Sanctum::actingAs($admin);
        $adminNotifTitles = array_column(
            $this->getJson('/api/v1/notifications')->assertOk()->json('data'),
            'title'
        );
        $this->assertContains('Nouvel intervenant à valider', $adminNotifTitles);
        $this->assertContains('Pièce KYC déposée', $adminNotifTitles);
        $this->assertContains('Paiement sécurisé en séquestre', $adminNotifTitles);
        $this->assertContains('Alerte contact détecté', $adminNotifTitles);
        $this->assertContains('Nouveau litige ouvert', $adminNotifTitles);

        Sanctum::actingAs($responsable);
        $respNotifTitles = array_column(
            $this->getJson('/api/v1/notifications')->assertOk()->json('data'),
            'title'
        );
        $this->assertContains('Alerte contact détecté', $respNotifTitles);
        $this->assertContains('Nouveau litige ouvert', $respNotifTitles);
        $this->assertNotContains('Paiement sécurisé en séquestre', $respNotifTitles);

        // Vérifie que les totaux récoltés reflètent le séquestre/frais
        Sanctum::actingAs($admin);
        $summary = $this->getJson('/api/v1/admin/ledger')->assertOk()->json('summary');
        $this->assertIsInt($summary['collected_fees_xof']);
        $this->assertIsInt($summary['escrowed_volume_xof']);
        $this->assertGreaterThanOrEqual(20000, $summary['escrowed_volume_xof']);
    }

    public function test_spa_security_guards_reject_self_confirm_invalid_otp_and_assigned_request_edit(): void
    {
        $client = User::where('email', 'akouvi.montreal@example.test')->firstOrFail();
        $provider = User::where('email', 'koffi.lome@example.test')->firstOrFail();

        Sanctum::actingAs($client);
        $reqRes = $this->postJson('/api/v1/requests', [
            'type' => 'course',
            'title' => 'Courses sécurité',
            'description' => 'Test garde-fous sécurité.',
            'public_zone' => 'Tokoin, Lomé',
            'budget_max_xof' => 25000,
            'deadline_at' => now()->addDays(2)->toISOString(),
        ])->assertCreated();
        $requestId = $reqRes->json('data.id');

        Sanctum::actingAs($provider);
        $offerRes = $this->postJson("/api/v1/requests/{$requestId}/offers", [
            'amount_xof' => 22000,
            'estimated_delay_hours' => 12,
            'proposal_note' => 'Disponible pour effectuer la course rapidement.',
        ])->assertCreated();
        $offerId = $offerRes->json('data.id');

        Sanctum::actingAs($client);
        $acceptRes = $this->postJson("/api/v1/offers/{$offerId}/accept")->assertOk();
        $missionId = $acceptRes->json('mission.id');
        $paymentId = $acceptRes->json('payment.id');

        // Une demande attribuée ne peut plus être modifiée ou annulée via updateRequest
        $this->patchJson("/api/v1/requests/{$requestId}", ['status' => 'cancelled'])
            ->assertStatus(409);

        // Client finance le séquestre
        $this->postJson("/api/v1/payments/{$paymentId}/initiate", ['method' => 'mobile_money'])
            ->assertOk()
            ->assertJsonPath('data.state', 'escrowed');

        // Un intervenant ne peut pas clôturer sa mission lui-même via /steps
        Sanctum::actingAs($provider);
        $this->postJson("/api/v1/missions/{$missionId}/steps", [
            'step_status' => 'confirmed',
        ])->assertStatus(422);

        // Un code OTP bidon ne peut pas libérer le séquestre
        Sanctum::actingAs($client);
        $this->postJson("/api/v1/payments/{$paymentId}/confirm-release", [
            'otp' => '0000',
        ])->assertStatus(422);

        // Un intervenant en attente de validation (Ama) ne peut pas soumettre d'offre
        $pendingProvider = User::where('email', 'ama.lome@example.test')->firstOrFail();
        $openReq = \App\Models\ServiceRequest::where('status', 'ouverte')->firstOrFail();
        Sanctum::actingAs($pendingProvider);
        $this->postJson("/api/v1/requests/{$openReq->id}/offers", [
            'amount_xof' => 20000,
            'estimated_delay_hours' => 12,
            'proposal_note' => 'Offre d un compte en attente de validation.',
        ])->assertForbidden();
    }

    public function test_sensitive_data_encrypted_at_rest_and_xss_media_urls_blocked(): void
    {
        $client = User::where('email', 'akouvi.montreal@example.test')->firstOrFail();
        $provider = User::where('email', 'koffi.lome@example.test')->firstOrFail();

        // 1. Rejet des payloads XSS/SVG sur KYC, demandes et messages
        Sanctum::actingAs($provider);
        $this->postJson('/api/v1/auth/kyc', [
            'documentPreview' => 'data:image/svg+xml;base64,PHN2Zz4=',
            'fileName' => 'evil.svg',
        ])->assertStatus(422);

        $this->postJson('/api/v1/auth/kyc', [
            'documentPreview' => 'data:image/png;base64,AAAA',
            'fileName' => 'cni-koffi.png',
        ])->assertOk();

        $kycPath = $provider->fresh()->providerProfile->identity_document_path;
        $storedKyc = \Illuminate\Support\Facades\Storage::disk('local')->get($kycPath);
        $this->assertStringNotContainsString('data:image/png;base64,AAAA', $storedKyc);

        Sanctum::actingAs($client);
        $this->postJson('/api/v1/requests', [
            'type' => 'course',
            'title' => 'Course XSS',
            'description' => 'Test URL photo',
            'public_zone' => 'Tokoin',
            'budget_max_xof' => 15000,
            'deadline_at' => now()->addDays(2)->toISOString(),
            'photos' => ['javascript:alert(1)'],
        ])->assertStatus(422);

        // 2. Chiffrement au repos de l'adresse exacte, du code remise et des messages/sauvegardes
        $reqRes = $this->postJson('/api/v1/requests', [
            'type' => 'course',
            'title' => 'Course confidentielle',
            'description' => 'Livraison sécurisée.',
            'public_zone' => 'Tokoin, Lomé',
            'private_location' => 'Villa 99, Impasse secrète',
            'budget_max_xof' => 25000,
            'deadline_at' => now()->addDays(2)->toISOString(),
        ])->assertCreated();
        $reqId = $reqRes->json('data.id');

        $rawAddress = \Illuminate\Support\Facades\DB::table('requests')->where('id', $reqId)->value('house_address');
        $this->assertNotSame('Villa 99, Impasse secrète', $rawAddress);

        $mission = Mission::firstOrFail();
        $rawCode = \Illuminate\Support\Facades\DB::table('missions')->where('id', $mission->id)->value('delivery_code_preview');
        if ($rawCode !== null) {
            $this->assertNotSame($mission->delivery_code_preview, $rawCode);
        }

        // 3. Blocage après 5 tentatives de code de remise invalides
        Sanctum::actingAs($provider);
        for ($i = 0; $i < 4; $i++) {
            $this->postJson("/api/v1/missions/{$mission->id}/confirm-delivery", [
                'delivery_code' => '000000',
            ])->assertStatus(422);
        }
        $this->postJson("/api/v1/missions/{$mission->id}/confirm-delivery", [
            'delivery_code' => '000000',
        ])->assertStatus(429);
    }
}
