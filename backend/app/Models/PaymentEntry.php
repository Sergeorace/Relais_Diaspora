<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

class PaymentEntry extends Model
{
    public $timestamps = false;

    /**
     * Le journal des écritures est immuable : aucune écriture
     * ne peut être modifiée ni supprimée (CDC section 04B).
     */
    protected static function booted(): void
    {
        static::updating(function () {
            throw new LogicException('Les écritures du journal des paiements sont immuables.');
        });

        static::deleting(function () {
            throw new LogicException('Les écritures du journal des paiements sont immuables.');
        });
    }

    protected $fillable = [
        'payment_id',
        'type',
        'from_status',
        'to_status',
        'actor_type',
        'actor_id',
        'reference',
        'meta',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'meta' => 'array',
            'actor_id' => 'integer',
            'created_at' => 'datetime',
        ];
    }

    public function payment(): BelongsTo
    {
        return $this->belongsTo(Payment::class);
    }
}
