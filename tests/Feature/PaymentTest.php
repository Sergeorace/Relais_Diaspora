<?php

namespace Tests\Feature;

use App\Models\Mission;
use App\Models\Offer;
use App\Models\Payment;
use App\Models\ProviderProfile;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PaymentTest extends TestCase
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

    private function createMission(string $status = 'en_cours'): array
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
            'price' => 25000,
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

    public function test_client_can_initiate_escrow_payment(): void
    {
        [$client, $provider, $mission] = $this->createMission();

        Sanctum::actingAs($client);

        $response = $this->postJson("/api/missions/{$mission->id}/payments");

        $response->assertCreated()
            ->assertJsonPath('data.status', 'sequestre')
            ->assertJsonPath('data.amount', 25000)
            ->assertJsonPath('data.payer_id', $client->id)
            ->assertJsonPath('data.payee_id', $provider->id);

        $this->assertStringStartsWith('SIM-', $response->json('data.reference'));
        $this->assertNotNull($response->json('data.paid_at'));
    }

    public function test_second_active_payment_is_rejected(): void
    {
        [$client, , $mission] = $this->createMission();

        Sanctum::actingAs($client);

        $this->postJson("/api/missions/{$mission->id}/payments")->assertCreated();
        $this->postJson("/api/missions/{$mission->id}/payments")->assertConflict();

        $this->assertSame(1, Payment::count());
    }

    public function test_provider_or_outsider_cannot_pay(): void
    {
        [$client, $provider, $mission] = $this->createMission();

        Sanctum::actingAs($provider);
        $this->postJson("/api/missions/{$mission->id}/payments")->assertForbidden();

        $intruder = $this->createUserWithRole('client');
        Sanctum::actingAs($intruder);
        $this->postJson("/api/missions/{$mission->id}/payments")->assertNotFound();
    }

    public function test_finished_or_cancelled_mission_cannot_be_paid(): void
    {
        [$client, , $mission] = $this->createMission('terminee');

        Sanctum::actingAs($client);

        $this->postJson("/api/missions/{$mission->id}/payments")->assertConflict();
    }

    public function test_guest_and_unauthorized_users_cannot_pay(): void
    {
        [$client, , $mission] = $this->createMission();

        $this->postJson("/api/missions/{$mission->id}/payments")->assertUnauthorized();

        $provider = $this->createUserWithRole('prestataire');
        Sanctum::actingAs($provider);

        $this->postJson("/api/missions/{$mission->id}/payments")->assertForbidden();
    }

    public function test_participants_can_list_mission_payments(): void
    {
        [$client, $provider, $mission] = $this->createMission();

        Sanctum::actingAs($client);
        $this->postJson("/api/missions/{$mission->id}/payments")->assertCreated();

        $this->getJson("/api/missions/{$mission->id}/payments")
            ->assertOk()
            ->assertJsonCount(1, 'data');

        Sanctum::actingAs($provider);
        $this->getJson("/api/missions/{$mission->id}/payments")
            ->assertOk()
            ->assertJsonCount(1, 'data');
    }

    public function test_outsider_cannot_list_mission_payments(): void
    {
        [, , $mission] = $this->createMission();

        $intruder = $this->createUserWithRole('client');
        Sanctum::actingAs($intruder);

        $this->getJson("/api/missions/{$mission->id}/payments")->assertNotFound();
    }

    public function test_user_can_list_own_payments(): void
    {
        [$client, , $mission] = $this->createMission();

        Sanctum::actingAs($client);
        $this->postJson("/api/missions/{$mission->id}/payments")->assertCreated();

        $this->getJson('/api/payments')
            ->assertOk()
            ->assertJsonPath('data.total', 1);
    }

    public function test_payment_closes_via_provider_otp_after_handover(): void
    {
        [$client, $provider, $mission] = $this->createMission('attente_confirmation');
        $mission->update(['proof_path' => 'proofs/test.jpg']);

        Sanctum::actingAs($client);
        $this->postJson("/api/missions/{$mission->id}/payments")->assertCreated();

        $handoverCode = $this->postJson("/api/missions/{$mission->id}/handover-code")
            ->assertOk()
            ->json('data.code');

        Sanctum::actingAs($provider);
        $this->postJson("/api/missions/{$mission->id}/verify-handover", [
            'code' => $handoverCode,
        ])->assertOk();

        $payment = Payment::firstOrFail();
        $this->assertSame('versement_envoye', $payment->status);

        $response = $this->postJson("/api/payments/{$payment->id}/request-confirmation")
            ->assertOk();

        $otp = $response->json('data.confirmation_code');
        $this->assertSame('attente_confirmation', $payment->fresh()->status);

        $wrongCode = str_pad((string) (((int) $otp + 1) % 1000000), 6, '0', STR_PAD_LEFT);
        $this->postJson("/api/payments/{$payment->id}/confirm-receipt", [
            'code' => $wrongCode,
        ])->assertUnprocessable();

        $this->postJson("/api/payments/{$payment->id}/confirm-receipt", [
            'code' => $otp,
        ])->assertOk();

        $payment->refresh();
        $this->assertSame('cloture', $payment->status);
        $this->assertSame('RCPT-'.$payment->reference, $payment->receipt_reference);
        $this->assertNotNull($payment->released_at);
    }

    public function test_cancelling_mission_refunds_escrow(): void
    {
        [$client, , $mission] = $this->createMission('en_cours');

        Sanctum::actingAs($client);
        $this->postJson("/api/missions/{$mission->id}/payments")->assertCreated();

        $this->putJson("/api/missions/{$mission->id}/cancel")->assertOk();

        $this->assertDatabaseHas('payments', [
            'mission_id' => $mission->id,
            'status' => 'rembourse',
        ]);
    }
}
