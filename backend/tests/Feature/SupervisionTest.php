<?php

namespace Tests\Feature;

use App\Models\Mission;
use App\Models\Offer;
use App\Models\Payment;
use App\Models\ProviderProfile;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SupervisionTest extends TestCase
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

    public function test_responsable_can_view_supervision_dashboard(): void
    {
        $manager = $this->createUserWithRole('responsable');

        Sanctum::actingAs($manager);

        $this->getJson('/api/supervision')
            ->assertOk()
            ->assertJsonStructure([
                'data' => [
                    'users' => ['total', 'par_role'],
                    'requests' => ['total', 'par_statut', 'par_type'],
                    'missions' => ['total', 'par_statut'],
                    'payments' => ['total', 'montant_total', 'par_statut', 'contestes'],
                    'alerts' => ['total', 'par_statut'],
                    'disputes' => ['total', 'par_statut'],
                    'detections_contacts' => ['total', '7 derniers jours'],
                ],
            ]);
    }

    public function test_admin_can_view_supervision_dashboard(): void
    {
        $admin = $this->createUserWithRole('admin');

        Sanctum::actingAs($admin);

        $this->getJson('/api/supervision')->assertOk();
    }

    public function test_client_and_provider_cannot_view_dashboard(): void
    {
        $client = $this->createUserWithRole('client');
        Sanctum::actingAs($client);
        $this->getJson('/api/supervision')->assertForbidden();

        $provider = $this->createUserWithRole('prestataire');
        Sanctum::actingAs($provider);
        $this->getJson('/api/supervision')->assertForbidden();
    }

    public function test_guest_cannot_view_dashboard(): void
    {
        $this->getJson('/api/supervision')->assertUnauthorized();
    }

    public function test_dashboard_reports_aggregated_counts(): void
    {
        $manager = $this->createUserWithRole('responsable');
        $client = $this->createUserWithRole('client');

        $request = $client->serviceRequests()->create([
            'type' => 'service',
            'title' => 'Mission test',
            'description' => 'Description.',
            'service_category' => 'Ménage',
            'service_appointment' => now()->addDay(),
            'status' => 'attribuee',
        ]);

        $provider = $this->createUserWithRole('prestataire');
        ProviderProfile::create(['user_id' => $provider->id, 'status' => 'valide']);

        $offer = Offer::create([
            'service_request_id' => $request->id,
            'provider_id' => $provider->id,
            'description' => 'Offre.',
            'price' => 20000,
            'estimated_days' => 1,
            'status' => 'acceptee',
        ]);

        Mission::create([
            'offer_id' => $offer->id,
            'service_request_id' => $request->id,
            'provider_id' => $provider->id,
            'status' => 'en_cours',
        ]);

        Sanctum::actingAs($manager);

        $response = $this->getJson('/api/supervision')->assertOk();

        $this->assertSame(1, $response->json('data.missions.total'));
        $this->assertSame(1, $response->json('data.requests.total'));
        $this->assertSame(1, $response->json('data.missions.par_statut.en_cours'));
    }
}
