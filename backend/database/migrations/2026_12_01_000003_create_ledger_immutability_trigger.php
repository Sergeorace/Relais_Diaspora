<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            DB::unprepared(<<<'SQL'
                CREATE OR REPLACE FUNCTION prevent_ledger_mutation()
                RETURNS trigger AS $$
                BEGIN
                    RAISE EXCEPTION 'payment_ledger_entries is append-only: UPDATE and DELETE are forbidden';
                END;
                $$ LANGUAGE plpgsql;

                CREATE TRIGGER trg_prevent_ledger_update
                BEFORE UPDATE OR DELETE ON payment_ledger_entries
                FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation();
            SQL);
        } elseif ($driver === 'sqlite') {
            DB::unprepared(<<<'SQL'
                CREATE TRIGGER trg_prevent_ledger_update
                BEFORE UPDATE ON payment_ledger_entries
                BEGIN
                    SELECT RAISE(ABORT, 'payment_ledger_entries is append-only');
                END;

                CREATE TRIGGER trg_prevent_ledger_delete
                BEFORE DELETE ON payment_ledger_entries
                BEGIN
                    SELECT RAISE(ABORT, 'payment_ledger_entries is append-only');
                END;
            SQL);
        }
    }

    public function down(): void
    {
        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            DB::unprepared('DROP TRIGGER IF EXISTS trg_prevent_ledger_update ON payment_ledger_entries;');
            DB::unprepared('DROP FUNCTION IF EXISTS prevent_ledger_mutation();');
        } elseif ($driver === 'sqlite') {
            DB::unprepared('DROP TRIGGER IF EXISTS trg_prevent_ledger_update;');
            DB::unprepared('DROP TRIGGER IF EXISTS trg_prevent_ledger_delete;');
        }
    }
};
