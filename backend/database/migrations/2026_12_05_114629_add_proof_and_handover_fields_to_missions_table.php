<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('missions', function (Blueprint $table) {
            // Preuve de livraison déposée par le prestataire
            $table->string('proof_path')->nullable();
            $table->string('proof_original_name')->nullable();
            $table->timestamp('proof_uploaded_at')->nullable();

            // Code de remise à usage unique
            $table->string('handover_code_hash')->nullable();
            $table->timestamp('handover_code_expires_at')->nullable();
            $table->timestamp('handover_code_used_at')->nullable();
            $table->unsignedTinyInteger('handover_code_attempts')
                ->default(0);
        });
    }

    public function down(): void
    {
        Schema::table('missions', function (Blueprint $table) {
            $table->dropColumn([
                'proof_path',
                'proof_original_name',
                'proof_uploaded_at',
                'handover_code_hash',
                'handover_code_expires_at',
                'handover_code_used_at',
                'handover_code_attempts',
            ]);
        });
    }
};
