<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Milestone extends Model
{
    protected $fillable = [
        'mission_id',
        'title',
        'sequence_order',
        'amount_xof',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'sequence_order' => 'integer',
            'amount_xof' => 'integer',
        ];
    }

    public function mission(): BelongsTo
    {
        return $this->belongsTo(Mission::class, 'mission_id');
    }
}
