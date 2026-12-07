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
use Firebase\JWT\JWT;
use Firebase\JWT\Key;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CallTokenTest extends TestCase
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

        return [$client, $provider, $mission];
    }

    public function test_client_can_get_call_token(): void
    {
        [$client, , $mission] = $this->createMission();

        Sanctum::actingAs($client);

        $response = $this->postJson("/api/missions/{$mission->id}/call/token");

        $response->assertOk()
            ->assertJsonPath('data.room', "mission-{$mission->id}")
            ->assertJsonPath('data.identity', "m{$mission->id}-client")
            ->assertJsonPath('data.url', 'ws://localhost:7880')
            ->assertJsonPath('data.expires_in', 300);

        $token = $response->json('data.token');

        $this->assertNotEmpty($token);

        $payload = JWT::decode(
            $token,
            new Key('test-livekit-api-secret-0123456789abcdef', 'HS256')
        );

        $this->assertSame('test-api-key', $payload->iss);
        // Identité pseudonyme : ni l'id utilisateur ni son nom réel.
        $this->assertSame("m{$mission->id}-client", $payload->sub);
        $this->assertSame('Client', $payload->name);
        $this->assertNotSame((string) $client->id, $payload->sub);
        $this->assertNotSame($client->name, $payload->name);
        $this->assertTrue($payload->video->roomJoin);
        $this->assertSame("mission-{$mission->id}", $payload->video->room);
        $this->assertFalse($payload->video->roomRecord);
        $this->assertFalse($payload->video->recorder);
        // Appel vidéo : sources caméra et micro autorisées.
        $this->assertContains('camera', $payload->video->sources);
        $this->assertContains('microphone', $payload->video->sources);
        $this->assertGreaterThan(time(), $payload->exp);
        $this->assertLessThanOrEqual(time() + 310, $payload->exp);
    }

    public function test_provider_can_get_call_token(): void
    {
        [, $provider, $mission] = $this->createMission();

        Sanctum::actingAs($provider);

        $this->postJson("/api/missions/{$mission->id}/call/token")
            ->assertOk()
            ->assertJsonPath('data.room', "mission-{$mission->id}")
            ->assertJsonPath('data.identity', "m{$mission->id}-provider");
    }

    public function test_outsider_cannot_get_call_token(): void
    {
        [, , $mission] = $this->createMission();

        $intruder = $this->createUserWithRole('client');

        Sanctum::actingAs($intruder);

        $this->postJson("/api/missions/{$mission->id}/call/token")
            ->assertNotFound();
    }

    public function test_finished_or_cancelled_mission_rejects_call(): void
    {
        [$client, , $finished] = $this->createMission('terminee');
        [, , $cancelled] = $this->createMission('annulee');

        Sanctum::actingAs($client);

        $this->postJson("/api/missions/{$finished->id}/call/token")
            ->assertConflict();

        Sanctum::actingAs(User::findOrFail($cancelled->serviceRequest->user_id));

        $this->postJson("/api/missions/{$cancelled->id}/call/token")
            ->assertConflict();
    }

    public function test_guest_cannot_get_call_token(): void
    {
        [, , $mission] = $this->createMission();

        $this->postJson("/api/missions/{$mission->id}/call/token")
            ->assertUnauthorized();
    }

    public function test_user_without_messages_permission_cannot_call(): void
    {
        [, , $mission] = $this->createMission();

        $responsable = $this->createUserWithRole('responsable');

        Sanctum::actingAs($responsable);

        $this->postJson("/api/missions/{$mission->id}/call/token")
            ->assertForbidden();
    }
}
