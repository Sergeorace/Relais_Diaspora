<?php

namespace App\Models;

use App\Casts\SafeEncrypted;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Message extends Model
{
    protected $fillable = [
        'mission_id',
        'user_id',
        'body',
        'attachment_url',
        'moderation_action',
        'moderation_reason',
        'risk_score',
        'edited_at',
        'deleted_at',
        'read_at',
    ];

    protected function casts(): array
    {
        return [
            'body' => SafeEncrypted::class,
            'risk_score' => 'integer',
            'edited_at' => 'datetime',
            'deleted_at' => 'datetime',
            'read_at' => 'datetime',
        ];
    }

    /**
     * Mission à laquelle le message est rattaché.
     */
    public function mission(): BelongsTo
    {
        return $this->belongsTo(Mission::class);
    }

    /**
     * Expéditeur du message.
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
