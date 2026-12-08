<?php

namespace Tests\Feature;

use App\Models\Alert;
use App\Models\ContactDetection;
use App\Models\Mission;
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

class ContactDetectionTest extends TestCase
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

    public function test_phone_number_in_message_is_masked_and_logged(): void
    {
        [$client, , $mission] = $this->createMission();

        Sanctum::actingAs($client);

        $response = $this->postJson("/api/missions/{$mission->id}/messages", [
            'body' => 'Appelez-moi au 90 12 34 56 pour les détails.',
        ]);

        $response->assertCreated();

        $this->assertStringNotContainsString('90 12 34 56', $response->json('data.body'));
        $this->assertStringContainsString('•••', $response->json('data.body'));

        $this->assertDatabaseHas('contact_detections', [
            'user_id' => $client->id,
            'context' => 'message',
            'context_id' => $response->json('data.id'),
        ]);

        $this->assertDatabaseHas('alerts', [
            'type' => 'contact_detecte',
            'user_id' => $client->id,
            'mission_id' => $mission->id,
            'status' => 'ouverte',
        ]);
    }

    public function test_email_and_social_network_are_masked(): void
    {
        [$client, , $mission] = $this->createMission();

        Sanctum::actingAs($client);

        $response = $this->postJson("/api/missions/{$mission->id}/messages", [
            'body' => 'Mon mail est client@mail.com ou whatsapp.',
        ]);

        $response->assertCreated();

        $body = $response->json('data.body');

        $this->assertStringNotContainsString('client@mail.com', $body);
        $this->assertStringNotContainsString('whatsapp', $body);
    }

    public function test_spelled_and_leetspeak_phone_numbers_are_detected(): void
    {
        [$client, , $mission] = $this->createMission();

        Sanctum::actingAs($client);

        $this->postJson("/api/missions/{$mission->id}/messages", [
            'body' => 'Mon numéro : neuf zéro un deux trois quatre cinq six sept huit',
        ])->assertCreated();

        $this->postJson("/api/missions/{$mission->id}/messages", [
            'body' => 'Ou sinon 9O.l2.34.56',
        ])->assertCreated();

        $detections = ContactDetection::where('user_id', $client->id)->get();

        $this->assertCount(2, $detections);
        $this->assertSame(
            'telephone_epelle',
            $detections[0]->detections['body'][0]['type']
        );
    }

    public function test_contact_request_phrase_is_masked(): void
    {
        [$client, , $mission] = $this->createMission();

        Sanctum::actingAs($client);

        $response = $this->postJson("/api/missions/{$mission->id}/messages", [
            'body' => 'Donne-moi le numéro du responsable.',
        ]);

        $response->assertCreated();

        $this->assertStringNotContainsString('numéro du responsable', $response->json('data.body'));
    }

    public function test_legitimate_content_is_not_flagged(): void
    {
        [$client, , $mission] = $this->createMission();

        Sanctum::actingAs($client);

        $response = $this->postJson("/api/missions/{$mission->id}/messages", [
            'body' => 'Bonjour, je passe le 07/12/2026 à 14h30. Budget prévu : 5000 FCFA.',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.body', 'Bonjour, je passe le 07/12/2026 à 14h30. Budget prévu : 5000 FCFA.');

        $this->assertSame(0, ContactDetection::count());
        $this->assertSame(0, Alert::count());
    }

    public function test_request_description_is_masked(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $response = $this->postJson('/api/requests', [
            'type' => 'service',
            'title' => 'Recherche assistée',
            'description' => 'Besoin d\'aide, appelez le 90 12 34 56.',
            'service_category' => 'Ménage',
            'service_appointment' => now()->addDay()->toDateString(),
        ]);

        $response->assertCreated();

        $this->assertStringNotContainsString('90 12 34 56', $response->json('data.description'));

        $this->assertDatabaseHas('contact_detections', [
            'user_id' => $client->id,
            'context' => 'request',
            'context_id' => $response->json('data.id'),
        ]);
    }

    public function test_offer_description_is_masked(): void
    {
        $client = $this->createUserWithRole('client');

        $request = $client->serviceRequests()->create([
            'type' => 'service',
            'title' => 'Demande test',
            'description' => 'Description.',
            'service_category' => 'Ménage',
            'service_appointment' => now()->addDay(),
            'status' => 'ouverte',
        ]);

        $provider = $this->createUserWithRole('prestataire');

        ProviderProfile::create([
            'user_id' => $provider->id,
            'status' => 'valide',
        ]);

        Sanctum::actingAs($provider);

        $response = $this->postJson('/api/offers', [
            'service_request_id' => $request->id,
            'description' => 'Je peux venir, mon numéro est le 90 12 34 56.',
            'price' => 15000,
            'estimated_days' => 2,
        ]);

        $response->assertCreated();

        $this->assertStringNotContainsString('90 12 34 56', $response->json('data.description'));

        $this->assertDatabaseHas('contact_detections', [
            'user_id' => $provider->id,
            'context' => 'offer',
        ]);
    }

    public function test_recidivism_restricts_account_after_three_detections(): void
    {
        [$client, , $mission] = $this->createMission();

        Sanctum::actingAs($client);

        for ($i = 0; $i < 3; $i++) {
            $this->postJson("/api/missions/{$mission->id}/messages", [
                'body' => "Numéro : 90 12 34 5{$i}",
            ])->assertCreated();
        }

        $this->assertSame(3, ContactDetection::where('user_id', $client->id)->count());

        $response = $this->postJson("/api/missions/{$mission->id}/messages", [
            'body' => 'Encore mon numéro 90 12 34 56.',
        ]);

        $response->assertForbidden();

        $this->assertDatabaseHas('alerts', [
            'type' => 'restriction_contacts',
            'user_id' => $client->id,
        ]);

        // Un message sans coordonnées reste autorisé.
        $this->postJson("/api/missions/{$mission->id}/messages", [
            'body' => 'Message normal.',
        ])->assertCreated();
    }

    public function test_old_detections_do_not_trigger_restriction(): void
    {
        [$client, , $mission] = $this->createMission();

        for ($i = 0; $i < 3; $i++) {
            $detection = ContactDetection::create([
                'user_id' => $client->id,
                'context' => 'message',
                'detections' => [['type' => 'telephone', 'match' => 'x', 'score' => 40]],
                'action' => 'masque',
            ]);

            $detection->created_at = now()->subDays(10);
            $detection->updated_at = now()->subDays(10);
            $detection->save();
        }

        Sanctum::actingAs($client);

        $this->postJson("/api/missions/{$mission->id}/messages", [
            'body' => 'Numéro : 90 12 34 56',
        ])->assertCreated();
    }
}
