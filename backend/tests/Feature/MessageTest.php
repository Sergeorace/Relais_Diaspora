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

class MessageTest extends TestCase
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

    public function test_client_can_send_message(): void
    {
        [$client, , $mission] = $this->createMission();

        Sanctum::actingAs($client);

        $response = $this->postJson("/api/missions/{$mission->id}/messages", [
            'body' => 'Bonjour, quand pouvez-vous passer ?',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.body', 'Bonjour, quand pouvez-vous passer ?');

        $this->assertDatabaseHas('messages', [
            'mission_id' => $mission->id,
            'user_id' => $client->id,
        ]);
    }

    public function test_provider_can_send_message(): void
    {
        [, $provider, $mission] = $this->createMission();

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/messages", [
            'body' => 'Je passe demain matin.',
        ]);

        $response->assertCreated();
    }

    public function test_outsider_cannot_send_or_read_messages(): void
    {
        [, , $mission] = $this->createMission();

        $intruder = $this->createUserWithRole('client');

        Sanctum::actingAs($intruder);

        $this->postJson("/api/missions/{$mission->id}/messages", [
            'body' => 'Message non autorisé.',
        ])->assertNotFound();

        $this->getJson("/api/missions/{$mission->id}/messages")->assertNotFound();
    }

    public function test_guest_cannot_access_messages(): void
    {
        [, , $mission] = $this->createMission();

        $this->postJson("/api/missions/{$mission->id}/messages", [
            'body' => 'Test.',
        ])->assertUnauthorized();

        $this->getJson("/api/missions/{$mission->id}/messages")->assertUnauthorized();
    }

    public function test_message_body_is_validated(): void
    {
        [$client, , $mission] = $this->createMission();

        Sanctum::actingAs($client);

        $this->postJson("/api/missions/{$mission->id}/messages", [
            'body' => '',
        ])->assertUnprocessable()->assertJsonValidationErrors('body');

        $this->postJson("/api/missions/{$mission->id}/messages", [
            'body' => str_repeat('a', 2001),
        ])->assertUnprocessable()->assertJsonValidationErrors('body');
    }

    public function test_history_returns_messages_in_order_with_sender(): void
    {
        [$client, $provider, $mission] = $this->createMission();

        Sanctum::actingAs($client);
        $this->postJson("/api/missions/{$mission->id}/messages", [
            'body' => 'Premier message.',
        ])->assertCreated();

        Sanctum::actingAs($provider);
        $this->postJson("/api/missions/{$mission->id}/messages", [
            'body' => 'Réponse du prestataire.',
        ])->assertCreated();

        $response = $this->getJson("/api/missions/{$mission->id}/messages");

        $response->assertOk()
            ->assertJsonCount(2, 'data.data');

        $this->assertSame('Premier message.', $response->json('data.data.0.body'));
        $this->assertSame('Réponse du prestataire.', $response->json('data.data.1.body'));
        $this->assertArrayHasKey('name', $response->json('data.data.0.user'));
    }

    public function test_user_without_messages_permission_cannot_chat(): void
    {
        [, , $mission] = $this->createMission();

        $responsable = $this->createUserWithRole('responsable');

        Sanctum::actingAs($responsable);

        $this->postJson("/api/missions/{$mission->id}/messages", [
            'body' => 'Test modération.',
        ])->assertForbidden();
    }
}
