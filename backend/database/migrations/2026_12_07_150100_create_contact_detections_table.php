<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Journaliser chaque détection de coordonnées ou de contournement.
     */
    public function up(): void
    {
        Schema::create('contact_detections', function (Blueprint $table) {
            $table->id();

            $table->foreignId('user_id')
                ->constrained('users')
                ->cascadeOnDelete();

            $table->string('context');

            $table->unsignedBigInteger('context_id')->nullable();

            $table->json('detections');

            $table->string('action')->default('masque');

            $table->timestamps();

            $table->index(['user_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('contact_detections');
    }
};
