<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('platform_settings', function (Blueprint $table) {
            $table->string('key', 80)->primary();
            $table->string('value', 255);
            $table->string('description', 255)->nullable();
            $table->timestamps();
        });

        Schema::create('secure_files', function (Blueprint $table) {
            $table->id();
            $table->foreignId('uploader_id')->constrained('users')->cascadeOnDelete();
            $table->string('disk', 30)->default('local');
            $table->string('storage_path');
            $table->string('original_name');
            $table->string('mime_type', 80);
            $table->unsignedBigInteger('size_bytes');
            $table->boolean('exif_stripped')->default(true);
            $table->string('sha256_hash', 64);
            $table->timestamps();
        });

        Schema::create('service_requests', function (Blueprint $table) {
            $table->id();
            $table->string('reference', 32)->unique();
            $table->foreignId('client_id')->constrained('users')->cascadeOnDelete();
            $table->string('type', 20)->index(); // course | service | maison | construction
            $table->string('title', 160);
            $table->text('description');
            $table->string('public_zone', 120);
            $table->text('private_location')->nullable(); // Masque sur maison tant que l'offre n'est pas retenue
            $table->unsignedBigInteger('budget_max_xof'); // FCFA entiers
            $table->timestamp('deadline_at');
            $table->json('details'); // JSONB sous PostgreSQL
            $table->string('status', 30)->default('published')->index();
            $table->timestamps();
        });

        Schema::create('offers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('request_id')->constrained('service_requests')->cascadeOnDelete();
            $table->foreignId('intervenant_id')->constrained('users')->cascadeOnDelete();
            $table->unsignedBigInteger('amount_xof'); // FCFA entiers
            $table->unsignedInteger('estimated_delay_hours');
            $table->text('proposal_note')->nullable();
            $table->string('status', 20)->default('pending')->index(); // pending | accepted | rejected
            $table->timestamps();

            $table->unique(['request_id', 'intervenant_id']);
        });

        Schema::create('missions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('request_id')->unique()->constrained('service_requests')->cascadeOnDelete();
            $table->foreignId('accepted_offer_id')->unique()->constrained('offers')->cascadeOnDelete();
            $table->foreignId('client_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('intervenant_id')->constrained('users')->cascadeOnDelete();
            $table->string('status', 30)->default('assigned')->index();
            $table->string('delivery_code_hash');
            $table->string('delivery_code_hint', 12)->nullable(); // Pour affichage client cote API privee uniquement
            $table->timestamp('delivery_code_used_at')->nullable();
            $table->timestamps();
        });

        Schema::create('mission_steps', function (Blueprint $table) {
            $table->id();
            $table->foreignId('mission_id')->constrained('missions')->cascadeOnDelete();
            $table->foreignId('actor_id')->constrained('users')->cascadeOnDelete();
            $table->string('step_status', 30);
            $table->text('comment')->nullable();
            $table->foreignId('proof_file_id')->nullable()->constrained('secure_files')->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('mission_id')->constrained('missions')->cascadeOnDelete();
            $table->foreignId('sender_id')->constrained('users')->cascadeOnDelete();
            $table->text('body_filtered');
            $table->string('moderation_action', 30)->default('allowed'); // allowed | masked | blocked | alert_only
            $table->decimal('risk_score', 5, 4)->default(0);
            $table->timestamps();
        });

        Schema::create('contact_detections', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('mission_id')->nullable()->constrained('missions')->nullOnDelete();
            $table->string('source_type', 30); // message | request | offer | profile
            $table->string('category', 40); // phone | email_link_social | manager_contact | bypass | multi_message
            $table->json('matched_rules');
            $table->decimal('score', 5, 4);
            $table->string('excerpt', 240);
            $table->string('alert_status', 20)->default('open')->index(); // open | reviewed | dismissed | restricted
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('decision_note')->nullable();
            $table->timestamps();
        });

        Schema::create('milestones', function (Blueprint $table) {
            $table->id();
            $table->foreignId('mission_id')->constrained('missions')->cascadeOnDelete();
            $table->string('title', 140);
            $table->unsignedInteger('sequence_order');
            $table->unsignedBigInteger('amount_xof');
            $table->string('status', 30)->default('pending'); // pending | funded | completed | paid
            $table->timestamps();
        });

        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('mission_id')->constrained('missions')->cascadeOnDelete();
            $table->foreignId('milestone_id')->nullable()->constrained('milestones')->nullOnDelete();
            $table->foreignId('payer_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('payee_id')->constrained('users')->cascadeOnDelete();
            $table->string('idempotency_key', 100)->unique();
            $table->unsignedBigInteger('amount_xof');
            $table->string('state', 30)->default('initiated')->index();
            $table->string('payout_otp_hash')->nullable();
            $table->string('payout_reference', 120)->nullable();
            $table->timestamp('payout_sent_at')->nullable();
            $table->timestamp('closed_at')->nullable();
            $table->timestamps();
        });

        Schema::create('payment_ledger_entries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('payment_id')->constrained('payments')->cascadeOnDelete();
            $table->string('from_state', 30)->nullable();
            $table->string('to_state', 30);
            $table->string('event_type', 50);
            $table->unsignedBigInteger('amount_xof');
            $table->string('external_event_id', 120)->nullable()->unique();
            $table->string('payload_hash', 64);
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('disputes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('payment_id')->unique()->constrained('payments')->cascadeOnDelete();
            $table->foreignId('opened_by')->constrained('users')->cascadeOnDelete();
            $table->string('origin_state', 30);
            $table->text('reason');
            $table->string('status', 20)->default('open')->index(); // open | resolved
            $table->string('decision', 30)->nullable(); // release_to_intervenant | refund_to_client
            $table->foreignId('decided_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('decision_note')->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamps();
        });

        Schema::create('reviews', function (Blueprint $table) {
            $table->id();
            $table->foreignId('mission_id')->unique()->constrained('missions')->cascadeOnDelete();
            $table->foreignId('reviewer_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('reviewee_id')->constrained('users')->cascadeOnDelete();
            $table->unsignedTinyInteger('rating');
            $table->text('comment')->nullable();
            $table->timestamps();
        });

        Schema::create('call_sessions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('mission_id')->constrained('missions')->cascadeOnDelete();
            $table->foreignId('initiated_by')->constrained('users')->cascadeOnDelete();
            $table->string('room_name', 120);
            $table->string('call_type', 20)->default('audio'); // audio | video
            $table->timestamp('started_at')->useCurrent();
            $table->timestamp('ended_at')->nullable();
        });

        Schema::create('push_subscriptions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->text('endpoint');
            $table->string('public_key')->nullable();
            $table->string('auth_token')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('push_subscriptions');
        Schema::dropIfExists('call_sessions');
        Schema::dropIfExists('reviews');
        Schema::dropIfExists('disputes');
        Schema::dropIfExists('payment_ledger_entries');
        Schema::dropIfExists('payments');
        Schema::dropIfExists('milestones');
        Schema::dropIfExists('contact_detections');
        Schema::dropIfExists('messages');
        Schema::dropIfExists('mission_steps');
        Schema::dropIfExists('missions');
        Schema::dropIfExists('offers');
        Schema::dropIfExists('service_requests');
        Schema::dropIfExists('secure_files');
        Schema::dropIfExists('platform_settings');
    }
};
