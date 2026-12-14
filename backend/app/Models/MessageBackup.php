<?php

namespace App\Models;

use App\Casts\SafeEncrypted;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use RuntimeException;

class MessageBackup extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'message_id',
        'mission_id',
        'sender_id',
        'actor_id',
        'event_type',
        'original_body',
        'raw_body',
        'attachment_url',
        'moderation_action',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'original_body' => SafeEncrypted::class,
            'raw_body' => SafeEncrypted::class,
            'created_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::updating(function () {
            throw new RuntimeException('Sauvegarde immuable : modification interdite.');
        });

        static::deleting(function () {
            throw new RuntimeException('Sauvegarde immuable : suppression interdite.');
        });
    }

    public function message(): BelongsTo
    {
        return $this->belongsTo(Message::class);
    }

    public function mission(): BelongsTo
    {
        return $this->belongsTo(Mission::class);
    }

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_id');
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }
}
