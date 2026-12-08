<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Ajouter le jalon de paiement aux paiements.
     */
    public function up(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            $table->string('milestone')->nullable()->after('amount');

            $table->index(['mission_id', 'milestone']);
        });
    }

    public function down(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            $table->dropIndex(['mission_id', 'milestone']);
            $table->dropColumn('milestone');
        });
    }
};
