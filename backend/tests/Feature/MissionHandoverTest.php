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
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class MissionHandoverTest extends TestCase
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

    private function createMission(string $status = 'en_cours'): array
    {
        $client = $this->createUserWithRole('client');

        $request = $client->serviceRequests()->create([
            'title' => 'Mission de test',
            'description' => 'Description de la mission',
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
            'estimated_days' => 2,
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

    public function test_provider_can_upload_proof_for_running_mission(): void
    {
        [$client, $provider, $request, $mission] = $this->createMission('en_cours');

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/proof", [
            'proof' => UploadedFile::fake()->create('preuve.jpg', 100, 'image/jpeg'),
        ]);

        $response->assertCreated();

        $mission->refresh();

        $this->assertNotNull($mission->proof_path);
        $this->assertNotNull($mission->proof_uploaded_at);

        Storage::disk('local')->assertExists($mission->proof_path);
    }

    public function test_proof_rejected_when_mission_not_running(): void
    {
        [, $provider, , $mission] = $this->createMission('en_attente');

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/proof", [
            'proof' => UploadedFile::fake()->create('preuve.jpg', 100, 'image/jpeg'),
        ]);

        $response->assertStatus(409);
    }

    public function test_other_provider_cannot_upload_proof(): void
    {
        [, , , $mission] = $this->createMission('en_cours');

        $intruder = $this->createUserWithRole('prestataire');

        ProviderProfile::create([
            'user_id' => $intruder->id,
            'status' => 'valide',
        ]);

        Sanctum::actingAs($intruder);

        $response = $this->postJson("/api/missions/{$mission->id}/proof", [
            'proof' => UploadedFile::fake()->create('preuve.jpg', 100, 'image/jpeg'),
        ]);

        $response->assertNotFound();
    }

    public function test_client_cannot_upload_proof(): void
    {
        [$client, , , $mission] = $this->createMission('en_cours');

        Sanctum::actingAs($client);

        $response = $this->postJson("/api/missions/{$mission->id}/proof", [
            'proof' => UploadedFile::fake()->create('preuve.jpg', 100, 'image/jpeg'),
        ]);

        $response->assertForbidden();
    }

    public function test_proof_rejects_invalid_file_type(): void
    {
        [, $provider, , $mission] = $this->createMission('en_cours');

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/proof", [
            'proof' => UploadedFile::fake()->create('preuve.txt', 100, 'text/plain'),
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('proof');
    }

    public function test_owner_can_download_proof(): void
    {
        [$client, $provider, , $mission] = $this->createMission('en_cours');

        $mission->update([
            'proof_path' => 'mission-proofs/'.$mission->id.'/preuve.jpg',
            'proof_original_name' => 'preuve.jpg',
            'proof_uploaded_at' => now(),
        ]);

        Storage::disk('local')->put($mission->proof_path, 'CONTENU PREUVE');

        Sanctum::actingAs($client);

        $response = $this->get("/api/missions/{$mission->id}/proof");

        $response->assertOk();
    }

    public function test_non_owner_cannot_download_proof(): void
    {
        [, , , $mission] = $this->createMission('en_cours');

        $mission->update([
            'proof_path' => 'mission-proofs/'.$mission->id.'/preuve.jpg',
        ]);

        Storage::disk('local')->put($mission->proof_path, 'CONTENU PREUVE');

        $intruder = $this->createUserWithRole('client');

        Sanctum::actingAs($intruder);

        $response = $this->get("/api/missions/{$mission->id}/proof");

        $response->assertNotFound();
    }

    public function test_complete_requires_proof(): void
    {
        [, $provider, , $mission] = $this->createMission('en_cours');

        Sanctum::actingAs($provider);

        $response = $this->putJson("/api/missions/{$mission->id}/complete");

        $response->assertStatus(409);
    }

    public function test_client_can_generate_handover_code(): void
    {
        [$client, , , $mission] = $this->createMission('attente_confirmation');

        $mission->update([
            'proof_path' => 'mission-proofs/'.$mission->id.'/preuve.jpg',
        ]);

        Sanctum::actingAs($client);

        $response = $this->postJson("/api/missions/{$mission->id}/handover-code");

        $response->assertOk()
            ->assertJsonStructure(['data' => ['code', 'expires_in_minutes']]);

        $this->assertNotNull($mission->fresh()->handover_code_hash);
    }

    public function test_handover_code_requires_proof(): void
    {
        [$client, , , $mission] = $this->createMission('attente_confirmation');

        Sanctum::actingAs($client);

        $response = $this->postJson("/api/missions/{$mission->id}/handover-code");

        $response->assertStatus(409);
    }

    public function test_non_owner_cannot_generate_handover_code(): void
    {
        [, , , $mission] = $this->createMission('attente_confirmation');

        $mission->update([
            'proof_path' => 'mission-proofs/'.$mission->id.'/preuve.jpg',
        ]);

        $intruder = $this->createUserWithRole('client');

        Sanctum::actingAs($intruder);

        $response = $this->postJson("/api/missions/{$mission->id}/handover-code");

        $response->assertNotFound();
    }

    public function test_provider_can_verify_valid_handover_code(): void
    {
        [$client, $provider, $request, $mission] = $this->createMission('attente_confirmation');

        $code = '482913';

        $mission->update([
            'proof_path' => 'mission-proofs/'.$mission->id.'/preuve.jpg',
            'handover_code_hash' => Hash::make($code),
            'handover_code_expires_at' => now()->addMinutes(10),
        ]);

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/verify-handover", [
            'code' => $code,
        ]);

        $response->assertOk();

        $this->assertSame('livree', $mission->fresh()->status);
        $this->assertSame('livree', $request->fresh()->status);
        $this->assertNotNull($mission->fresh()->handover_code_used_at);
    }

    public function test_incorrect_handover_code_is_rejected_and_counted(): void
    {
        [, $provider, , $mission] = $this->createMission('attente_confirmation');

        $mission->update([
            'proof_path' => 'mission-proofs/'.$mission->id.'/preuve.jpg',
            'handover_code_hash' => Hash::make('482913'),
            'handover_code_expires_at' => now()->addMinutes(10),
        ]);

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/verify-handover", [
            'code' => '000000',
        ]);

        $response->assertStatus(422);
        $this->assertSame(1, $mission->fresh()->handover_code_attempts);
    }

    public function test_expired_handover_code_is_rejected(): void
    {
        [, $provider, , $mission] = $this->createMission('attente_confirmation');

        $mission->update([
            'proof_path' => 'mission-proofs/'.$mission->id.'/preuve.jpg',
            'handover_code_hash' => Hash::make('482913'),
            'handover_code_expires_at' => now()->subMinute(),
        ]);

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/verify-handover", [
            'code' => '482913',
        ]);

        $response->assertStatus(410);
    }

    public function test_used_handover_code_cannot_be_reused(): void
    {
        [, $provider, , $mission] = $this->createMission('livree');

        $mission->update([
            'proof_path' => 'mission-proofs/'.$mission->id.'/preuve.jpg',
            'handover_code_hash' => Hash::make('482913'),
            'handover_code_expires_at' => now()->addMinutes(10),
            'handover_code_used_at' => now(),
        ]);

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/verify-handover", [
            'code' => '482913',
        ]);

        $response->assertStatus(409);
    }

    public function test_handover_code_blocked_after_five_attempts(): void
    {
        [, $provider, , $mission] = $this->createMission('attente_confirmation');

        $mission->update([
            'proof_path' => 'mission-proofs/'.$mission->id.'/preuve.jpg',
            'handover_code_hash' => Hash::make('482913'),
            'handover_code_expires_at' => now()->addMinutes(10),
            'handover_code_attempts' => 5,
        ]);

        Sanctum::actingAs($provider);

        $response = $this->postJson("/api/missions/{$mission->id}/verify-handover", [
            'code' => '482913',
        ]);

        $response->assertStatus(429);
    }

    public function test_client_confirms_mission_after_handover(): void
    {
        [$client, , $request, $mission] = $this->createMission('livree');

        $mission->update([
            'handover_code_used_at' => now(),
        ]);

        Sanctum::actingAs($client);

        $response = $this->putJson("/api/missions/{$mission->id}/confirm");

        $response->assertOk();

        $this->assertSame('terminee', $mission->fresh()->status);
        $this->assertSame('terminee', $request->fresh()->status);
    }

    public function test_confirm_rejected_without_validated_handover(): void
    {
        [$client, , , $mission] = $this->createMission('attente_confirmation');

        Sanctum::actingAs($client);

        $response = $this->putJson("/api/missions/{$mission->id}/confirm");

        $response->assertStatus(409);
    }

    public function test_guest_cannot_access_handover_endpoints(): void
    {
        [, , , $mission] = $this->createMission('en_cours');

        $this->postJson("/api/missions/{$mission->id}/proof", [
            'proof' => UploadedFile::fake()->create('preuve.jpg', 100, 'image/jpeg'),
        ])->assertUnauthorized();

        $this->getJson("/api/missions/{$mission->id}/proof")->assertUnauthorized();

        $this->postJson("/api/missions/{$mission->id}/handover-code")->assertUnauthorized();

        $this->postJson("/api/missions/{$mission->id}/verify-handover", [
            'code' => '123456',
        ])->assertUnauthorized();
    }
}
