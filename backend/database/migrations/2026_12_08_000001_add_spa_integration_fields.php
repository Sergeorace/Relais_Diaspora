<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (!Schema::hasColumn('users', 'is_restricted')) {
                $table->boolean('is_restricted')->default(false);
            }
        });

        Schema::table('requests', function (Blueprint $table) {
            if (!Schema::hasColumn('requests', 'reference')) {
                $table->string('reference')->nullable()->index();
            }
            if (!Schema::hasColumn('requests', 'public_zone')) {
                $table->string('public_zone')->nullable();
            }
            if (!Schema::hasColumn('requests', 'budget_max_xof')) {
                $table->unsignedBigInteger('budget_max_xof')->nullable();
            }
            if (!Schema::hasColumn('requests', 'deadline_at')) {
                $table->timestamp('deadline_at')->nullable();
            }
            if (!Schema::hasColumn('requests', 'details')) {
                $table->json('details')->nullable();
            }
            if (!Schema::hasColumn('requests', 'photos')) {
                $table->json('photos')->nullable();
            }
        });

        Schema::table('missions', function (Blueprint $table) {
            if (!Schema::hasColumn('missions', 'reference')) {
                $table->string('reference')->nullable()->index();
            }
            if (!Schema::hasColumn('missions', 'current_zone')) {
                $table->string('current_zone')->nullable();
            }
            if (!Schema::hasColumn('missions', 'progress_percent')) {
                $table->unsignedTinyInteger('progress_percent')->default(15);
            }
            if (!Schema::hasColumn('missions', 'delivery_code_preview')) {
                $table->string('delivery_code_preview')->nullable();
            }
            if (!Schema::hasColumn('missions', 'steps_json')) {
                $table->json('steps_json')->nullable();
            }
            if (!Schema::hasColumn('missions', 'milestones_json')) {
                $table->json('milestones_json')->nullable();
            }
        });

        Schema::table('messages', function (Blueprint $table) {
            if (!Schema::hasColumn('messages', 'attachment_url')) {
                $table->text('attachment_url')->nullable();
            }
            if (!Schema::hasColumn('messages', 'moderation_action')) {
                $table->string('moderation_action')->default('allowed');
            }
            if (!Schema::hasColumn('messages', 'moderation_reason')) {
                $table->string('moderation_reason')->nullable();
            }
            if (!Schema::hasColumn('messages', 'risk_score')) {
                $table->unsignedInteger('risk_score')->default(0);
            }
            if (!Schema::hasColumn('messages', 'edited_at')) {
                $table->timestamp('edited_at')->nullable();
            }
            if (!Schema::hasColumn('messages', 'deleted_at')) {
                $table->timestamp('deleted_at')->nullable();
            }
        });

        Schema::table('disputes', function (Blueprint $table) {
            if (!Schema::hasColumn('disputes', 'payment_id')) {
                $table->foreignId('payment_id')->nullable()->constrained('payments')->nullOnDelete();
            }
            if (!Schema::hasColumn('disputes', 'evidence_urls')) {
                $table->json('evidence_urls')->nullable();
            }
            if (!Schema::hasColumn('disputes', 'timeline_notes')) {
                $table->json('timeline_notes')->nullable();
            }
            if (!Schema::hasColumn('disputes', 'decision')) {
                $table->string('decision')->nullable();
            }
            if (!Schema::hasColumn('disputes', 'decision_note')) {
                $table->text('decision_note')->nullable();
            }
        });

        Schema::table('alerts', function (Blueprint $table) {
            if (!Schema::hasColumn('alerts', 'category')) {
                $table->string('category')->nullable();
            }
            if (!Schema::hasColumn('alerts', 'excerpt')) {
                $table->text('excerpt')->nullable();
            }
            if (!Schema::hasColumn('alerts', 'score')) {
                $table->unsignedInteger('score')->default(0);
            }
        });

        Schema::table('payments', function (Blueprint $table) {
            if (!Schema::hasColumn('payments', 'method')) {
                $table->string('method')->default('mobile_money');
            }
            if (!Schema::hasColumn('payments', 'fee_xof')) {
                $table->unsignedBigInteger('fee_xof')->default(0);
            }
            if (!Schema::hasColumn('payments', 'total_xof')) {
                $table->unsignedBigInteger('total_xof')->default(0);
            }
            if (!Schema::hasColumn('payments', 'exchange_rate_note')) {
                $table->string('exchange_rate_note')->nullable();
            }
        });

        if (!Schema::hasTable('platform_settings')) {
            Schema::create('platform_settings', function (Blueprint $table) {
                $table->id();
                $table->unsignedInteger('recidive_threshold')->default(3);
                $table->unsignedInteger('recidive_window_days')->default(7);
                $table->unsignedInteger('dispute_timeout_hours')->default(72);
                $table->unsignedInteger('retention_months')->default(36);
                $table->unsignedInteger('commission_percent')->default(5);
                $table->string('receipt_signer_name')->default('Direction Financière diaspo');
                $table->string('receipt_signer_title')->default('Responsable Conformité & Séquestre');
                $table->text('receipt_signature_data_url')->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('app_notifications')) {
            Schema::create('app_notifications', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->nullable()->constrained('users')->cascadeOnDelete();
                $table->string('title');
                $table->text('body');
                $table->string('category')->default('mission');
                $table->string('target_url')->default('/dashboard');
                $table->boolean('read')->default(false);
                $table->timestamps();
                $table->index(['user_id', 'read']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('app_notifications');
        Schema::dropIfExists('platform_settings');
    }
};
