<?php

namespace Tests\Feature;

use App\Models\Offer;
use App\Models\ProviderProfile;
use App\Models\Role;
use App\Models\ServiceRequest;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OfferTest extends TestCase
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

    private function createValidatedProvider(): User
    {
        $provider = $this->createUserWithRole('prestataire');

        ProviderProfile::create([
            'user_id' => $provider->id,
            'status' => 'valide',
        ]);

        return $provider;
    }

    private function createClientRequest(User $client, string $status = 'ouverte'): ServiceRequest
    {
        return $client->serviceRequests()->create([
            'title' => 'Course-tests',
            'description' => 'Description de la demande',
            'status' => $status,
        ]);
    }

    private function validOfferPayload(ServiceRequest $request): array
    {
        return [
            'service_request_id' => $request->id,
            'description' => 'Je peux realiser cette prestation rapidement.',
            'price' => 25000,
            'estimated_days' => 3,
        ];
    }

    public function test_validated_provider_can_create_offer(): void
    {
        $client = $this->createUserWithRole('client');
        $request = $this->createClientRequest($client);
        $provider = $this->createValidatedProvider();

        Sanctum::actingAs($provider);

        $response = $this->postJson('/api/offers', $this->validOfferPayload($request));

        $response->assertCreated()
            ->assertJsonPath('data.estimated_days', 3)
            ->assertJsonPath('data.price', 25000);

        $this->assertDatabaseHas('offers', [
            'service_request_id' => $request->id,
            'provider_id' => $provider->id,
            'status' => 'en_attente',
        ]);
    }

    public function test_provider_without_profile_cannot_create_offer(): void
    {
        $client = $this->createUserWithRole('client');
        $request = $this->createClientRequest($client);
        $provider = $this->createUserWithRole('prestataire');

        Sanctum::actingAs($provider);

        $response = $this->postJson('/api/offers', $this->validOfferPayload($request));

        $response->assertForbidden();
    }

    public function test_unvalidated_provider_cannot_create_offer(): void
    {
        $client = $this->createUserWithRole('client');
        $request = $this->createClientRequest($client);
        $provider = $this->createUserWithRole('prestataire');

        ProviderProfile::create([
            'user_id' => $provider->id,
            'status' => 'en_attente',
        ]);

        Sanctum::actingAs($provider);

        $response = $this->postJson('/api/offers', $this->validOfferPayload($request));

        $response->assertForbidden();
    }

    public function test_client_cannot_create_offer(): void
    {
        $client = $this->createUserWithRole('client');
        $request = $this->createClientRequest($client);

        Sanctum::actingAs($client);

        $response = $this->postJson('/api/offers', $this->validOfferPayload($request));

        $response->assertForbidden();
    }

    public function test_guest_cannot_create_offer(): void
    {
        $response = $this->postJson('/api/offers', [
            'service_request_id' => 1,
            'description' => 'Description suffisamment longue.',
            'price' => 1000,
            'estimated_days' => 2,
        ]);

        $response->assertUnauthorized();
    }

    public function test_offer_requires_estimated_days(): void
    {
        $client = $this->createUserWithRole('client');
        $request = $this->createClientRequest($client);
        $provider = $this->createValidatedProvider();

        Sanctum::actingAs($provider);

        $payload = $this->validOfferPayload($request);
        unset($payload['estimated_days']);

        $response = $this->postJson('/api/offers', $payload);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('estimated_days');
    }

    public function test_provider_cannot_offer_twice_on_same_request(): void
    {
        $client = $this->createUserWithRole('client');
        $request = $this->createClientRequest($client);
        $provider = $this->createValidatedProvider();

        Sanctum::actingAs($provider);

        $this->postJson('/api/offers', $this->validOfferPayload($request))
            ->assertCreated();

        $response = $this->postJson('/api/offers', $this->validOfferPayload($request));

        $response->assertStatus(409);
    }

    public function test_offer_rejected_when_request_not_open(): void
    {
        $client = $this->createUserWithRole('client');
        $request = $this->createClientRequest($client, 'attribuee');
        $provider = $this->createValidatedProvider();

        Sanctum::actingAs($provider);

        $response = $this->postJson('/api/offers', $this->validOfferPayload($request));

        $response->assertStatus(409);
    }

    public function test_client_can_accept_offer_and_request_is_attributed(): void
    {
        $client = $this->createUserWithRole('client');
        $request = $this->createClientRequest($client);
        $provider = $this->createValidatedProvider();
        $otherProvider = $this->createValidatedProvider();

        $offer = $request->offers()->create([
            'provider_id' => $provider->id,
            'description' => 'Offre retenue.',
            'price' => 20000,
            'estimated_days' => 2,
            'status' => 'en_attente',
        ]);

        $otherOffer = $request->offers()->create([
            'provider_id' => $otherProvider->id,
            'description' => 'Offre concurrente.',
            'price' => 22000,
            'estimated_days' => 4,
            'status' => 'en_attente',
        ]);

        Sanctum::actingAs($client);

        $response = $this->putJson(
            "/api/requests/{$request->id}/offers/{$offer->id}/accept"
        );

        $response->assertOk();

        $this->assertSame('acceptee', $offer->fresh()->status);
        $this->assertSame('refusee', $otherOffer->fresh()->status);
        $this->assertSame('attribuee', $request->fresh()->status);
    }

    public function test_offer_cannot_be_accepted_twice(): void
    {
        $client = $this->createUserWithRole('client');
        $request = $this->createClientRequest($client);
        $provider = $this->createValidatedProvider();

        $offer = $request->offers()->create([
            'provider_id' => $provider->id,
            'description' => 'Offre unique.',
            'price' => 15000,
            'estimated_days' => 1,
            'status' => 'acceptee',
        ]);

        $request->update(['status' => 'attribuee']);

        Sanctum::actingAs($client);

        $response = $this->putJson(
            "/api/requests/{$request->id}/offers/{$offer->id}/accept"
        );

        $response->assertStatus(409);
    }

    public function test_client_cannot_accept_offer_of_another_request(): void
    {
        $owner = $this->createUserWithRole('client');
        $otherClient = $this->createUserWithRole('client');
        $request = $this->createClientRequest($owner);
        $provider = $this->createValidatedProvider();

        $offer = $request->offers()->create([
            'provider_id' => $provider->id,
            'description' => 'Offre d\'un tiers.',
            'price' => 10000,
            'estimated_days' => 1,
            'status' => 'en_attente',
        ]);

        Sanctum::actingAs($otherClient);

        $response = $this->putJson(
            "/api/requests/{$request->id}/offers/{$offer->id}/accept"
        );

        $response->assertNotFound();
    }

    public function test_owner_can_list_offers_of_own_request(): void
    {
        $client = $this->createUserWithRole('client');
        $request = $this->createClientRequest($client);
        $provider = $this->createValidatedProvider();

        $request->offers()->create([
            'provider_id' => $provider->id,
            'description' => 'Offre listée.',
            'price' => 30000,
            'estimated_days' => 5,
            'status' => 'en_attente',
        ]);

        Sanctum::actingAs($client);

        $response = $this->getJson("/api/requests/{$request->id}/offers");

        $response->assertOk()
            ->assertJsonCount(1, 'data');
    }

    public function test_user_cannot_list_offers_of_another_request(): void
    {
        $owner = $this->createUserWithRole('client');
        $otherClient = $this->createUserWithRole('client');
        $request = $this->createClientRequest($owner);

        Sanctum::actingAs($otherClient);

        $response = $this->getJson("/api/requests/{$request->id}/offers");

        $response->assertNotFound();
    }
}
