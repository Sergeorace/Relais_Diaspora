<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Créer la table des rapports photo déposés par le gardien
     * pendant une mission de type maison.
     */
    public function up(): void
    {
        Schema::create('house_reports', function (Blueprint $table) {
            $table->id();

            $table->foreignId('mission_id')
                ->constrained('missions')
                ->cascadeOnDelete();

            $table->text('note')->nullable();
            $table->string('photo_path');
            $table->string('photo_original_name')->nullable();

            $table->timestamps();

            $table->index('mission_id');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('house_reports');
    }
};
