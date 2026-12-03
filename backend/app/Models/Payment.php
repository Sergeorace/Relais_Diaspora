<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Payment extends Model
{
    protected $fillable = [
        'mission_id',
        'milestone_id',
        'payer_id',
        'payee_id',
        'idempotency_key',
        'amount_xof',
        'fee_xof',
        'state',
        'payout_otp_hash',
        'payout_reference',
        'payout_sent_at',
        'closed_at',
    ];

    protected $hidden = ['payout_otp_hash'];

    protected function casts(): array
    {
        return [
            'amount_xof' => 'integer',
            'fee_xof' => 'integer',
            'payout_sent_at' => 'datetime',
            'closed_at' => 'datetime',
        ];
    }

    public function mission(): BelongsTo
    {
        return $this->belongsTo(Mission::class, 'mission_id');
    }

    public function ledgerEntries(): HasMany
    {
        return $this->hasMany(PaymentLedgerEntry::class, 'payment_id')->orderBy('id');
    }

    public function dispute(): HasOne
    {
        return $this->hasOne(Dispute::class, 'payment_id');
    }
}
