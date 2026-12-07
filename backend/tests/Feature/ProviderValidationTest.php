<?php

namespace Tests\Feature;

use App\Models\ProviderProfile;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProviderValidationTest extends TestCase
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

        $role = Role::where('slug', $slug)->firstOrFail();

        $user->roles()->attach($role->id);

        return $user;
    }

    private function createPendingProfile(): ProviderProfile
    {
        $provider = $this->createUserWithRole('prestataire');

        return ProviderProfile::create([
            'user_id' => $provider->id,
            'status' => 'en_attente',
        ]);
    }

    public function test_responsable_can_list_pending_providers(): void
    {
        $responsable = $this->createUserWithRole('responsable');
        $this->createPendingProfile();

        Sanctum::actingAs($responsable);

        $this->getJson('/api/providers/pending')
            ->assertOk()
            ->assertJsonPath('data.0.status', 'en_attente');
    }

    public function test_client_cannot_access_provider_validation(): void
    {
        $client = $this->createUserWithRole('client');

        Sanctum::actingAs($client);

        $this->getJson('/api/providers/pending')
            ->assertForbidden();
    }

    public function test_responsable_can_view_provider_profile(): void
    {
        $responsable = $this->createUserWithRole('responsable');
        $profile = $this->createPendingProfile();

        Sanctum::actingAs($responsable);

        $this->getJson('/api/providers/profiles/'.$profile->id)
            ->assertOk()
            ->assertJsonPath('data.id', $profile->id);
    }

    public function test_responsable_can_approve_pending_provider(): void
    {
        $responsable = $this->createUserWithRole('responsable');
        $profile = $this->createPendingProfile();

        Sanctum::actingAs($responsable);

        $this->putJson('/api/providers/profiles/'.$profile->id.'/approve')
            ->assertOk()
            ->assertJsonPath('data.status', 'valide')
            ->assertJsonPath('data.validated_by', $responsable->id);

        $this->assertDatabaseHas('provider_profiles', [
            'id' => $profile->id,
            'status' => 'valide',
            'validated_by' => $responsable->id,
        ]);
    }

    public function test_responsable_can_reject_provider_with_reason(): void
    {
        $responsable = $this->createUserWithRole('responsable');
        $profile = $this->createPendingProfile();

        Sanctum::actingAs($responsable);

        $this->putJson('/api/providers/profiles/'.$profile->id.'/reject', [
            'rejection_reason' => 'Document illisible.',
        ])
            ->assertOk()
            ->assertJsonPath('data.status', 'rejete')
            ->assertJsonPath('data.rejection_reason', 'Document illisible.');

        $this->assertDatabaseHas('provider_profiles', [
            'id' => $profile->id,
            'status' => 'rejete',
            'rejection_reason' => 'Document illisible.',
        ]);
    }

    public function test_rejection_requires_a_reason(): void
    {
        $responsable = $this->createUserWithRole('responsable');
        $profile = $this->createPendingProfile();

        Sanctum::actingAs($responsable);

        $this->putJson('/api/providers/profiles/'.$profile->id.'/reject', [
            'rejection_reason' => '',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('rejection_reason');
    }

    public function test_provider_cannot_be_decided_twice(): void
    {
        $responsable = $this->createUserWithRole('responsable');
        $profile = $this->createPendingProfile();

        Sanctum::actingAs($responsable);

        $this->putJson('/api/providers/profiles/'.$profile->id.'/approve')
            ->assertOk();

        $this->putJson('/api/providers/profiles/'.$profile->id.'/approve')
            ->assertStatus(409);
    }
}
