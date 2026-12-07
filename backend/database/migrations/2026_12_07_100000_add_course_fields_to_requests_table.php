<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Ajouter le type de demande et les champs propres aux courses.
     */
    public function up(): void
    {
        Schema::table('requests', function (Blueprint $table) {
            $table->string('type')->default('service')->after('user_id');
            $table->unsignedBigInteger('budget_plafond')->nullable()->after('description');
            $table->string('course_location')->nullable()->after('budget_plafond');
            $table->timestamp('course_deadline')->nullable()->after('course_location');

            $table->index('type');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('requests', function (Blueprint $table) {
            $table->dropIndex(['type']);
            $table->dropColumn([
                'type',
                'budget_plafond',
                'course_location',
                'course_deadline',
            ]);
        });
    }
};
