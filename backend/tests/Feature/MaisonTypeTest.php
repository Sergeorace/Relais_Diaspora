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
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class MaisonTypeTest extends TestCase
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

        Storage::fake('local');
    }

    private function createUserWithRole(string $slug): User
    {
        $user = User::factory()->create();

        $user->roles()->attach(
            Role::where('slug', $slug)->firstOrFail()
        );

        return $user;
    }

    private function validMaisonPayload(): array
    {
        return [
            'type' => 'maison',
            'title' => 'Garde de maison vacante',
            'description' => 'Maison inoccupée, passage régulier souhaité.',
            'house_address' => 'Rue de la Paix, Cotonou',
            'house_period_start' => now()->addDay()->toDateString(),
            'house_period_end' => now()->addDays(10)->toDateString(),
        ];
    }

    private function createMaisonMission(string $status = 'en_cours'): array
    {
        $client = $this->createUserWithRole('client');

        $request = $client->serviceRequests()->create([
            'type' => 'maison',
            'title' => 'Garde de maison',
            'description' => 'Maison inoccupée.',
            'house_address' => 'Rue secrète 12',
            'house_period_start' => now()->addDay(),
            'house_period_end' => now()->addDays(10),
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
            'description' => 'Candidature acceptée.',
            'price' => 60000,
            'estimated_days' => 10,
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

    public function test_client_can_create_maison_request(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $response = $this->postJson('/api/requests', $this->validMaisonPayload());

        $response->assertCreated()
            ->assertJsonPath('data.type', 'maison')
            ->assertJsonMissingPath('data.house_address');
    }

    public function test_maison_requires_address_and_period(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $payload = $this->validMaisonPayload();
        unset(
            $payload['house_address'],
            $payload['house_period_start'],
            $payload['house_period_end']
        );

        $response = $this->postJson('/api/requests', $payload);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors([
                'house_address',
                'house_period_start',
                'house_period_end',
            ]);
    }

    public function test_maison_rejects_inverted_period(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $payload = $this->validMaisonPayload();
        $payload['house_period_start'] = now()->addDays(10)->toDateString();
        $payload['house_period_end'] = now()->addDay()->toDateString();

        $response = $this->postJson('/api/requests', $payload);

        $response->assertStatus(422);
    }

    public function test_open_requests_never_expose_house_address(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);
        $this->postJson('/api/requests', $this->validMaisonPayload())->assertCreated();

        $provider = $this->createUserWithRole('prestataire');

        Sanctum::actingAs($provider);

        $response = $this->getJson('/api/requests/open');

        $response->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonMissingPath('data.0.house_address');
    }

    public function test_open_requests_can_be_filtered_by_type(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);
        $this->postJson('/api/requests', $this->validMaisonPayload())->assertCreated();
        $this->postJson('/api/requests', [
            'type' => 'service',
            'title' => 'Plomberie',
            'description' => 'Fuite à réparer.',
            'service_category' => 'Plomberie',
            'service_appointment' => now()->addDay()->toDateTimeString(),
        ])->assertCreated();

        $provider = $this->createUserWithRole('prestataire');

        Sanctum::actingAs($provider);

        $response = $this->getJson('/api/requests/open?type=maison');

        $response->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_owner_can_read_house_address(): void
    {
        [$client, , $request] = $this->createMaisonMission();

        Sanctum::actingAs($client);

        $response = $this->getJson("/api/requests/{$request->id}/address");

        $response->assertOk()
            ->assertJsonPath('data.address', 'Rue secrète 12');
    }

    public function test_assigned_provider_can_read_house_address(): void
    {
        [, $provider, $request] = $this->createMaisonMission();

        Sanctum::actingAs($provider);

        $response = $this->getJson("/api/requests/{$request->id}/address");

        $response->assertOk()
            ->assertJsonPath('data.address', 'Rue secrète 12');
    }

    public function test_unassigned_provider_cannot_read_house_address(): void
    {
        [, , $request] = $this->createMaisonMission();

        $other = $this->createUserWithRole('prestataire');

        ProviderProfile::create([
            'user_id' => $other->id,
            'status' => 'valide',
        ]);

        Sanctum::actingAs($other);

        $response = $this->getJson("/api/requests/{$request->id}/address");

        $response->assertNotFound();
    }

    public function test_other_client_cannot_read_house_address(): void
    {
        [, , $request] = $this->createMaisonMission();

        $intruder = $this->createUserWithRole('client');

        Sanctum::actingAs($intruder);

        $response = $this->getJson("/api/requests/{$request->id}/address");

        $response->assertNotFound();
    }

    public function test_address_returns_404_for_non_maison_request(): void
    {
        $client = $this->createUserWithRole('client');

        $request = $client->serviceRequests()->create([
            'type' => 'service',
            'title' => 'Service',
            'description' => 'Prestation.',
            'service_category' => 'Ménage',
            'service_appointment' => now()->addDay(),
        ]);

        Sanctum::actingAs($client);

        $this->getJson("/api/requests/{$request->id}/address")->assertNotFound();
    }

    public function test_provider_can_submit_house_photo_report(): void
    {
        [, $provider, , $mission] = $this->createMaisonMission('en_cours');

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/house-reports", [
            'photo' => UploadedFile::fake()->create('visite.jpg', 100, 'image/jpeg'),
            'note' => 'Portes vérifiées, rien d\'anormal.',
        ]);

        $response->assertCreated()
            ->assertJsonMissingPath('data.photo_path');

        Storage::disk('local')->assertExists(
            $mission->houseReports()->firstOrFail()->photo_path
        );
    }

    public function test_house_report_rejected_for_non_maison_mission(): void
    {
        $client = $this->createUserWithRole('client');

        $request = $client->serviceRequests()->create([
            'type' => 'service',
            'title' => 'Service',
            'description' => 'Prestation.',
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

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/house-reports", [
            'photo' => UploadedFile::fake()->create('visite.jpg', 100, 'image/jpeg'),
        ]);

        $response->assertStatus(409);
    }

    public function test_house_report_rejected_when_mission_not_active(): void
    {
        [, $provider, , $mission] = $this->createMaisonMission('en_attente');

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/house-reports", [
            'photo' => UploadedFile::fake()->create('visite.jpg', 100, 'image/jpeg'),
        ]);

        $response->assertStatus(409);
    }

    public function test_house_report_rejects_invalid_file(): void
    {
        [, $provider, , $mission] = $this->createMaisonMission('en_cours');

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/house-reports", [
            'photo' => UploadedFile::fake()->create('doc.pdf', 100, 'application/pdf'),
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('photo');
    }

    public function test_owner_can_list_and_download_house_reports(): void
    {
        [$client, $provider, , $mission] = $this->createMaisonMission('en_cours');

        Sanctum::actingAs($provider);
        $this->postJson("/api/missions/{$mission->id}/house-reports", [
            'photo' => UploadedFile::fake()->create('visite.jpg', 100, 'image/jpeg'),
            'note' => 'Visite du matin.',
        ])->assertCreated();

        $report = $mission->houseReports()->firstOrFail();

        Sanctum::actingAs($client);

        $list = $this->getJson("/api/missions/{$mission->id}/house-reports");
        $list->assertOk()->assertJsonCount(1, 'data');

        $this->get("/api/missions/{$mission->id}/house-reports/{$report->id}/photo")
            ->assertOk();
    }

    public function test_non_owner_cannot_access_house_reports(): void
    {
        [, $provider, , $mission] = $this->createMaisonMission('en_cours');

        Sanctum::actingAs($provider);
        $this->postJson("/api/missions/{$mission->id}/house-reports", [
            'photo' => UploadedFile::fake()->create('visite.jpg', 100, 'image/jpeg'),
        ])->assertCreated();

        $report = $mission->houseReports()->firstOrFail();
        $intruder = $this->createUserWithRole('client');

        Sanctum::actingAs($intruder);

        $this->getJson("/api/missions/{$mission->id}/house-reports")->assertNotFound();
        $this->get("/api/missions/{$mission->id}/house-reports/{$report->id}/photo")->assertNotFound();
    }

    public function test_guest_cannot_access_house_report_endpoints(): void
    {
        [, , , $mission] = $this->createMaisonMission('en_cours');

        $this->getJson("/api/missions/{$mission->id}/house-reports")->assertUnauthorized();
    }
}
