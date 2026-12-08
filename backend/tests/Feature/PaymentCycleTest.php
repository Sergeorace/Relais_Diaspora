<?php

namespace Tests\Feature;

use App\Models\Mission;
use App\Models\Offer;
use App\Models\Payment;
use App\Models\PaymentEntry;
use App\Models\ProviderProfile;
use App\Models\Role;
use App\Models\User;
use App\Services\PaymentStateMachine;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\Sanctum;
use LogicException;
use Tests\TestCase;

class PaymentCycleTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([
            RoleSeeder::class,
            PermissionSeeder::class,
            RolePermissionSeeder::class,
        ]);
    }

    private function createUserWithRole(string $slug): User
    {
        $user = User::factory()->create();

        $user->roles()->attach(
            Role::where('slug', $slug)->firstOrFail()
        );

        return $user;
    }

    private function createMission(string $status = 'en_cours', int $price = 25000): array
    {
        $client = $this->createUserWithRole('client');

        $request = $client->serviceRequests()->create([
            'type' => 'service',
            'title' => 'Mission test',
            'description' => 'Description de la mission.',
            'service_category' => 'Ménage',
            'service_appointment' => now()->addDay(),
            'status' => 'attribuee',
        ]);

        $provider = $this->createUserWithRole('prestataire');

        ProviderProfile::create([
            'user_id' => $provider->id,
            'status' => 'valide',
        ]);

        $offer = Offer::create([
            'service_request_id' => $request->id,
            'provider_id' => $provider->id,
            'description' => 'Offre acceptée.',
            'price' => $price,
            'estimated_days' => 1,
            'status' => 'acceptee',
        ]);

        $mission = Mission::create([
            'offer_id' => $offer->id,
            'service_request_id' => $request->id,
            'provider_id' => $provider->id,
            'status' => $status,
        ]);

        return [$client, $provider, $mission];
    }

    private function createPayment(array $users = []): Payment
    {
        [$client, $provider, $mission] = $this->createMission('en_cours');

        Sanctum::actingAs($client);
        $this->postJson("/api/missions/{$mission->id}/payments")->assertCreated();

        return Payment::firstOrFail();
    }

    private function webhook(array $payload, ?string $secret = null, ?int $timestamp = null): TestResponse
    {
        $timestamp ??= now()->getTimestamp();
        $body = json_encode($payload);
        $signature = hash_hmac(
            'sha256',
            $timestamp.'.'.$body,
            $secret ?? (string) config('payment.webhook_secret')
        );

        return $this->call(
            'POST',
            '/api/webhooks/psp',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_X_PSP_TIMESTAMP' => (string) $timestamp,
                'HTTP_X_PSP_SIGNATURE' => $signature,
            ],
            $body
        );
    }

    // ---------------------------------------------------------------
    // Webhook : signature et horodatage
    // ---------------------------------------------------------------

    public function test_webhook_rejects_missing_signature(): void
    {
        $this->postJson('/api/webhooks/psp', [
            'reference' => 'SIM-X',
            'event' => 'funds_confirmed',
        ])->assertUnauthorized();
    }

    public function test_webhook_rejects_invalid_signature(): void
    {
        $payment = $this->createPayment();
        $payment->update(['status' => Payment::STATUS_ATTENTE_FONDS]);

        $this->webhook(
            ['reference' => $payment->reference, 'event' => 'funds_confirmed'],
            'mauvais-secret'
        )->assertUnauthorized();

        $this->assertSame(Payment::STATUS_ATTENTE_FONDS, $payment->fresh()->status);
    }

    public function test_webhook_rejects_stale_timestamp(): void
    {
        $payment = $this->createPayment();

        $this->webhook(
            ['reference' => $payment->reference, 'event' => 'funds_confirmed'],
            null,
            now()->subMinutes(10)->getTimestamp()
        )->assertUnauthorized();
    }

    public function test_webhook_unknown_reference_returns_404(): void
    {
        $this->webhook([
            'reference' => 'SIM-INCONNU',
            'event' => 'funds_confirmed',
        ])->assertNotFound();
    }

    // ---------------------------------------------------------------
    // Machine à états et idempotence
    // ---------------------------------------------------------------

    public function test_unexpected_transition_is_refused(): void
    {
        $payment = $this->createPayment();
        // Paiement en "sequestre" : un second funds_confirmed est sans effet.
        $this->assertSame(Payment::STATUS_SEQUESTRE, $payment->status);

        $response = $this->webhook([
            'reference' => $payment->reference,
            'event' => 'funds_confirmed',
            'event_id' => 'evt-1',
        ])->assertOk();

        $this->assertFalse($response->json('data.applied'));
        $this->assertSame('unexpected_state', $response->json('data.reason'));

        // La transition directe interdite est refusée.
        $this->expectException(\Symfony\Component\HttpKernel\Exception\HttpException::class);

        app(PaymentStateMachine::class)->transition(
            $payment,
            Payment::STATUS_CLOTURE,
            'test'
        );
    }

    public function test_replayed_webhook_produces_single_effect(): void
    {
        config(['payment.simulator_scenario' => 'delay']);

        $payment = $this->createPayment();
        $this->assertSame(Payment::STATUS_ATTENTE_FONDS, $payment->status);

        $payload = [
            'reference' => $payment->reference,
            'event' => 'funds_confirmed',
            'event_id' => 'evt-replay-1',
        ];

        $this->webhook($payload)->assertOk()
            ->assertJsonPath('data.applied', true);

        // Rejeu exact (même event_id) : aucun effet supplémentaire.
        $this->webhook($payload)->assertOk()
            ->assertJsonPath('data.applied', false)
            ->assertJsonPath('data.reason', 'duplicate_event');

        // Rejeu sans event_id mais état déjà dépassé : sans effet.
        $this->webhook([
            'reference' => $payment->reference,
            'event' => 'funds_confirmed',
        ])->assertOk()
            ->assertJsonPath('data.applied', false);

        $this->assertSame(1, $payment->entries()
            ->where('type', 'webhook')
            ->where('to_status', Payment::STATUS_SEQUESTRE)
            ->count());
    }

    public function test_failure_scenario_marks_payment_failed(): void
    {
        config(['payment.simulator_scenario' => 'failure']);

        $payment = $this->createPayment();

        $this->assertSame(Payment::STATUS_ECHEC, $payment->status);
    }

    public function test_delay_scenario_waits_for_webhook(): void
    {
        config(['payment.simulator_scenario' => 'delay']);

        $payment = $this->createPayment();
        $this->assertSame(Payment::STATUS_ATTENTE_FONDS, $payment->status);

        $this->webhook([
            'reference' => $payment->reference,
            'event' => 'funds_confirmed',
            'event_id' => 'evt-delay-1',
        ])->assertOk()->assertJsonPath('data.applied', true);

        $this->assertSame(Payment::STATUS_SEQUESTRE, $payment->fresh()->status);
        $this->assertNotNull($payment->fresh()->paid_at);
    }

    public function test_replay_scenario_applies_webhook_twice_safely(): void
    {
        config(['payment.simulator_scenario' => 'replay']);

        $payment = $this->createPayment();

        $this->assertSame(Payment::STATUS_SEQUESTRE, $payment->status);
        $this->assertSame(1, $payment->entries()
            ->where('type', 'webhook')
            ->where('to_status', Payment::STATUS_SEQUESTRE)
            ->count());
    }

    // ---------------------------------------------------------------
    // Journal immuable
    // ---------------------------------------------------------------

    public function test_payment_entries_cannot_be_modified(): void
    {
        $payment = $this->createPayment();
        $entry = $payment->entries()->firstOrFail();

        $this->expectException(LogicException::class);

        $entry->update(['to_status' => 'hack']);
    }

    public function test_payment_entries_cannot_be_deleted(): void
    {
        $payment = $this->createPayment();
        $entry = $payment->entries()->firstOrFail();

        $this->expectException(LogicException::class);
        $entry->delete();
    }

    // ---------------------------------------------------------------
    // Litiges (CDC 04B)
    // ---------------------------------------------------------------

    public function test_dispute_from_sequestre_then_release_by_manager(): void
    {
        [$client, $provider, $mission] = $this->createMission();
        $manager = $this->createUserWithRole('responsable');

        Sanctum::actingAs($client);
        $this->postJson("/api/missions/{$mission->id}/payments")->assertCreated();
        $payment = Payment::firstOrFail();

        $this->postJson("/api/payments/{$payment->id}/dispute", [
            'reason' => 'Le prestataire n\'est pas encore intervenu.',
        ])->assertCreated();

        $this->assertSame(Payment::STATUS_CONTESTE, $payment->fresh()->status);
        $this->assertNotNull($payment->fresh()->disputed_at);

        Sanctum::actingAs($manager);
        $this->postJson("/api/payments/{$payment->id}/resolve-dispute", [
            'decision' => 'release',
            'resolution' => 'Prestation vérifiée, versement autorisé.',
        ])->assertOk();

        $payment->refresh();
        $this->assertSame(Payment::STATUS_CLOTURE, $payment->status);
        $this->assertSame($manager->id, $payment->resolved_by);
        $this->assertNotNull($payment->receipt_reference);
    }

    public function test_dispute_resolution_can_refund(): void
    {
        [$client, , $mission] = $this->createMission();
        $manager = $this->createUserWithRole('responsable');

        Sanctum::actingAs($client);
        $this->postJson("/api/missions/{$mission->id}/payments")->assertCreated();
        $payment = Payment::firstOrFail();

        $this->postJson("/api/payments/{$payment->id}/dispute", [
            'reason' => 'Prestation non conforme au devis initial.',
        ])->assertCreated();

        Sanctum::actingAs($manager);
        $this->postJson("/api/payments/{$payment->id}/resolve-dispute", [
            'decision' => 'refund',
            'resolution' => 'Remboursement intégral décidé.',
        ])->assertOk();

        $this->assertSame(Payment::STATUS_REMBOURSE, $payment->fresh()->status);
        $this->assertNotNull($payment->fresh()->refunded_at);
    }

    public function test_dispute_requires_participation(): void
    {
        $payment = $this->createPayment();

        $intruder = $this->createUserWithRole('client');
        Sanctum::actingAs($intruder);

        $this->postJson("/api/payments/{$payment->id}/dispute", [
            'reason' => 'Tentative de contestation frauduleuse.',
        ])->assertNotFound();
    }

    public function test_dispute_from_attente_confirmation_requires_72h_delay(): void
    {
        config(['payment.dispute_delay_hours' => 72]);

        [$client, $provider, $mission] = $this->createMission('attente_confirmation');
        $mission->update(['proof_path' => 'proofs/test.jpg']);

        Sanctum::actingAs($client);
        $this->postJson("/api/missions/{$mission->id}/payments")->assertCreated();
        $payment = Payment::firstOrFail();

        $handoverCode = $this->postJson("/api/missions/{$mission->id}/handover-code")
            ->json('data.code');

        Sanctum::actingAs($provider);
        $this->postJson("/api/missions/{$mission->id}/verify-handover", [
            'code' => $handoverCode,
        ])->assertOk();

        $this->postJson("/api/payments/{$payment->id}/request-confirmation")->assertOk();
        $this->assertSame(Payment::STATUS_ATTENTE_CONFIRMATION, $payment->fresh()->status);

        // Trop tôt : le délai de 72 h n'est pas dépassé.
        Sanctum::actingAs($client);
        $this->postJson("/api/payments/{$payment->id}/dispute", [
            'reason' => 'Je n\'ai toujours pas reçu le versement.',
        ])->assertConflict();

        // Après le délai paramétrable : contestation acceptée.
        $payment->update(['attente_confirmation_at' => now()->subHours(73)]);

        $this->postJson("/api/payments/{$payment->id}/dispute", [
            'reason' => 'Je n\'ai toujours pas reçu le versement.',
        ])->assertCreated();

        $this->assertSame(Payment::STATUS_CONTESTE, $payment->fresh()->status);
    }

    public function test_dispute_not_allowed_from_other_states(): void
    {
        $payment = $this->createPayment();
        // versement_envoye : contestation non prévue par le CDC.
        $payment->update(['status' => Payment::STATUS_VERSEMENT_ENVOYE]);

        Sanctum::actingAs($payment->payer);

        $this->postJson("/api/payments/{$payment->id}/dispute", [
            'reason' => 'Tentative de contestation hors délai prévu.',
        ])->assertConflict();
    }

    // ---------------------------------------------------------------
    // Confirmations et droits d'accès
    // ---------------------------------------------------------------

    public function test_only_payee_can_request_confirmation(): void
    {
        [$client, $provider, $mission] = $this->createMission('attente_confirmation');
        $mission->update(['proof_path' => 'proofs/test.jpg']);

        Sanctum::actingAs($client);
        $this->postJson("/api/missions/{$mission->id}/payments")->assertCreated();
        $payment = Payment::firstOrFail();

        $handoverCode = $this->postJson("/api/missions/{$mission->id}/handover-code")
            ->json('data.code');

        Sanctum::actingAs($provider);
        $this->postJson("/api/missions/{$mission->id}/verify-handover", [
            'code' => $handoverCode,
        ])->assertOk();

        // Le payeur ne peut pas demander la confirmation à la place du payeur.
        Sanctum::actingAs($client);
        $this->postJson("/api/payments/{$payment->id}/request-confirmation")
            ->assertNotFound();

        Sanctum::actingAs($provider);
        $this->postJson("/api/payments/{$payment->id}/request-confirmation")
            ->assertOk();
    }

    public function test_outsider_cannot_view_payment_details(): void
    {
        $payment = $this->createPayment();

        $intruder = $this->createUserWithRole('client');
        Sanctum::actingAs($intruder);

        $this->getJson("/api/payments/{$payment->id}")->assertNotFound();
    }

    public function test_payment_detail_exposes_ledger_entries(): void
    {
        [$client, , $mission] = $this->createMission();

        Sanctum::actingAs($client);
        $this->postJson("/api/missions/{$mission->id}/payments")->assertCreated();
        $payment = Payment::firstOrFail();

        $this->getJson("/api/payments/{$payment->id}")
            ->assertOk()
            ->assertJsonStructure(['data' => ['entries']]);

        $this->assertGreaterThanOrEqual(2, $payment->entries()->count());
    }

    public function test_otp_code_expires(): void
    {
        [$client, $provider, $mission] = $this->createMission('attente_confirmation');
        $mission->update(['proof_path' => 'proofs/test.jpg']);

        Sanctum::actingAs($client);
        $this->postJson("/api/missions/{$mission->id}/payments")->assertCreated();
        $payment = Payment::firstOrFail();

        $handoverCode = $this->postJson("/api/missions/{$mission->id}/handover-code")
            ->json('data.code');

        Sanctum::actingAs($provider);
        $this->postJson("/api/missions/{$mission->id}/verify-handover", [
            'code' => $handoverCode,
        ])->assertOk();

        $otp = $this->postJson("/api/payments/{$payment->id}/request-confirmation")
            ->json('data.confirmation_code');

        $payment->update([
            'confirmation_code_expires_at' => now()->subMinute(),
        ]);

        $this->postJson("/api/payments/{$payment->id}/confirm-receipt", [
            'code' => $otp,
        ])->assertStatus(410);
    }
}
