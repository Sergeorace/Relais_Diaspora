<?php

namespace Database\Seeders;

use App\Models\Alert;
use App\Models\AppNotification;
use App\Models\ContactDetection;
use App\Models\Dispute;
use App\Models\Message;
use App\Models\Mission;
use App\Models\Offer;
use App\Models\Payment;
use App\Models\PaymentEntry;
use App\Models\PlatformSetting;
use App\Models\Review;
use App\Models\Role;
use App\Models\ServiceRequest;
use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    public function run(): void
    {
        $this->call([
            RoleSeeder::class,
            PermissionSeeder::class,
            RolePermissionSeeder::class,
        ]);

        PlatformSetting::current();

        $seedDemo = !app()->isProduction()
            || filter_var(env('SEED_DEMO_DATA', false), FILTER_VALIDATE_BOOL);

        if (!$seedDemo) {
            return;
        }

        $clientRole = Role::where('slug', 'client')->firstOrFail();
        $providerRole = Role::where('slug', 'prestataire')->firstOrFail();
        $respRole = Role::where('slug', 'responsable')->firstOrFail();
        $adminRole = Role::where('slug', 'admin')->firstOrFail();

        $client = User::firstOrCreate(
            ['email' => 'akouvi.montreal@example.test'],
            [
                'name' => 'Akouvi D.',
                'password' => Hash::make('Diaspora@2026!'),
                'email_verified_at' => now(),
            ]
        );
        $client->roles()->syncWithoutDetaching([$clientRole->id]);

        $provider = User::firstOrCreate(
            ['email' => 'koffi.lome@example.test'],
            [
                'name' => 'Koffi M.',
                'password' => Hash::make('Relais@2026!'),
                'email_verified_at' => now(),
            ]
        );
        $provider->roles()->syncWithoutDetaching([$providerRole->id]);
        $provider->providerProfile()->firstOrCreate([], [
            'status' => 'valide',
            'validated_at' => now(),
            'identity_document_path' => 'seeded/koffi-cni.pdf',
            'identity_document_submitted_at' => now()->subDays(10),
        ]);

        $pendingProvider = User::firstOrCreate(
            ['email' => 'ama.lome@example.test'],
            [
                'name' => 'Ama K.',
                'password' => Hash::make('Relais@2026!'),
                'email_verified_at' => now(),
            ]
        );
        $pendingProvider->roles()->syncWithoutDetaching([$providerRole->id]);
        $pendingProvider->providerProfile()->firstOrCreate([], [
            'status' => 'en_attente',
            'identity_document_path' => 'seeded/ama-cni.pdf',
            'identity_document_submitted_at' => now()->subDay(),
        ]);

        $responsable = User::firstOrCreate(
            ['email' => 'afi.responsable@example.test'],
            [
                'name' => 'Afi R.',
                'password' => Hash::make('Moderation@2026!'),
                'email_verified_at' => now(),
            ]
        );
        $responsable->roles()->syncWithoutDetaching([$respRole->id]);

        $admin = User::firstOrCreate(
            ['email' => 'admin@relais-diaspora.test'],
            [
                'name' => 'Admin Système',
                'password' => Hash::make('Admin@2026!'),
                'email_verified_at' => now(),
            ]
        );
        $admin->roles()->syncWithoutDetaching([$adminRole->id]);

        if (ServiceRequest::count() > 0) {
            $this->seedSampleDetections($client, $provider, $pendingProvider, Mission::value('id'));

            return;
        }

        // Demande 1 : Course attribuée + mission active + paiement séquestré
        $req1 = ServiceRequest::create([
            'user_id' => $client->id,
            'type' => ServiceRequest::TYPE_COURSE,
            'title' => 'Courses alimentaires familiales — Grand Marché Lomé',
            'description' => 'Riz parfumé 25kg, huile végétale 5L et produits frais pour maman à Tokoin.',
            'reference' => 'RD-2026-0001',
            'public_zone' => 'Tokoin, Lomé',
            'budget_max_xof' => 45000,
            'budget_plafond' => 45000,
            'course_location' => 'Tokoin, Lomé',
            'course_deadline' => now()->addDays(2),
            'deadline_at' => now()->addDays(2),
            'details' => [
                'items' => [
                    ['name' => 'Riz parfumé 25kg', 'quantity' => 1, 'details' => 'Sac fermé'],
                    ['name' => 'Huile végétale 5L', 'quantity' => 1, 'details' => null],
                ],
            ],
            'status' => 'attribuee',
        ]);
        $req1->items()->createMany([
            ['name' => 'Riz parfumé 25kg', 'quantity' => 1, 'details' => 'Sac fermé'],
            ['name' => 'Huile végétale 5L', 'quantity' => 1, 'details' => null],
        ]);

        $offer1 = Offer::create([
            'service_request_id' => $req1->id,
            'provider_id' => $provider->id,
            'description' => 'Disponible dès ce matin au Grand Marché, livraison soignée à Tokoin.',
            'price' => 40000,
            'estimated_days' => 1,
            'status' => 'acceptee',
        ]);

        $deliveryCode = '482910';
        $mission1 = Mission::create([
            'offer_id' => $offer1->id,
            'service_request_id' => $req1->id,
            'provider_id' => $provider->id,
            'status' => 'en_cours',
            'started_at' => now()->subHours(2),
            'reference' => 'RD-2026-0001',
            'current_zone' => 'Grand Marché → Tokoin',
            'progress_percent' => 55,
            'delivery_code_preview' => $deliveryCode,
            'handover_code_hash' => Hash::make($deliveryCode),
            'handover_code_expires_at' => now()->addDays(7),
            'steps_json' => [
                [
                    'id' => 1,
                    'step_status' => 'assigned',
                    'comment' => 'Offre acceptée, mission attribuée.',
                    'proof_url' => null,
                    'proof_label' => null,
                    'actor' => ['id' => $client->id, 'pseudonym' => $client->name, 'role' => 'client', 'verification_status' => 'approved', 'rating_average' => 4.8, 'rating_count' => 0, 'is_restricted' => false],
                    'created_at' => now()->subHours(3)->toISOString(),
                ],
                [
                    'id' => 2,
                    'step_status' => 'in_progress',
                    'comment' => 'Achats en cours au Grand Marché de Lomé.',
                    'proof_url' => null,
                    'proof_label' => null,
                    'actor' => ['id' => $provider->id, 'pseudonym' => $provider->name, 'role' => 'intervenant', 'verification_status' => 'approved', 'rating_average' => 4.9, 'rating_count' => 1, 'is_restricted' => false],
                    'created_at' => now()->subHours(2)->toISOString(),
                ],
            ],
            'milestones_json' => [],
        ]);

        Message::create([
            'mission_id' => $mission1->id,
            'user_id' => $client->id,
            'body' => 'Bonjour Koffi, merci pour votre réactivité. Tenez-moi informée une fois au marché.',
            'moderation_action' => 'allowed',
            'risk_score' => 0,
        ]);
        Message::create([
            'mission_id' => $mission1->id,
            'user_id' => $provider->id,
            'body' => 'Bonjour Akouvi, je viens de récupérer le sac de riz, je passe aux légumes.',
            'moderation_action' => 'allowed',
            'risk_score' => 0,
        ]);

        $payment1 = Payment::create([
            'mission_id' => $mission1->id,
            'payer_id' => $client->id,
            'payee_id' => $provider->id,
            'amount' => 40000,
            'fee_xof' => 2000,
            'total_xof' => 42000,
            'method' => 'mobile_money',
            'exchange_rate_note' => '1 EUR ≈ 655,957 XOF (indicatif)',
            'status' => Payment::STATUS_CONTESTE,
            'reference' => 'SIM-RD20260001',
            'paid_at' => now()->subHours(3),
            'disputed_at' => now()->subHour(),
            'disputed_by' => $client->id,
            'dispute_reason' => 'Vérification quantité d\'huile livrée demandée au support.',
        ]);

        PaymentEntry::create([
            'payment_id' => $payment1->id,
            'type' => 'funds_confirmed',
            'from_status' => Payment::STATUS_ATTENTE_FONDS,
            'to_status' => Payment::STATUS_SEQUESTRE,
            'actor_type' => 'webhook',
            'reference' => 'EVT-SEED-0001',
            'created_at' => now()->subHours(3),
        ]);

        PaymentEntry::create([
            'payment_id' => $payment1->id,
            'type' => 'dispute_opened',
            'from_status' => Payment::STATUS_SEQUESTRE,
            'to_status' => Payment::STATUS_CONTESTE,
            'actor_type' => $client->getMorphClass(),
            'actor_id' => $client->id,
            'reference' => 'EVT-SEED-0002',
            'created_at' => now()->subHour(),
        ]);

        // Demande 2 : Ouverte aux offres des intervenants
        $req2 = ServiceRequest::create([
            'user_id' => $client->id,
            'type' => ServiceRequest::TYPE_MAISON,
            'title' => 'Inspection & entretien villa familiale — Baguida',
            'description' => 'Visite de contrôle hebdomadaire avec relevé compteur et photos du jardin.',
            'reference' => 'RD-2026-0002',
            'public_zone' => 'Baguida, Lomé',
            'house_address' => 'Rue des Cocotiers, Parcelle 14, Baguida',
            'house_period_start' => now()->addDay()->toDateString(),
            'house_period_end' => now()->addDays(14)->toDateString(),
            'budget_max_xof' => 30000,
            'deadline_at' => now()->addDays(5),
            'details' => [
                'house_period_start' => now()->addDay()->toDateString(),
                'house_period_end' => now()->addDays(14)->toDateString(),
            ],
            'status' => 'ouverte',
        ]);

        Offer::create([
            'service_request_id' => $req2->id,
            'provider_id' => $provider->id,
            'description' => 'Je peux assurer les 2 visites hebdomadaires avec rapport photo complet.',
            'price' => 25000,
            'estimated_days' => 2,
            'status' => 'en_attente',
        ]);

        // Alerte de modération + Litige d'exemple
        Alert::create([
            'type' => Alert::TYPE_CONTACT_DETECTE,
            'user_id' => $pendingProvider->id,
            'mission_id' => $mission1->id,
            'status' => 'open',
            'category' => 'phone',
            'excerpt' => 'Appelez-moi au +228 90 •• •• •• pour finaliser dehors',
            'score' => 45,
            'details' => ['category' => 'phone', 'score' => 45],
        ]);

        $this->seedSampleDetections($client, $provider, $pendingProvider, $mission1->id);

        Dispute::create([
            'mission_id' => $mission1->id,
            'payment_id' => $payment1->id,
            'opened_by' => $client->id,
            'reason' => 'Vérification quantité d\'huile livrée demandée au support.',
            'status' => Dispute::STATUS_OUVERTE,
            'evidence_urls' => [],
            'timeline_notes' => ['Dossier créé pour revue par le responsable.'],
        ]);

        Review::create([
            'mission_id' => $mission1->id,
            'client_id' => $client->id,
            'provider_id' => $provider->id,
            'rating' => 5,
            'comment' => 'Communication claire et respectueuse de la confidentialité.',
        ]);

        AppNotification::create([
            'user_id' => $client->id,
            'title' => 'Mission RD-2026-0001 en cours',
            'body' => 'Koffi M. effectue vos courses au Grand Marché de Lomé.',
            'category' => 'mission',
            'target_url' => "/missions/{$mission1->id}",
            'read' => false,
        ]);

        AppNotification::create([
            'user_id' => $provider->id,
            'title' => 'Séquestre confirmé',
            'body' => '40 000 FCFA sécurisés pour la mission RD-2026-0001.',
            'category' => 'payment',
            'target_url' => '/payments',
            'read' => false,
        ]);
    }

    /**
     * Crée quelques détections de démonstration sur les 7 derniers jours
     * sans dépasser le seuil de récidive (3) pour aucun compte.
     */
    private function seedSampleDetections(
        User $client,
        User $provider,
        User $pendingProvider,
        ?int $missionId
    ): void {
        if (ContactDetection::count() > 0) {
            return;
        }

        $samples = [
            [$provider, 5, 'message', [['type' => 'demande_contact', 'excerpt' => 'appelez-moi ce soir']]],
            [$pendingProvider, 4, 'offer', [['type' => 'telephone', 'excerpt' => '+228 90 •• •• ••']]],
            [$client, 2, 'message', [['type' => 'reseau_social', 'excerpt' => 'WhatsApp']]],
            [$pendingProvider, 0, 'message', [['type' => 'telephone', 'excerpt' => '+228 90 •• •• ••']]],
        ];

        foreach ($samples as [$user, $daysAgo, $context, $detections]) {
            $timestamp = now()->subDays($daysAgo);
            $entry = new ContactDetection([
                'user_id' => $user->id,
                'context' => $context,
                'context_id' => $missionId,
                'detections' => $detections,
                'action' => 'masque',
            ]);
            $entry->created_at = $timestamp;
            $entry->updated_at = $timestamp;
            $entry->save();
        }
    }
}
