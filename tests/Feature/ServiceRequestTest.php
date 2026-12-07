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

class ServiceRequestTest extends TestCase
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

    private function validCoursePayload(): array
    {
        return [
            'type' => 'course',
            'title' => 'Course de provisions',
            'description' => 'Acheter les articles de la liste au marché.',
            'budget_plafond' => 50000,
            'course_location' => 'Marché d\'Adjogbé, Lomé',
            'course_deadline' => now()->addDays(2)->toDateTimeString(),
            'items' => [
                ['name' => 'Riz 25kg', 'quantity' => 1],
                ['name' => 'Huile 5L', 'quantity' => 2, 'details' => 'Marquelocale'],
            ],
        ];
    }

    public function test_client_can_create_course_with_items(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $response = $this->postJson('/api/requests', $this->validCoursePayload());

        $response->assertCreated()
            ->assertJsonPath('data.type', 'course')
            ->assertJsonPath('data.budget_plafond', 50000)
            ->assertJsonCount(2, 'data.items');

        $request = ServiceRequest::firstOrFail();

        $this->assertSame('course', $request->type);
        $this->assertSame(2, $request->items()->count());
    }

    public function test_course_requires_budget_location_deadline_and_items(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $payload = $this->validCoursePayload();
        unset(
            $payload['budget_plafond'],
            $payload['course_location'],
            $payload['course_deadline'],
            $payload['items']
        );

        $response = $this->postJson('/api/requests', $payload);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors([
                'budget_plafond',
                'course_location',
                'course_deadline',
                'items',
            ]);
    }

    public function test_course_rejects_past_deadline(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $payload = $this->validCoursePayload();
        $payload['course_deadline'] = now()->subDay()->toDateTimeString();

        $response = $this->postJson('/api/requests', $payload);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('course_deadline');
    }

    public function test_course_rejects_empty_items_list(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $payload = $this->validCoursePayload();
        $payload['items'] = [];

        $response = $this->postJson('/api/requests', $payload);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('items');
    }

    private function validServicePayload(): array
    {
        return [
            'type' => 'service',
            'title' => 'Garde de maison',
            'description' => 'Surveillance de la maison pendant mon absence.',
            'service_category' => 'Gardiennage',
            'service_appointment' => now()->addDays(2)->toDateTimeString(),
        ];
    }

    public function test_client_can_create_service_request_without_course_fields(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $response = $this->postJson('/api/requests', $this->validServicePayload());

        $response->assertCreated()
            ->assertJsonPath('data.type', 'service');
    }

    public function test_non_course_request_rejects_course_fields(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $payload = $this->validServicePayload();
        $payload['budget_plafond'] = 10000;

        $response = $this->postJson('/api/requests', $payload);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('budget_plafond');
    }

    public function test_invalid_type_is_rejected(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $response = $this->postJson('/api/requests', [
            'type' => 'inconnu',
            'title' => 'Demande',
            'description' => 'Description de la demande.',
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('type');
    }

    public function test_type_is_required(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $response = $this->postJson('/api/requests', [
            'title' => 'Demande sans type',
            'description' => 'Description de la demande.',
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('type');
    }

    public function test_prestataire_cannot_create_request(): void
    {
        $provider = $this->createUserWithRole('prestataire');

        Sanctum::actingAs($provider);

        $response = $this->postJson('/api/requests', $this->validCoursePayload());

        $response->assertForbidden();
    }

    public function test_guest_cannot_create_request(): void
    {
        $response = $this->postJson('/api/requests', $this->validCoursePayload());

        $response->assertUnauthorized();
    }

    public function test_index_can_filter_by_type(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $this->postJson('/api/requests', $this->validCoursePayload())->assertCreated();

        $this->postJson('/api/requests', $this->validServicePayload())->assertCreated();

        $response = $this->getJson('/api/requests?type=course');

        $response->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.type', 'course');
    }

    public function test_index_rejects_invalid_type_filter(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $response = $this->getJson('/api/requests?type=inconnu');

        $response->assertStatus(422);
    }

    public function test_show_returns_items_for_owner_only(): void
    {
        $client = $this->createUserWithRole('client');
        $other = $this->createUserWithRole('client');

        Sanctum::actingAs($client);
        $created = $this->postJson('/api/requests', $this->validCoursePayload())->assertCreated();
        $id = $created->json('data.id');

        $response = $this->getJson("/api/requests/{$id}");
        $response->assertOk()->assertJsonCount(2, 'data.items');

        Sanctum::actingAs($other);
        $this->getJson("/api/requests/{$id}")->assertNotFound();
    }

    public function test_owner_can_update_open_course(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $created = $this->postJson('/api/requests', $this->validCoursePayload())->assertCreated();
        $id = $created->json('data.id');

        $response = $this->putJson("/api/requests/{$id}", [
            'budget_plafond' => 60000,
            'items' => [
                ['name' => 'Riz 25kg', 'quantity' => 2],
            ],
        ]);

        $response->assertOk()
            ->assertJsonPath('data.budget_plafond', 60000)
            ->assertJsonCount(1, 'data.items');
    }

    public function test_course_cannot_be_updated_after_offer_accepted(): void
    {
        $client = $this->createUserWithRole('client');
        $provider = $this->createUserWithRole('prestataire');

        ProviderProfile::create([
            'user_id' => $provider->id,
            'status' => 'valide',
        ]);

        Sanctum::actingAs($client);

        $created = $this->postJson('/api/requests', $this->validCoursePayload())->assertCreated();
        $id = $created->json('data.id');

        $request = ServiceRequest::findOrFail($id);
        $request->offers()->create([
            'provider_id' => $provider->id,
            'description' => 'Offre acceptée.',
            'price' => 45000,
            'estimated_days' => 1,
            'status' => 'acceptee',
        ]);

        $response = $this->putJson("/api/requests/{$id}", [
            'title' => 'Nouveau titre',
        ]);

        $response->assertStatus(409);
    }

    public function test_owner_can_delete_request_without_offers(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $created = $this->postJson('/api/requests', $this->validCoursePayload())->assertCreated();
        $id = $created->json('data.id');

        $this->deleteJson("/api/requests/{$id}")->assertOk();

        $this->assertDatabaseMissing('requests', ['id' => $id]);
        $this->assertDatabaseMissing('request_items', ['request_id' => $id]);
    }

    public function test_request_with_offer_cannot_be_deleted(): void
    {
        $client = $this->createUserWithRole('client');
        $provider = $this->createUserWithRole('prestataire');

        ProviderProfile::create([
            'user_id' => $provider->id,
            'status' => 'valide',
        ]);

        Sanctum::actingAs($client);

        $created = $this->postJson('/api/requests', $this->validCoursePayload())->assertCreated();
        $id = $created->json('data.id');

        $request = ServiceRequest::findOrFail($id);
        $request->offers()->create([
            'provider_id' => $provider->id,
            'description' => 'Offre en attente.',
            'price' => 40000,
            'estimated_days' => 2,
            'status' => 'en_attente',
        ]);

        $this->deleteJson("/api/requests/{$id}")->assertStatus(409);
    }

    public function test_other_user_cannot_delete_request(): void
    {
        $client = $this->createUserWithRole('client');
        $other = $this->createUserWithRole('client');

        Sanctum::actingAs($client);
        $created = $this->postJson('/api/requests', $this->validCoursePayload())->assertCreated();
        $id = $created->json('data.id');

        Sanctum::actingAs($other);
        $this->deleteJson("/api/requests/{$id}")->assertNotFound();
    }

    private function createCourseMission(string $status = 'en_cours'): array
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);
        $created = $this->postJson('/api/requests', $this->validCoursePayload())->assertCreated();

        $request = ServiceRequest::findOrFail($created->json('data.id'));

        $provider = $this->createUserWithRole('prestataire');

        ProviderProfile::create([
            'user_id' => $provider->id,
            'status' => 'valide',
        ]);

        $offer = Offer::create([
            'service_request_id' => $request->id,
            'provider_id' => $provider->id,
            'description' => 'Offre acceptée.',
            'price' => 48000,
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

    public function test_provider_can_upload_course_receipt(): void
    {
        [, $provider, , $mission] = $this->createCourseMission('en_cours');

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/receipt", [
            'receipt' => UploadedFile::fake()->create('recu.pdf', 100, 'application/pdf'),
        ]);

        $response->assertCreated();

        $this->assertNotNull($mission->fresh()->receipt_path);

        Storage::disk('local')->assertExists($mission->fresh()->receipt_path);
    }

    public function test_receipt_rejected_for_non_course_mission(): void
    {
        $client = $this->createUserWithRole('client');

        $request = $client->serviceRequests()->create([
            'type' => 'service',
            'title' => 'Garde',
            'description' => 'Garde de maison.',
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
            'price' => 30000,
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

        $response = $this->postJson("/api/missions/{$mission->id}/receipt", [
            'receipt' => UploadedFile::fake()->create('recu.pdf', 100, 'application/pdf'),
        ]);

        $response->assertStatus(409);
    }

    public function test_receipt_rejected_when_mission_not_active(): void
    {
        [, $provider, , $mission] = $this->createCourseMission('en_attente');

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/receipt", [
            'receipt' => UploadedFile::fake()->create('recu.pdf', 100, 'application/pdf'),
        ]);

        $response->assertStatus(409);
    }

    public function test_other_provider_cannot_upload_receipt(): void
    {
        [, , , $mission] = $this->createCourseMission('en_cours');

        $intruder = $this->createUserWithRole('prestataire');

        ProviderProfile::create([
            'user_id' => $intruder->id,
            'status' => 'valide',
        ]);

        Sanctum::actingAs($intruder);

        $response = $this->postJson("/api/missions/{$mission->id}/receipt", [
            'receipt' => UploadedFile::fake()->create('recu.pdf', 100, 'application/pdf'),
        ]);

        $response->assertNotFound();
    }

    public function test_owner_can_download_receipt(): void
    {
        [$client, , , $mission] = $this->createCourseMission('en_cours');

        $mission->update([
            'receipt_path' => 'course-receipts/'.$mission->id.'/recu.pdf',
            'receipt_original_name' => 'recu.pdf',
            'receipt_uploaded_at' => now(),
        ]);

        Storage::disk('local')->put($mission->receipt_path, 'CONTENU RECU');

        Sanctum::actingAs($client);

        $response = $this->get("/api/missions/{$mission->id}/receipt");

        $response->assertOk();
    }

    public function test_non_owner_cannot_download_receipt(): void
    {
        [, , , $mission] = $this->createCourseMission('en_cours');

        $mission->update([
            'receipt_path' => 'course-receipts/'.$mission->id.'/recu.pdf',
        ]);

        Storage::disk('local')->put($mission->receipt_path, 'CONTENU RECU');

        $intruder = $this->createUserWithRole('client');

        Sanctum::actingAs($intruder);

        $response = $this->get("/api/missions/{$mission->id}/receipt");

        $response->assertNotFound();
    }

    public function test_download_receipt_returns_404_when_missing(): void
    {
        [$client, , , $mission] = $this->createCourseMission('en_cours');

        Sanctum::actingAs($client);

        $response = $this->get("/api/missions/{$mission->id}/receipt");

        $response->assertNotFound();
    }

    public function test_receipt_rejects_invalid_file_type(): void
    {
        [, $provider, , $mission] = $this->createCourseMission('en_cours');

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/receipt", [
            'receipt' => UploadedFile::fake()->create('recu.txt', 100, 'text/plain'),
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('receipt');
    }
}
