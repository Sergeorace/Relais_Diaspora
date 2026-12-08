<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Alert extends Model
{
    public const TYPE_CONTACT_DETECTE = 'contact_detecte';

    public const TYPE_RESTRICTION_CONTACTS = 'restriction_contacts';

    public const STATUS_OUVERTE = 'ouverte';

    public const STATUS_EN_COURS = 'en_cours';

    public const STATUS_TRAITEE = 'traitee';

    protected $fillable = [
        'type',
        'user_id',
        'mission_id',
        'status',
        'details',
        'resolved_by',
        'resolved_at',
    ];

    protected function casts(): array
    {
        return [
            'details' => 'array',
            'resolved_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function mission(): BelongsTo
    {
        return $this->belongsTo(Mission::class);
    }

    public function resolver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }
}
