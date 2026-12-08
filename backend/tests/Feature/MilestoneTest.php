<?php

namespace Tests\Feature;

use App\Models\Mission;
use App\Models\Offer;
use App\Models\Payment;
use App\Models\ProviderProfile;
use App\Models\Review;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class MilestoneTest extends TestCase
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

    private function createMission(string $status = 'en_cours', int $price = 30000): array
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
            'price' => $price,
            'estimated_days' => 1,
            'status' => 'acceptee',
        ]);

        $mission = Mission::create([
            'offer_id' => $offer->id,
            'service_request_id' => $request->id,
            'provider_id' => $provider->id,
            'status' => $status,
        ]);

        return [$client, $provider, $mission];
    }

    public function test_client_can_pay_by_milestone(): void
    {
        [$client, $provider, $mission] = $this->createMission();

        Sanctum::actingAs($client);

        $response = $this->postJson("/api/missions/{$mission->id}/payments", [
            'milestone' => 'acompte',
            'amount' => 10000,
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.status', 'sequestre')
            ->assertJsonPath('data.amount', 10000)
            ->assertJsonPath('data.milestone', 'acompte');
    }

    public function test_milestone_requires_amount(): void
    {
        [$client, , $mission] = $this->createMission();

        Sanctum::actingAs($client);

        $this->postJson("/api/missions/{$mission->id}/payments", [
            'milestone' => 'acompte',
        ])->assertUnprocessable()->assertJsonValidationErrors('amount');
    }

    public function test_amount_without_milestone_is_rejected(): void
    {
        [$client, , $mission] = $this->createMission();

        Sanctum::actingAs($client);

        $this->postJson("/api/missions/{$mission->id}/payments", [
            'amount' => 10000,
        ])->assertUnprocessable();
    }

    public function test_multiple_milestones_allowed_within_offer_price(): void
    {
        [$client, , $mission] = $this->createMission('en_cours', 30000);

        Sanctum::actingAs($client);

        $this->postJson("/api/missions/{$mission->id}/payments", [
            'milestone' => 'acompte',
            'amount' => 10000,
        ])->assertCreated();

        $this->postJson("/api/missions/{$mission->id}/payments", [
            'milestone' => 'solde',
            'amount' => 20000,
        ])->assertCreated();

        $this->assertSame(2, Payment::count());
        $this->assertSame(30000, Payment::sum('amount'));
    }

    public function test_duplicate_milestone_is_rejected(): void
    {
        [$client, , $mission] = $this->createMission();

        Sanctum::actingAs($client);

        $this->postJson("/api/missions/{$mission->id}/payments", [
            'milestone' => 'acompte',
            'amount' => 10000,
        ])->assertCreated();

        $this->postJson("/api/missions/{$mission->id}/payments", [
            'milestone' => 'acompte',
            'amount' => 5000,
        ])->assertConflict();
    }

    public function test_total_milestones_cannot_exceed_offer_price(): void
    {
        [$client, , $mission] = $this->createMission('en_cours', 30000);

        Sanctum::actingAs($client);

        $this->postJson("/api/missions/{$mission->id}/payments", [
            'milestone' => 'acompte',
            'amount' => 25000,
        ])->assertCreated();

        $this->postJson("/api/missions/{$mission->id}/payments", [
            'milestone' => 'solde',
            'amount' => 10000,
        ])->assertConflict();
    }

    public function test_handover_sends_all_escrowed_milestones(): void
    {
        [$client, $provider, $mission] = $this->createMission('attente_confirmation', 30000);
        $mission->update(['proof_path' => 'proofs/test.jpg']);

        Sanctum::actingAs($client);

        foreach ([['acompte', 10000], ['solde', 20000]] as [$milestone, $amount]) {
            $this->postJson("/api/missions/{$mission->id}/payments", [
                'milestone' => $milestone,
                'amount' => $amount,
            ])->assertCreated();
        }

        $handoverCode = $this->postJson("/api/missions/{$mission->id}/handover-code")
            ->assertOk()
            ->json('data.code');

        Sanctum::actingAs($provider);
        $this->postJson("/api/missions/{$mission->id}/verify-handover", [
            'code' => $handoverCode,
        ])->assertOk();

        $this->assertSame(0, Payment::where('status', 'sequestre')->count());
        $this->assertSame(2, Payment::where('status', 'versement_envoye')->count());

        // Chaque jalon se clôture via son propre code OTP.
        foreach (Payment::all() as $payment) {
            $otp = $this->postJson("/api/payments/{$payment->id}/request-confirmation")
                ->assertOk()
                ->json('data.confirmation_code');

            $this->postJson("/api/payments/{$payment->id}/confirm-receipt", [
                'code' => $otp,
            ])->assertOk();
        }

        $this->assertSame(2, Payment::where('status', 'cloture')->count());
    }

    public function test_participants_can_view_mission_review(): void
    {
        [$client, $provider, $mission] = $this->createMission('terminee');

        Review::create([
            'mission_id' => $mission->id,
            'client_id' => $client->id,
            'provider_id' => $provider->id,
            'rating' => 5,
            'comment' => 'Excellent travail.',
        ]);

        Sanctum::actingAs($provider);

        $this->getJson("/api/missions/{$mission->id}/review")
            ->assertOk()
            ->assertJsonPath('data.rating', 5)
            ->assertJsonPath('data.comment', 'Excellent travail.');
    }

    public function test_review_show_requires_participation(): void
    {
        [, , $mission] = $this->createMission('terminee');

        $intruder = $this->createUserWithRole('client');
        Sanctum::actingAs($intruder);

        $this->getJson("/api/missions/{$mission->id}/review")->assertNotFound();
    }

    public function test_review_show_returns_404_when_no_review(): void
    {
        [$client, , $mission] = $this->createMission('terminee');

        Sanctum::actingAs($client);

        $this->getJson("/api/missions/{$mission->id}/review")->assertNotFound();
    }
}
