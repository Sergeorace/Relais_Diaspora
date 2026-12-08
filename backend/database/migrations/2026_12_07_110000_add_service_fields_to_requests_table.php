<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Ajouter les champs propres aux demandes de type service.
     */
    public function up(): void
    {
        Schema::table('requests', function (Blueprint $table) {
            $table->string('service_category')->nullable()->after('course_deadline');
            $table->timestamp('service_appointment')->nullable()->after('service_category');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('requests', function (Blueprint $table) {
            $table->dropColumn([
                'service_category',
                'service_appointment',
            ]);
        });
    }
};
