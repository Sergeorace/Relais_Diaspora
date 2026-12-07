<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Ajouter les informations du document d'identité du prestataire.
     */
    public function up(): void
    {
        Schema::table('provider_profiles', function (Blueprint $table) {
            $table->string('identity_document_path')->nullable();

            $table->timestamp('identity_document_submitted_at')->nullable();
        });
    }

    /**
     * Supprimer les informations du document d'identité.
     */
    public function down(): void
    {
        Schema::table('provider_profiles', function (Blueprint $table) {
            $table->dropColumn([
                'identity_document_path',
                'identity_document_submitted_at',
            ]);
        });
    }
};
