<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Journal d'écritures immuable + champs de confirmation OTP
     * pour le cycle de paiement complet (CDC section 04B).
     */
    public function up(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            $table->timestamp('versement_sent_at')->nullable()->after('refunded_at');
            $table->timestamp('attente_confirmation_at')->nullable()->after('versement_sent_at');
            $table->string('confirmation_code_hash')->nullable()->after('attente_confirmation_at');
            $table->timestamp('confirmation_code_expires_at')->nullable()->after('confirmation_code_hash');
            $table->unsignedTinyInteger('confirmation_code_attempts')->default(0)->after('confirmation_code_expires_at');
            $table->string('receipt_reference')->nullable()->after('confirmation_code_attempts');
            $table->timestamp('disputed_at')->nullable()->after('receipt_reference');
            $table->foreignId('disputed_by')->nullable()->after('disputed_at')->constrained('users')->nullOnDelete();
            $table->text('dispute_reason')->nullable()->after('disputed_by');
            $table->foreignId('resolved_by')->nullable()->after('dispute_reason')->constrained('users')->nullOnDelete();
            $table->timestamp('resolved_at')->nullable()->after('resolved_by');
            $table->text('resolution')->nullable()->after('resolved_at');
        });

        Schema::create('payment_entries', function (Blueprint $table) {
            $table->id();

            $table->foreignId('payment_id')
                ->constrained('payments')
                ->cascadeOnDelete();

            $table->string('type');

            $table->string('from_status')->nullable();

            $table->string('to_status');

            $table->string('actor_type')->nullable();

            $table->unsignedBigInteger('actor_id')->nullable();

            $table->string('reference')->nullable();

            $table->json('meta')->nullable();

            $table->timestamp('created_at')->useCurrent();

            $table->index(['payment_id', 'created_at']);
            $table->index(['reference', 'type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_entries');

        Schema::table('payments', function (Blueprint $table) {
            $table->dropConstrainedForeignId('disputed_by');
            $table->dropConstrainedForeignId('resolved_by');
            $table->dropColumn([
                'versement_sent_at',
                'attente_confirmation_at',
                'confirmation_code_hash',
                'confirmation_code_expires_at',
                'confirmation_code_attempts',
                'receipt_reference',
                'disputed_at',
                'dispute_reason',
                'resolved_at',
                'resolution',
            ]);
        });
    }
};
