<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('user_otps', function (Blueprint $table) {
            $table->id();

            $table->foreignId('user_id')
                ->unique()
                ->constrained('users')
                ->cascadeOnDelete();

            // Le code OTP sera toujours stocké sous forme hachée.
            $table->string('code');

            // Expiration du code après 10 minutes.
            $table->timestamp('expires_at');

            // Nombre de tentatives de vérification.
            $table->unsignedTinyInteger('attempts')->default(0);

            // Date de validation du code.
            $table->timestamp('verified_at')->nullable();

            $table->timestamps();

            $table->index('expires_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_otps');
    }
};
