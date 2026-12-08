<?php

namespace Tests\Feature;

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

class MissionStatusTest extends TestCase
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
            'price' => 20000,
            'estimated_days' => 1,
            'status' => 'acceptee',
        ]);

        $mission = Mission::create([
            'offer_id' => $offer->id,
            'service_request_id' => $request->id,
            'provider_id' => $provider->id,
            'status' => $status,
        ]);

        return [$client, $provider, $request, $mission];
    }

    public function test_provider_can_declare_en_route(): void
    {
        [, $provider, , $mission] = $this->createMission('en_cours');

        Sanctum::actingAs($provider);

        $response = $this->putJson("/api/missions/{$mission->id}/en-route");

        $response->assertOk();
        $this->assertSame('en_route', $mission->fresh()->status);
    }

    public function test_en_route_rejected_from_wrong_status(): void
    {
        [, $provider, , $mission] = $this->createMission('en_attente');

        Sanctum::actingAs($provider);

        $this->putJson("/api/missions/{$mission->id}/en-route")->assertStatus(409);
    }

    public function test_other_provider_cannot_declare_en_route(): void
    {
        [, , , $mission] = $this->createMission('en_cours');

        $intruder = $this->createUserWithRole('prestataire');

        ProviderProfile::create([
            'user_id' => $intruder->id,
            'status' => 'valide',
        ]);

        Sanctum::actingAs($intruder);

        $this->putJson("/api/missions/{$mission->id}/en-route")->assertNotFound();
    }

    public function test_client_cannot_declare_en_route(): void
    {
        [$client, , , $mission] = $this->createMission('en_cours');

        Sanctum::actingAs($client);

        $this->putJson("/api/missions/{$mission->id}/en-route")->assertForbidden();
    }

    public function test_mission_can_be_completed_from_en_route(): void
    {
        [, $provider, , $mission] = $this->createMission('en_route');

        $mission->update([
            'proof_path' => 'mission-proofs/'.$mission->id.'/preuve.jpg',
        ]);

        Sanctum::actingAs($provider);

        $response = $this->putJson("/api/missions/{$mission->id}/complete");

        $response->assertOk();
        $this->assertSame('attente_confirmation', $mission->fresh()->status);
    }

    public function test_client_can_cancel_running_mission(): void
    {
        [$client, , $request, $mission] = $this->createMission('en_cours');

        Sanctum::actingAs($client);

        $response = $this->putJson("/api/missions/{$mission->id}/cancel");

        $response->assertOk();

        $this->assertSame('annulee', $mission->fresh()->status);
        $this->assertSame('annulee', $request->fresh()->status);
    }

    public function test_provider_can_cancel_pending_mission(): void
    {
        [, $provider, $request, $mission] = $this->createMission('en_attente');

        Sanctum::actingAs($provider);

        $response = $this->putJson("/api/missions/{$mission->id}/cancel");

        $response->assertOk();

        $this->assertSame('annulee', $mission->fresh()->status);
        $this->assertSame('annulee', $request->fresh()->status);
    }

    public function test_unrelated_user_cannot_cancel_mission(): void
    {
        [, , , $mission] = $this->createMission('en_cours');

        $intruder = $this->createUserWithRole('client');

        Sanctum::actingAs($intruder);

        $this->putJson("/api/missions/{$mission->id}/cancel")->assertNotFound();
    }

    public function test_mission_cannot_be_cancelled_after_confirmation_pending(): void
    {
        [$client, , , $mission] = $this->createMission('attente_confirmation');

        Sanctum::actingAs($client);

        $this->putJson("/api/missions/{$mission->id}/cancel")->assertStatus(409);
    }

    public function test_finished_mission_cannot_be_cancelled(): void
    {
        [$client, , , $mission] = $this->createMission('terminee');

        Sanctum::actingAs($client);

        $this->putJson("/api/missions/{$mission->id}/cancel")->assertStatus(409);
    }

    public function test_guest_cannot_cancel_or_declare_en_route(): void
    {
        [, , , $mission] = $this->createMission('en_cours');

        $this->putJson("/api/missions/{$mission->id}/cancel")->assertUnauthorized();
        $this->putJson("/api/missions/{$mission->id}/en-route")->assertUnauthorized();
    }
}
