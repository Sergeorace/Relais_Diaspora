<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Ajouter le reçu d'achat déposé par le prestataire
     * pour une mission de type course.
     */
    public function up(): void
    {
        Schema::table('missions', function (Blueprint $table) {
            $table->string('receipt_path')->nullable();
            $table->string('receipt_original_name')->nullable();
            $table->timestamp('receipt_uploaded_at')->nullable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('missions', function (Blueprint $table) {
            $table->dropColumn([
                'receipt_path',
                'receipt_original_name',
                'receipt_uploaded_at',
            ]);
        });
    }
};
