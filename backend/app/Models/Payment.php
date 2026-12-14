<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Payment extends Model
{
    public const STATUS_INITIE = 'initie';

    public const STATUS_ATTENTE_FONDS = 'attente_fonds';

    public const STATUS_SEQUESTRE = 'sequestre';

    public const STATUS_VERSEMENT_ENVOYE = 'versement_envoye';

    public const STATUS_ATTENTE_CONFIRMATION = 'attente_confirmation';

    public const STATUS_CLOTURE = 'cloture';

    public const STATUS_ECHEC = 'echoue';

    public const STATUS_CONTESTE = 'conteste';

    public const STATUS_REMBOURSE = 'rembourse';

    /**
     * Statuts qui engagent des fonds (comptent pour le plafond des jalons
     * et bloquent un second paiement global).
     */
    public const FUNDS_COMMITTED = [
        self::STATUS_SEQUESTRE,
        self::STATUS_VERSEMENT_ENVOYE,
        self::STATUS_ATTENTE_CONFIRMATION,
        self::STATUS_CLOTURE,
    ];

    /**
     * Statuts non terminaux (un paiement peut encore évoluer).
     */
    public const ACTIVE = [
        self::STATUS_INITIE,
        self::STATUS_ATTENTE_FONDS,
        self::STATUS_SEQUESTRE,
        self::STATUS_VERSEMENT_ENVOYE,
        self::STATUS_ATTENTE_CONFIRMATION,
        self::STATUS_CONTESTE,
    ];

    protected $fillable = [
        'mission_id',
        'payer_id',
        'payee_id',
        'amount',
        'milestone',
        'status',
        'reference',
        'paid_at',
        'released_at',
        'refunded_at',
        'versement_sent_at',
        'attente_confirmation_at',
        'confirmation_code_hash',
        'confirmation_code_expires_at',
        'confirmation_code_attempts',
        'receipt_reference',
        'disputed_at',
        'disputed_by',
        'dispute_reason',
        'resolved_by',
        'resolved_at',
        'resolution',
        'method',
        'fee_xof',
        'total_xof',
        'exchange_rate_note',
    ];

    protected $hidden = [
        'confirmation_code_hash',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'integer',
            'paid_at' => 'datetime',
            'released_at' => 'datetime',
            'refunded_at' => 'datetime',
            'versement_sent_at' => 'datetime',
            'attente_confirmation_at' => 'datetime',
            'confirmation_code_expires_at' => 'datetime',
            'confirmation_code_attempts' => 'integer',
            'disputed_at' => 'datetime',
            'resolved_at' => 'datetime',
            'fee_xof' => 'integer',
            'total_xof' => 'integer',
        ];
    }

    public function mission(): BelongsTo
    {
        return $this->belongsTo(Mission::class);
    }

    public function payer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'payer_id');
    }

    public function payee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'payee_id');
    }

    public function disputedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'disputed_by');
    }

    public function resolvedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }

    /**
     * Journal d'écritures immuable du paiement.
     */
    public function entries(): HasMany
    {
        return $this->hasMany(PaymentEntry::class);
    }
}
