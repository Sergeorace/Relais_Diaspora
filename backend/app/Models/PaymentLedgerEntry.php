<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

/**
 * Journal d'écritures comptables immuable (append-only).
 */
class PaymentLedgerEntry extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'payment_id',
        'from_state',
        'to_state',
        'event_type',
        'amount_xof',
        'external_event_id',
        'payload_hash',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'amount_xof' => 'integer',
            'created_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('payment_ledger_entries est immuable.'));
        static::deleting(fn () => throw new LogicException('payment_ledger_entries est immuable.'));
    }

    public function payment(): BelongsTo
    {
        return $this->belongsTo(Payment::class, 'payment_id');
    }
}
