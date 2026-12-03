<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            $table->unsignedBigInteger('fee_xof')->default(0)->after('amount_xof');
        });

        Schema::table('missions', function (Blueprint $table) {
            $table->unsignedTinyInteger('progress_percent')->default(0)->after('status');
            $table->string('current_zone', 120)->nullable()->after('progress_percent');
        });
    }

    public function down(): void
    {
        Schema::table('missions', function (Blueprint $table) {
            $table->dropColumn(['progress_percent', 'current_zone']);
        });

        Schema::table('payments', function (Blueprint $table) {
            $table->dropColumn('fee_xof');
        });
    }
};
