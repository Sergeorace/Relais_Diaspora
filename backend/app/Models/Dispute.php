<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Dispute extends Model
{
    public const STATUS_OUVERTE = 'ouverte';

    public const STATUS_EN_COURS = 'en_cours';

    public const STATUS_RESOLUE = 'resolue';

    protected $fillable = [
        'mission_id',
        'opened_by',
        'reason',
        'status',
        'resolution',
        'resolved_by',
        'resolved_at',
        'payment_id',
        'evidence_urls',
        'timeline_notes',
        'decision',
        'decision_note',
    ];

    protected function casts(): array
    {
        return [
            'resolved_at' => 'datetime',
            'evidence_urls' => 'array',
            'timeline_notes' => 'array',
        ];
    }

    public function mission(): BelongsTo
    {
        return $this->belongsTo(Mission::class);
    }

    public function opener(): BelongsTo
    {
        return $this->belongsTo(User::class, 'opened_by');
    }

    public function resolver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }
}
