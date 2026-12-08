<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Ajouter le délai estimé à une offre.
     */
    public function up(): void
    {
        if (!Schema::hasColumn('offers', 'estimated_days')) {
            Schema::table('offers', function (Blueprint $table) {
                $table->unsignedInteger('estimated_days')->nullable();
            });
        }
    }

    /**
     * Supprimer le délai estimé.
     */
    public function down(): void
    {
        if (Schema::hasColumn('offers', 'estimated_days')) {
            Schema::table('offers', function (Blueprint $table) {
                $table->dropColumn('estimated_days');
            });
        }
    }
};
