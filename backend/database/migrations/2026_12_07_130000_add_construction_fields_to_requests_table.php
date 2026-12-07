<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Ajouter le lieu du chantier aux demandes de type construction.
     */
    public function up(): void
    {
        Schema::table('requests', function (Blueprint $table) {
            $table->string('construction_location')->nullable()->after('house_period_end');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('requests', function (Blueprint $table) {
            $table->dropColumn('construction_location');
        });
    }
};
