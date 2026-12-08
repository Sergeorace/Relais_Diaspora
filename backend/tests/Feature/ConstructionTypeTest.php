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

class ConstructionTypeTest extends TestCase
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

    private function validConstructionPayload(): array
    {
        return [
            'type' => 'construction',
            'title' => 'Construction d\'un mur de clôture',
            'description' => 'Mur de 20 mètres en parpaings, portail inclus.',
            'construction_location' => 'Quartier Akpakpa, Cotonou',
        ];
    }

    private function createConstructionMission(string $status = 'en_cours'): array
    {
        $client = $this->createUserWithRole('client');

        $request = $client->serviceRequests()->create([
            'type' => 'construction',
            'title' => 'Mur de clôture',
            'description' => 'Mur de 20 mètres.',
            'construction_location' => 'Akpakpa, Cotonou',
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
            'description' => 'Devis accepté pour le chantier.',
            'price' => 350000,
            'estimated_days' => 15,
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

    public function test_client_can_create_construction_request(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $response = $this->postJson('/api/requests', $this->validConstructionPayload());

        $response->assertCreated()
            ->assertJsonPath('data.type', 'construction')
            ->assertJsonPath('data.construction_location', 'Quartier Akpakpa, Cotonou');
    }

    public function test_construction_requires_location(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $payload = $this->validConstructionPayload();
        unset($payload['construction_location']);

        $response = $this->postJson('/api/requests', $payload);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('construction_location');
    }

    public function test_construction_rejects_other_type_fields(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $payload = $this->validConstructionPayload();
        $payload['house_address'] = 'Adresse confidentielle';
        $payload['service_category'] = 'Plomberie';

        $response = $this->postJson('/api/requests', $payload);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['house_address', 'service_category']);
    }

    public function test_owner_can_update_construction_location(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $created = $this->postJson('/api/requests', $this->validConstructionPayload())->assertCreated();
        $id = $created->json('data.id');

        $response = $this->putJson("/api/requests/{$id}", [
            'construction_location' => 'Nouveau quartier, Lomé',
        ]);

        $response->assertOk()
            ->assertJsonPath('data.construction_location', 'Nouveau quartier, Lomé');
    }

    public function test_provider_can_submit_dated_photo_proof_on_site(): void
    {
        [, $provider, , $mission] = $this->createConstructionMission('en_cours');

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/site-reports", [
            'photo' => UploadedFile::fake()->create('fondations.jpg', 100, 'image/jpeg'),
            'note' => 'Fondations coulées ce jour.',
        ]);

        $response->assertCreated();

        $report = $mission->houseReports()->firstOrFail();

        $this->assertNotNull($report->created_at);

        Storage::disk('local')->assertExists($report->photo_path);
    }

    public function test_site_report_rejected_for_service_mission(): void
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

        $response = $this->postJson("/api/missions/{$mission->id}/site-reports", [
            'photo' => UploadedFile::fake()->create('photo.jpg', 100, 'image/jpeg'),
        ]);

        $response->assertStatus(409);
    }

    public function test_site_report_rejected_when_mission_not_active(): void
    {
        [, $provider, , $mission] = $this->createConstructionMission('en_attente');

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/site-reports", [
            'photo' => UploadedFile::fake()->create('photo.jpg', 100, 'image/jpeg'),
        ]);

        $response->assertStatus(409);
    }

    public function test_owner_can_list_and_download_site_reports(): void
    {
        [$client, $provider, , $mission] = $this->createConstructionMission('en_cours');

        Sanctum::actingAs($provider);
        $this->postJson("/api/missions/{$mission->id}/site-reports", [
            'photo' => UploadedFile::fake()->create('etape.jpg', 100, 'image/jpeg'),
            'note' => 'Élévation des murs.',
        ])->assertCreated();

        $report = $mission->houseReports()->firstOrFail();

        Sanctum::actingAs($client);

        $this->getJson("/api/missions/{$mission->id}/site-reports")
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->get("/api/missions/{$mission->id}/site-reports/{$report->id}/photo")
            ->assertOk();
    }

    public function test_non_owner_cannot_access_site_reports(): void
    {
        [, $provider, , $mission] = $this->createConstructionMission('en_cours');

        Sanctum::actingAs($provider);
        $this->postJson("/api/missions/{$mission->id}/site-reports", [
            'photo' => UploadedFile::fake()->create('etape.jpg', 100, 'image/jpeg'),
        ])->assertCreated();

        $intruder = $this->createUserWithRole('client');

        Sanctum::actingAs($intruder);

        $this->getJson("/api/missions/{$mission->id}/site-reports")->assertNotFound();
    }
}
