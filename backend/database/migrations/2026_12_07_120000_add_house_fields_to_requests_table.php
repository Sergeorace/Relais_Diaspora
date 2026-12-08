<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Ajouter les champs propres aux demandes de type maison.
     * L'adresse reste confidentielle : elle n'est jamais
     * sérialisée automatiquement, seulement via un endpoint dédié.
     */
    public function up(): void
    {
        Schema::table('requests', function (Blueprint $table) {
            $table->string('house_address')->nullable()->after('service_appointment');
            $table->date('house_period_start')->nullable()->after('house_address');
            $table->date('house_period_end')->nullable()->after('house_period_start');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('requests', function (Blueprint $table) {
            $table->dropColumn([
                'house_address',
                'house_period_start',
                'house_period_end',
            ]);
        });
    }
};
