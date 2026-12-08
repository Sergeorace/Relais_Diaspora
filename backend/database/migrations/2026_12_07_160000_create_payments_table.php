<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Créer la table des paiements simulés (séquestre).
     */
    public function up(): void
    {
        Schema::create('payments', function (Blueprint $table) {
            $table->id();

            $table->foreignId('mission_id')
                ->constrained('missions')
                ->cascadeOnDelete();

            $table->foreignId('payer_id')
                ->constrained('users')
                ->cascadeOnDelete();

            $table->foreignId('payee_id')
                ->constrained('users')
                ->cascadeOnDelete();

            $table->unsignedBigInteger('amount');

            $table->string('status')->default('sequestre');

            $table->string('reference')->unique();

            $table->timestamp('paid_at')->nullable();

            $table->timestamp('released_at')->nullable();

            $table->timestamp('refunded_at')->nullable();

            $table->timestamps();

            $table->index(['mission_id', 'status']);
            $table->index(['payer_id', 'payee_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payments');
    }
};
