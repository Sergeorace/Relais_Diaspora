<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('message_backups')) {
            Schema::create('message_backups', function (Blueprint $table) {
                $table->id();
                $table->foreignId('message_id')->nullable()->constrained('messages')->nullOnDelete();
                $table->foreignId('mission_id')->constrained('missions')->cascadeOnDelete();
                $table->foreignId('sender_id')->nullable()->constrained('users')->nullOnDelete();
                $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('event_type', 32)->default('created');
                $table->text('original_body');
                $table->text('raw_body')->nullable();
                $table->text('attachment_url')->nullable();
                $table->string('moderation_action', 32)->default('allowed');
                $table->timestamp('created_at')->useCurrent();

                $table->index(['mission_id', 'id']);
                $table->index(['message_id', 'id']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('message_backups');
    }
};
