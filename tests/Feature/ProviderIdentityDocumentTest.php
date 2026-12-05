<?php

namespace Tests\Feature;

use App\Models\Permission;
use App\Models\ProviderProfile;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProviderIdentityDocumentTest extends TestCase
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

        $role = Role::where('slug', $slug)->firstOrFail();

        $user->roles()->attach($role);

        return $user;
    }

    public function test_provider_can_upload_identity_document(): void
    {
        $provider = $this->createUserWithRole('prestataire');

        $profile = ProviderProfile::create([
            'user_id' => $provider->id,
            'status' => 'en_attente',
        ]);

        Sanctum::actingAs($provider);

        $response = $this->postJson('/api/provider/identity-document', [
            'identity_document' => UploadedFile::fake()->create('identity.jpg', 100, 'image/jpeg'),
        ]);

        $response->assertCreated()
            ->assertJsonPath('message', 'Pièce d’identité déposée avec succès.')
            ->assertJsonMissingPath('identity_document_path');

        $profile->refresh();

        $this->assertNotNull($profile->identity_document_path);
        $this->assertNotNull($profile->identity_document_submitted_at);
        $this->assertSame('en_attente', $profile->status);

        Storage::disk('local')->assertExists(
            $profile->identity_document_path
        );
    }

    public function test_client_cannot_upload_identity_document(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $response = $this->postJson('/api/provider/identity-document', [
            'identity_document' => UploadedFile::fake()->create('identity.jpg', 100, 'image/jpeg'),
        ]);

        $response->assertForbidden();
    }

    public function test_responsable_can_download_provider_identity_document(): void
    {
        $provider = $this->createUserWithRole('prestataire');

        $profile = ProviderProfile::create([
            'user_id' => $provider->id,
            'status' => 'en_attente',
            'identity_document_path' => 'provider-identity-documents/'.$provider->id.'/identity.pdf',
        ]);

        Storage::disk('local')->put(
            $profile->identity_document_path,
            'CONTENU DOCUMENT TEST'
        );

        $responsable = $this->createUserWithRole('responsable');

        Sanctum::actingAs($responsable);

        $response = $this->get(
            '/api/providers/profiles/'.$profile->id.'/identity-document'
        );

        $response->assertOk()
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('Content-Disposition', 'attachment; filename=piece-identite-prestataire-'.$profile->id.'.pdf');
    }

    public function test_client_cannot_download_provider_identity_document(): void
    {
        $provider = $this->createUserWithRole('prestataire');

        $profile = ProviderProfile::create([
            'user_id' => $provider->id,
            'status' => 'en_attente',
            'identity_document_path' => 'provider-identity-documents/'.$provider->id.'/identity.pdf',
        ]);

        Storage::disk('local')->put(
            $profile->identity_document_path,
            'CONTENU DOCUMENT TEST'
        );

        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $response = $this->get(
            '/api/providers/profiles/'.$profile->id.'/identity-document'
        );

        $response->assertForbidden();
    }

    public function test_download_returns_404_when_document_does_not_exist(): void
    {
        $provider = $this->createUserWithRole('prestataire');

        $profile = ProviderProfile::create([
            'user_id' => $provider->id,
            'status' => 'en_attente',
        ]);

        $responsable = $this->createUserWithRole('responsable');

        Sanctum::actingAs($responsable);

        $response = $this->getJson(
            '/api/providers/profiles/'.$profile->id.'/identity-document'
        );

        $response->assertNotFound();
    }

    public function test_provider_cannot_upload_invalid_document_format(): void
    {
        $provider = $this->createUserWithRole('prestataire');

        ProviderProfile::create([
            'user_id' => $provider->id,
            'status' => 'en_attente',
        ]);

        Sanctum::actingAs($provider);

        $response = $this->postJson('/api/provider/identity-document', [
            'identity_document' => UploadedFile::fake()->create('identity.txt', 100, 'text/plain'),
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('identity_document');
    }

    public function test_validated_provider_cannot_replace_identity_document(): void
    {
        $provider = $this->createUserWithRole('prestataire');

        ProviderProfile::create([
            'user_id' => $provider->id,
            'status' => 'valide',
        ]);

        Sanctum::actingAs($provider);

        $response = $this->postJson('/api/provider/identity-document', [
            'identity_document' => UploadedFile::fake()->create('identity.jpg', 100, 'image/jpeg'),
        ]);

        $response->assertStatus(409);
    }
}
