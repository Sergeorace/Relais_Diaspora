<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ContactDetection extends Model
{
    protected $fillable = [
        'user_id',
        'mission_id',
        'source_type',
        'category',
        'matched_rules',
        'score',
        'excerpt',
        'alert_status',
        'reviewed_by',
        'decision_note',
    ];

    protected function casts(): array
    {
        return [
            'matched_rules' => 'array',
            'score' => 'float',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }
}
