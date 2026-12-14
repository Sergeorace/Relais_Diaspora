<?php

namespace App\Models;

use App\Casts\SafeEncrypted;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PushSubscription extends Model
{
    protected $fillable = [
        'user_id',
        'endpoint',
        'p256dh',
        'auth',
        'content_encoding',
        'user_agent',
    ];

    protected $hidden = [
        'p256dh',
        'auth',
    ];

    protected function casts(): array
    {
        return [
            'p256dh' => SafeEncrypted::class,
            'auth' => SafeEncrypted::class,
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
