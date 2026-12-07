<?php

namespace Tests\Feature;

use App\Models\Alert;
use App\Models\Dispute;
use App\Models\Mission;
use App\Models\Offer;
use App\Models\ProviderProfile;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BackofficeTest extends TestCase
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

    private function createMission(): array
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
            'price' => 20000,
            'estimated_days' => 1,
            'status' => 'acceptee',
        ]);

        $mission = Mission::create([
            'offer_id' => $offer->id,
            'service_request_id' => $request->id,
            'provider_id' => $provider->id,
            'status' => 'en_cours',
        ]);

        return [$client, $provider, $mission];
    }

    public function test_responsable_can_list_alerts_with_filters(): void
    {
        [$client, , $mission] = $this->createMission();

        Alert::create([
            'type' => 'contact_detecte',
            'user_id' => $client->id,
            'mission_id' => $mission->id,
            'status' => 'ouverte',
        ]);

        Alert::create([
            'type' => 'contact_detecte',
            'user_id' => $client->id,
            'status' => 'traitee',
        ]);

        $responsable = $this->createUserWithRole('responsable');
        Sanctum::actingAs($responsable);

        $this->getJson('/api/alerts')->assertOk()->assertJsonCount(2, 'data.data');
        $this->getJson('/api/alerts?status=ouverte')->assertOk()->assertJsonCount(1, 'data.data');
        $this->getJson('/api/alerts?status=invalide')->assertUnprocessable();
    }

    public function test_client_cannot_access_alerts(): void
    {
        [$client] = $this->createMission();

        Sanctum::actingAs($client);

        $this->getJson('/api/alerts')->assertForbidden();
    }

    public function test_responsable_can_update_alert_status(): void
    {
        $alert = Alert::create([
            'type' => 'contact_detecte',
            'status' => 'ouverte',
            'details' => ['context' => 'message'],
        ]);

        $responsable = $this->createUserWithRole('responsable');
        Sanctum::actingAs($responsable);

        $this->putJson("/api/alerts/{$alert->id}", ['status' => 'en_cours'])
            ->assertOk()
            ->assertJsonPath('data.status', 'en_cours');

        $this->putJson("/api/alerts/{$alert->id}", [
            'status' => 'traitee',
        ])->assertOk()->assertJsonPath('data.status', 'traitee');

        $alert->refresh();
        $this->assertSame($responsable->id, $alert->resolved_by);
        $this->assertNotNull($alert->resolved_at);

        $this->putJson("/api/alerts/{$alert->id}", ['status' => 'en_cours'])
            ->assertConflict();
    }

    public function test_participant_can_open_dispute(): void
    {
        [$client, $provider, $mission] = $this->createMission();

        Sanctum::actingAs($client);

        $response = $this->postJson("/api/missions/{$mission->id}/disputes", [
            'reason' => 'Le travail n\'a pas été réalisé correctement.',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.status', 'ouverte')
            ->assertJsonPath('data.mission_id', $mission->id)
            ->assertJsonPath('data.opened_by', $client->id);

        Sanctum::actingAs($provider);
        $this->postJson("/api/missions/{$mission->id}/disputes", [
            'reason' => 'Le client refuse de payer.',
        ])->assertConflict();
    }

    public function test_outsider_cannot_open_or_list_disputes(): void
    {
        [, , $mission] = $this->createMission();

        $intruder = $this->createUserWithRole('client');
        Sanctum::actingAs($intruder);

        $this->postJson("/api/missions/{$mission->id}/disputes", [
            'reason' => 'Tentative de litige non autorisée.',
        ])->assertNotFound();

        $this->getJson("/api/missions/{$mission->id}/disputes")->assertNotFound();
    }

    public function test_dispute_reason_is_validated(): void
    {
        [$client, , $mission] = $this->createMission();

        Sanctum::actingAs($client);

        $this->postJson("/api/missions/{$mission->id}/disputes", [
            'reason' => 'court',
        ])->assertUnprocessable()->assertJsonValidationErrors('reason');
    }

    public function test_responsable_lists_and_resolves_disputes(): void
    {
        [$client, , $mission] = $this->createMission();

        Sanctum::actingAs($client);
        $disputeId = $this->postJson("/api/missions/{$mission->id}/disputes", [
            'reason' => 'Prestation non conforme au devis initial.',
        ])->json('data.id');

        $responsable = $this->createUserWithRole('responsable');
        Sanctum::actingAs($responsable);

        $this->getJson('/api/disputes')
            ->assertOk()
            ->assertJsonCount(1, 'data.data');

        // Résolution sans texte : refusée
        $this->putJson("/api/disputes/{$disputeId}", ['status' => 'resolue'])
            ->assertUnprocessable();

        // Passage en cours
        $this->putJson("/api/disputes/{$disputeId}", ['status' => 'en_cours'])
            ->assertOk()
            ->assertJsonPath('data.status', 'en_cours');

        // Résolution finale
        $this->putJson("/api/disputes/{$disputeId}", [
            'status' => 'resolue',
            'resolution' => 'Remboursement partiel convenu entre les parties.',
        ])->assertOk()->assertJsonPath('data.status', 'resolue');

        $dispute = Dispute::findOrFail($disputeId);
        $this->assertSame($responsable->id, $dispute->resolved_by);
        $this->assertNotNull($dispute->resolved_at);

        $this->putJson("/api/disputes/{$disputeId}", ['status' => 'en_cours'])
            ->assertConflict();
    }

    public function test_client_cannot_access_dispute_management(): void
    {
        [$client] = $this->createMission();

        Sanctum::actingAs($client);

        $this->getJson('/api/disputes')->assertForbidden();
        $this->getJson('/api/alerts')->assertForbidden();
    }

    public function test_guest_cannot_access_backoffice(): void
    {
        $this->getJson('/api/alerts')->assertUnauthorized();
        $this->getJson('/api/disputes')->assertUnauthorized();
    }
}
