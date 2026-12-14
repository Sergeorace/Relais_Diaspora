<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('requests', function (Blueprint $table) {
            if (Schema::hasColumn('requests', 'house_address')) {
                $table->text('house_address')->nullable()->change();
            }
        });

        Schema::table('missions', function (Blueprint $table) {
            if (Schema::hasColumn('missions', 'delivery_code_preview')) {
                $table->text('delivery_code_preview')->nullable()->change();
            }
        });

        Schema::table('push_subscriptions', function (Blueprint $table) {
            $table->text('p256dh')->change();
            $table->text('auth')->change();
        });
    }

    public function down(): void
    {
        // Les colonnes restent en text pour éviter toute troncature de données chiffrées
    }
};
