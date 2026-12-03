<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\ContactDetection;
use App\Models\Dispute;
use App\Models\Message;
use App\Models\Milestone;
use App\Models\Mission;
use App\Models\MissionStep;
use App\Models\Offer;
use App\Models\Payment;
use App\Models\PaymentLedgerEntry;
use App\Models\PlatformSetting;
use App\Models\ServiceRequest;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    /**
     * Peuple la base PostgreSQL selon le cahier des charges Relais Diaspora.
     */
    public function run(): void
    {
        $settings = [
            ['key' => 'recidive_threshold', 'value' => '3', 'description' => 'Nombre d alertes avant restriction automatique'],
            ['key' => 'recidive_window_days', 'value' => '7', 'description' => 'Fenetre glissante de recidive en jours'],
            ['key' => 'dispute_timeout_hours', 'value' => '72', 'description' => 'Delai d ouverture automatique de litige (h)'],
            ['key' => 'platform_fee_percent', 'value' => '5', 'description' => 'Commission plateforme en pourcentage'],
            ['key' => 'platform_fee_min_xof', 'value' => '500', 'description' => 'Frais minimum en FCFA'],
        ];

        foreach ($settings as $setting) {
            PlatformSetting::updateOrCreate(['key' => $setting['key']], $setting);
        }

        $client = User::firstOrCreate(
            ['email' => 'akouvi.montreal@example.test'],
            [
                'pseudonym' => 'Akouvi_Mtl',
                'full_name' => 'Akouvi Mensah',
                'phone_encrypted' => '+15145550101',
                'password' => 'Diaspora@2026!',
                'role' => 'client',
                'verification_status' => 'approved',
                'consent_accepted_at' => now(),
                'data_retention_until' => now()->addYear(),
                'otp_verified_at' => now(),
                'rating_average' => 5.00,
            ]
        );

        $intervenant = User::firstOrCreate(
            ['email' => 'koffi.lome@example.test'],
            [
                'pseudonym' => 'Koffi_Lom',
                'full_name' => 'Koffi Adzo',
                'phone_encrypted' => '+22890112233',
                'password' => 'Relais@2026!',
                'role' => 'intervenant',
                'verification_status' => 'approved',
                'consent_accepted_at' => now(),
                'data_retention_until' => now()->addYear(),
                'otp_verified_at' => now(),
                'rating_average' => 4.90,
                'rating_count' => 14,
            ]
        );

        User::firstOrCreate(
            ['email' => 'afi.responsable@example.test'],
            [
                'pseudonym' => 'Afi_Resp',
                'full_name' => 'Afi Responsable',
                'password' => 'Moderation@2026!',
                'role' => 'responsable',
                'verification_status' => 'approved',
                'consent_accepted_at' => now(),
                'data_retention_until' => now()->addYear(),
                'otp_verified_at' => now(),
            ]
        );

        User::firstOrCreate(
            ['email' => 'admin@relais-diaspora.test'],
            [
                'pseudonym' => 'Admin_Sys',
                'full_name' => 'Amélé Rolande GOLI',
                'password' => 'Admin@2026!',
                'role' => 'admin',
                'verification_status' => 'approved',
                'consent_accepted_at' => now(),
                'data_retention_until' => now()->addYear(),
                'otp_verified_at' => now(),
            ]
        );

        User::firstOrCreate(
            ['email' => 'kodjo.services@example.test'],
            [
                'pseudonym' => 'Kodjo_Services',
                'full_name' => 'Kodjo Mensan',
                'password' => 'Relais@2026!',
                'role' => 'intervenant',
                'verification_status' => 'pending',
                'consent_accepted_at' => now(),
                'data_retention_until' => now()->addYear(),
                'otp_verified_at' => now(),
            ]
        );

        // 4 demandes couvrant les 4 types du cahier des charges
        $reqCourse = ServiceRequest::firstOrCreate(
            ['reference' => 'RD-2026-0001'],
            [
                'client_id' => $client->id,
                'type' => 'course',
                'title' => 'Provisions mensuelles pour maman à Tokoin',
                'description' => 'Achat de riz parfumé 25kg, huile végétale 5L et lait concentré au grand marché.',
                'public_zone' => 'Tokoin Ramco, Lomé',
                'private_location' => 'Rue des Cocotiers, Maison n° 14 (visible après attribution)',
                'budget_max_xof' => 45000,
                'deadline_at' => now()->addDays(5),
                'details' => ['items' => ['1 sac de riz 25kg', '1 bidon huile 5L', '6 boîtes de lait'], 'receipt_required' => true],
                'status' => 'assigned',
            ]
        );

        $reqMaison = ServiceRequest::firstOrCreate(
            ['reference' => 'RD-2026-0002'],
            [
                'client_id' => $client->id,
                'type' => 'maison',
                'title' => 'Gardiennage maison familiale inoccupée',
                'description' => 'Vérification des ouvertures, aération des pièces et contrôle compteur eau/électricité.',
                'public_zone' => 'Baguida Plage, Lomé',
                'private_location' => 'Lot 28B derrière l école primaire Baguida',
                'budget_max_xof' => 25000,
                'deadline_at' => now()->addDays(6),
                'details' => ['period_start' => '2026-12-01', 'period_end' => '2026-12-31', 'photos_required' => 6],
                'status' => 'published',
            ]
        );

        $reqConstruction = ServiceRequest::firstOrCreate(
            ['reference' => 'RD-2026-0003'],
            [
                'client_id' => $client->id,
                'type' => 'construction',
                'title' => 'Reprise du mur de clôture côté ouest',
                'description' => 'Réfection de 8 mètres de mur en agglos + enduit ciment et suivi par jalons.',
                'public_zone' => 'Adidogomé Amadahomé, Lomé',
                'private_location' => 'Parcelle 114, Von Pharmacie Espoir',
                'budget_max_xof' => 180000,
                'deadline_at' => now()->addDays(10),
                'details' => ['quote_reference' => 'DEV-2026-88', 'dated_photos_required' => true],
                'status' => 'assigned',
            ]
        );

        ServiceRequest::firstOrCreate(
            ['reference' => 'RD-2026-0004'],
            [
                'client_id' => $client->id,
                'type' => 'service',
                'title' => 'Dépannage plomberie salle d eau parentale',
                'description' => 'Remplacement d un robinet d arrêt et contrôle d étanchéité.',
                'public_zone' => 'Kégué, Lomé',
                'private_location' => 'Quartier Kégué Stade, rue B',
                'budget_max_xof' => 18000,
                'deadline_at' => now()->addDays(4),
                'details' => ['category' => 'Plomberie', 'appointment_window' => 'Matin 09h-12h'],
                'status' => 'published',
            ]
        );

        $offer1 = Offer::firstOrCreate(
            ['request_id' => $reqCourse->id, 'intervenant_id' => $intervenant->id],
            [
                'amount_xof' => 42000,
                'estimated_delay_hours' => 4,
                'proposal_note' => 'Disponible immédiatement avec ticket de caisse et photo.',
                'status' => 'accepted',
            ]
        );

        Offer::firstOrCreate(
            ['request_id' => $reqMaison->id, 'intervenant_id' => $intervenant->id],
            [
                'amount_xof' => 22000,
                'estimated_delay_hours' => 6,
                'proposal_note' => 'Rapport complet avec 6 photos nettoyées EXIF.',
                'status' => 'pending',
            ]
        );

        $offer3 = Offer::firstOrCreate(
            ['request_id' => $reqConstruction->id, 'intervenant_id' => $intervenant->id],
            [
                'amount_xof' => 180000,
                'estimated_delay_hours' => 48,
                'proposal_note' => 'Équipe de maçons qualifiés, découpage en 3 jalons vérifiables.',
                'status' => 'accepted',
            ]
        );

        $mission1 = Mission::firstOrCreate(
            ['request_id' => $reqCourse->id],
            [
                'accepted_offer_id' => $offer1->id,
                'client_id' => $client->id,
                'intervenant_id' => $intervenant->id,
                'status' => 'en_route',
                'progress_percent' => 70,
                'current_zone' => 'Tokoin Ramco, Lomé',
                'delivery_code_hash' => Hash::make('8K4P9Z'),
                'delivery_code_hint' => '8K4P9Z',
            ]
        );

        if ($mission1->steps()->count() === 0) {
            MissionStep::create(['mission_id' => $mission1->id, 'actor_id' => $client->id, 'step_status' => 'assigned', 'comment' => 'Offre acceptée par Akouvi_Mtl']);
            MissionStep::create(['mission_id' => $mission1->id, 'actor_id' => $intervenant->id, 'step_status' => 'in_progress', 'comment' => 'Séquestre 42 000 FCFA confirmé, achats en cours']);
            MissionStep::create(['mission_id' => $mission1->id, 'actor_id' => $intervenant->id, 'step_status' => 'en_route', 'comment' => 'En route vers Tokoin Ramco']);
        }

        if ($mission1->messages()->count() === 0) {
            Message::create(['mission_id' => $mission1->id, 'sender_id' => $intervenant->id, 'body_filtered' => 'Bonjour Akouvi_Mtl, la mission est en cours à Tokoin (18 500 FCFA le sac de riz).', 'moderation_action' => 'allowed', 'risk_score' => 0.04]);
            Message::create(['mission_id' => $mission1->id, 'sender_id' => $client->id, 'body_filtered' => 'Parfait Koffi_Lom, merci pour la photo du reçu.', 'moderation_action' => 'allowed', 'risk_score' => 0.02]);
        }

        $mission2 = Mission::firstOrCreate(
            ['request_id' => $reqConstruction->id],
            [
                'accepted_offer_id' => $offer3->id,
                'client_id' => $client->id,
                'intervenant_id' => $intervenant->id,
                'status' => 'in_progress',
                'progress_percent' => 45,
                'current_zone' => 'Adidogomé Amadahomé, Lomé',
                'delivery_code_hash' => Hash::make('M7Q2RX'),
                'delivery_code_hint' => 'M7Q2RX',
            ]
        );

        if ($mission2->milestones()->count() === 0) {
            Milestone::create(['mission_id' => $mission2->id, 'title' => 'Jalon 1 : Achat matériaux (ciment & sable)', 'sequence_order' => 1, 'amount_xof' => 60000, 'status' => 'paid']);
            Milestone::create(['mission_id' => $mission2->id, 'title' => 'Jalon 2 : Élévation du mur (photos datées)', 'sequence_order' => 2, 'amount_xof' => 70000, 'status' => 'funded']);
            Milestone::create(['mission_id' => $mission2->id, 'title' => 'Jalon 3 : Enduit et nettoyage final', 'sequence_order' => 3, 'amount_xof' => 50000, 'status' => 'pending']);
        }

        $payment1 = Payment::firstOrCreate(
            ['idempotency_key' => 'seed-idem-mission-1'],
            [
                'mission_id' => $mission1->id,
                'payer_id' => $client->id,
                'payee_id' => $intervenant->id,
                'amount_xof' => 42000,
                'fee_xof' => 2100,
                'state' => 'escrowed',
            ]
        );

        if ($payment1->ledgerEntries()->count() === 0) {
            PaymentLedgerEntry::create([
                'payment_id' => $payment1->id,
                'from_state' => null,
                'to_state' => 'initiated',
                'event_type' => 'init',
                'amount_xof' => 42000,
                'payload_hash' => hash('sha256', 'seed-init-1'),
            ]);
            PaymentLedgerEntry::create([
                'payment_id' => $payment1->id,
                'from_state' => 'awaiting_funds',
                'to_state' => 'escrowed',
                'event_type' => 'webhook_funds',
                'amount_xof' => 42000,
                'external_event_id' => 'evt_seed_0001',
                'payload_hash' => hash('sha256', 'seed-escrow-1'),
            ]);
        }

        $payment2 = Payment::firstOrCreate(
            ['idempotency_key' => 'seed-idem-mission-2'],
            [
                'mission_id' => $mission2->id,
                'payer_id' => $client->id,
                'payee_id' => $intervenant->id,
                'amount_xof' => 70000,
                'fee_xof' => 3500,
                'state' => 'awaiting_confirmation',
                'payout_otp_hash' => Hash::make('123456'),
                'payout_reference' => 'VIR-XOF-2026-77',
                'payout_sent_at' => now()->subDay(),
            ]
        );

        Dispute::firstOrCreate(
            ['payment_id' => $payment2->id],
            [
                'opened_by' => $client->id,
                'origin_state' => 'awaiting_confirmation',
                'reason' => 'Vérification des photos du jalon 2 requise avant clôture.',
                'status' => 'open',
            ]
        );

        if (ContactDetection::count() === 0) {
            ContactDetection::create([
                'user_id' => $intervenant->id,
                'mission_id' => $mission1->id,
                'source_type' => 'message',
                'category' => 'phone',
                'matched_rules' => ['homoglyph_digits', 'whatsapp_keyword'],
                'score' => 0.9600,
                'excerpt' => 'Écris-moi au 9O.l2.34.56 sur WhatsApp',
                'alert_status' => 'open',
            ]);
        }
    }
}
