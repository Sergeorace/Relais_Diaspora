<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Ajouter le compte rendu déposé par le prestataire
     * pour une mission de type service.
     */
    public function up(): void
    {
        Schema::table('missions', function (Blueprint $table) {
            $table->text('report')->nullable();
            $table->timestamp('report_submitted_at')->nullable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('missions', function (Blueprint $table) {
            $table->dropColumn([
                'report',
                'report_submitted_at',
            ]);
        });
    }
};
