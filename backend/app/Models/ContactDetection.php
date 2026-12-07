<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ContactDetection extends Model
{
    protected $fillable = [
        'user_id',
        'context',
        'context_id',
        'detections',
        'action',
    ];

    protected function casts(): array
    {
        return [
            'detections' => 'array',
            'context_id' => 'integer',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
