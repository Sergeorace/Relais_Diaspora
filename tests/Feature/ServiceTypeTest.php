<?php

namespace Tests\Feature;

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

class ServiceTypeTest extends TestCase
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

    private function validServicePayload(): array
    {
        return [
            'type' => 'service',
            'title' => 'Réparation fuite cuisine',
            'description' => 'Fuite sous l\'évier à réparer.',
            'service_category' => 'Plomberie',
            'service_appointment' => now()->addDays(3)->toDateTimeString(),
        ];
    }

    private function createServiceMission(string $status = 'en_cours'): array
    {
        $client = $this->createUserWithRole('client');

        $request = $client->serviceRequests()->create([
            'type' => 'service',
            'title' => 'Réparation fuite',
            'description' => 'Fuite sous l\'évier.',
            'service_category' => 'Plomberie',
            'service_appointment' => now()->addDays(2),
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

        return [$client, $provider, $request, $mission];
    }

    public function test_client_can_create_service_request_with_category_and_appointment(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $response = $this->postJson('/api/requests', $this->validServicePayload());

        $response->assertCreated()
            ->assertJsonPath('data.type', 'service')
            ->assertJsonPath('data.service_category', 'Plomberie');

        $this->assertNotNull(
            ServiceRequest::firstOrFail()->service_appointment
        );
    }

    public function test_service_requires_category_and_appointment(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $payload = $this->validServicePayload();
        unset($payload['service_category'], $payload['service_appointment']);

        $response = $this->postJson('/api/requests', $payload);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors([
                'service_category',
                'service_appointment',
            ]);
    }

    public function test_service_rejects_course_fields(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $payload = $this->validServicePayload();
        $payload['budget_plafond'] = 10000;
        $payload['items'] = [['name' => 'Article', 'quantity' => 1]];

        $response = $this->postJson('/api/requests', $payload);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['budget_plafond', 'items']);
    }

    public function test_course_rejects_service_fields(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $response = $this->postJson('/api/requests', [
            'type' => 'course',
            'title' => 'Course',
            'description' => 'Course de provisions.',
            'budget_plafond' => 30000,
            'course_location' => 'Marché',
            'course_deadline' => now()->addDay()->toDateTimeString(),
            'items' => [['name' => 'Riz', 'quantity' => 1]],
            'service_category' => 'Plomberie',
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('service_category');
    }

    public function test_owner_can_update_open_service_request(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $created = $this->postJson('/api/requests', $this->validServicePayload())->assertCreated();
        $id = $created->json('data.id');

        $response = $this->putJson("/api/requests/{$id}", [
            'service_category' => 'Électricité',
            'service_appointment' => now()->addDays(5)->toDateTimeString(),
        ]);

        $response->assertOk()
            ->assertJsonPath('data.service_category', 'Électricité');
    }

    public function test_provider_can_submit_report_for_service_mission(): void
    {
        [, $provider, , $mission] = $this->createServiceMission('en_cours');

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/report", [
            'report' => 'Fuite réparée et testée, aucune trace d\'humidité restante.',
        ]);

        $response->assertOk();

        $mission->refresh();

        $this->assertNotNull($mission->report);
        $this->assertNotNull($mission->report_submitted_at);
    }

    public function test_report_rejected_for_non_service_mission(): void
    {
        $client = $this->createUserWithRole('client');

        $request = $client->serviceRequests()->create([
            'type' => 'course',
            'title' => 'Course',
            'description' => 'Course de provisions.',
            'budget_plafond' => 20000,
            'course_location' => 'Marché',
            'course_deadline' => now()->addDay(),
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
            'price' => 15000,
            'estimated_days' => 1,
            'status' => 'acceptee',
        ]);

        $mission = Mission::create([
            'offer_id' => $offer->id,
            'service_request_id' => $request->id,
            'provider_id' => $provider->id,
            'status' => 'en_cours',
        ]);

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/report", [
            'report' => 'Compte rendu de test suffisamment long.',
        ]);

        $response->assertStatus(409);
    }

    public function test_report_rejected_when_mission_not_active(): void
    {
        [, $provider, , $mission] = $this->createServiceMission('en_attente');

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/report", [
            'report' => 'Compte rendu de test suffisamment long.',
        ]);

        $response->assertStatus(409);
    }

    public function test_other_provider_cannot_submit_report(): void
    {
        [, , , $mission] = $this->createServiceMission('en_cours');

        $intruder = $this->createUserWithRole('prestataire');

        ProviderProfile::create([
            'user_id' => $intruder->id,
            'status' => 'valide',
        ]);

        Sanctum::actingAs($intruder);

        $response = $this->postJson("/api/missions/{$mission->id}/report", [
            'report' => 'Compte rendu de test suffisamment long.',
        ]);

        $response->assertNotFound();
    }

    public function test_client_cannot_submit_report(): void
    {
        [$client, , , $mission] = $this->createServiceMission('en_cours');

        Sanctum::actingAs($client);

        $response = $this->postJson("/api/missions/{$mission->id}/report", [
            'report' => 'Compte rendu de test suffisamment long.',
        ]);

        $response->assertForbidden();
    }

    public function test_report_too_short_is_rejected(): void
    {
        [, $provider, , $mission] = $this->createServiceMission('en_cours');

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/report", [
            'report' => 'Court.',
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('report');
    }

    public function test_owner_can_read_report(): void
    {
        [$client, , , $mission] = $this->createServiceMission('attente_confirmation');

        $mission->update([
            'report' => 'Intervention terminée conformément au devis.',
            'report_submitted_at' => now(),
        ]);

        Sanctum::actingAs($client);

        $response = $this->getJson("/api/missions/{$mission->id}/report");

        $response->assertOk()
            ->assertJsonPath('data.report', 'Intervention terminée conformément au devis.');
    }

    public function test_non_owner_cannot_read_report(): void
    {
        [, , , $mission] = $this->createServiceMission('en_cours');

        $mission->update(['report' => 'Rapport confidentiel.']);

        $intruder = $this->createUserWithRole('client');

        Sanctum::actingAs($intruder);

        $response = $this->getJson("/api/missions/{$mission->id}/report");

        $response->assertNotFound();
    }

    public function test_read_report_returns_404_when_missing(): void
    {
        [$client, , , $mission] = $this->createServiceMission('en_cours');

        Sanctum::actingAs($client);

        $response = $this->getJson("/api/missions/{$mission->id}/report");

        $response->assertNotFound();
    }

    public function test_guest_cannot_access_report_endpoints(): void
    {
        [, , , $mission] = $this->createServiceMission('en_cours');

        $this->postJson("/api/missions/{$mission->id}/report", [
            'report' => 'Compte rendu de test suffisamment long.',
        ])->assertUnauthorized();

        $this->getJson("/api/missions/{$mission->id}/report")->assertUnauthorized();
    }
}
