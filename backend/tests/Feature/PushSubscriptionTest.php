<?php

namespace Tests\Feature;

use App\Models\Mission;
use App\Models\Offer;
use App\Models\ProviderProfile;
use App\Models\PushSubscription;
use App\Models\Role;
use App\Models\User;
use App\Services\WebPushService;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PushSubscriptionTest extends TestCase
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

    private function validPayload(): array
    {
        return [
            'endpoint' => 'https://push.example.com/send/abc123',
            'keys' => [
                'p256dh' => 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM=',
                'auth' => 'tBHItJI5svbpez7KI4CCXg==',
            ],
        ];
    }

    public function test_user_can_register_push_subscription(): void
    {
        $user = $this->createUserWithRole('client');

        Sanctum::actingAs($user);

        $response = $this->postJson('/api/push-subscriptions', $this->validPayload());

        $response->assertCreated()
            ->assertJsonPath('data.endpoint', 'https://push.example.com/send/abc123')
            ->assertJsonPath('data.user_id', $user->id);

        $this->assertDatabaseHas('push_subscriptions', [
            'user_id' => $user->id,
            'endpoint' => 'https://push.example.com/send/abc123',
        ]);
    }

    public function test_same_endpoint_updates_existing_subscription(): void
    {
        $user = $this->createUserWithRole('client');

        Sanctum::actingAs($user);

        $this->postJson('/api/push-subscriptions', $this->validPayload())->assertCreated();

        $payload = $this->validPayload();
        $payload['keys']['auth'] = 'newauthsecret==';

        $this->postJson('/api/push-subscriptions', $payload)->assertCreated();

        $this->assertSame(1, PushSubscription::count());
        $this->assertSame('newauthsecret==', PushSubscription::first()->auth);
    }

    public function test_subscription_payload_is_validated(): void
    {
        $user = $this->createUserWithRole('client');

        Sanctum::actingAs($user);

        $this->postJson('/api/push-subscriptions', [])->assertUnprocessable();

        $this->postJson('/api/push-subscriptions', [
            'endpoint' => 'not-a-url',
            'keys' => ['p256dh' => 'x', 'auth' => 'y'],
        ])->assertUnprocessable();
    }

    public function test_user_lists_only_own_subscriptions(): void
    {
        $user = $this->createUserWithRole('client');
        $other = $this->createUserWithRole('client');

        Sanctum::actingAs($user);
        $this->postJson('/api/push-subscriptions', $this->validPayload())->assertCreated();

        Sanctum::actingAs($other);
        $payload = $this->validPayload();
        $payload['endpoint'] = 'https://push.example.com/send/other';
        $this->postJson('/api/push-subscriptions', $payload)->assertCreated();

        $response = $this->getJson('/api/push-subscriptions');

        $response->assertOk()->assertJsonCount(1, 'data');
        $this->assertSame(
            'https://push.example.com/send/other',
            $response->json('data.0.endpoint')
        );
    }

    public function test_user_can_delete_own_subscription_only(): void
    {
        $user = $this->createUserWithRole('client');
        $other = $this->createUserWithRole('client');

        Sanctum::actingAs($user);
        $id = $this->postJson('/api/push-subscriptions', $this->validPayload())->json('data.id');

        Sanctum::actingAs($other);
        $this->deleteJson("/api/push-subscriptions/{$id}")->assertNotFound();

        Sanctum::actingAs($user);
        $this->deleteJson("/api/push-subscriptions/{$id}")->assertOk();

        $this->assertDatabaseMissing('push_subscriptions', ['id' => $id]);
    }

    public function test_guest_cannot_manage_subscriptions(): void
    {
        $this->postJson('/api/push-subscriptions', $this->validPayload())->assertUnauthorized();
        $this->getJson('/api/push-subscriptions')->assertUnauthorized();
    }

    public function test_message_triggers_push_to_other_participant(): void
    {
        [$client, $provider, $mission] = $this->createMission();

        $this->mock(WebPushService::class)
            ->shouldReceive('sendToUser')
            ->once()
            ->withArgs(function ($user, $title, $body, $url) use ($client, $mission) {
                return $user->id === $client->id
                    && $title === 'Nouveau message'
                    && $url === "/missions/{$mission->id}/chat";
            });

        Sanctum::actingAs($provider);

        $this->postJson("/api/missions/{$mission->id}/messages", [
            'body' => 'Bonjour, je suis en route.',
        ])->assertCreated();
    }
}
