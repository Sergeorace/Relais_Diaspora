<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PlatformSetting extends Model
{
    protected $fillable = [
        'recidive_threshold',
        'recidive_window_days',
        'dispute_timeout_hours',
        'retention_months',
        'commission_percent',
        'receipt_signer_name',
        'receipt_signer_title',
        'receipt_signature_data_url',
    ];

    protected function casts(): array
    {
        return [
            'recidive_threshold' => 'integer',
            'recidive_window_days' => 'integer',
            'dispute_timeout_hours' => 'integer',
            'retention_months' => 'integer',
            'commission_percent' => 'integer',
        ];
    }

    public static function current(): self
    {
        return self::first() ?? self::create([
            'recidive_threshold' => 3,
            'recidive_window_days' => 7,
            'dispute_timeout_hours' => 72,
            'retention_months' => 36,
            'commission_percent' => 5,
            'receipt_signer_name' => 'Direction Financière diaspo',
            'receipt_signer_title' => 'Responsable Conformité & Séquestre',
        ]);
    }
}
