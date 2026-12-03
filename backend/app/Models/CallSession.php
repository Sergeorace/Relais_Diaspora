<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CallSession extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'mission_id',
        'initiated_by',
        'room_name',
        'call_type',
        'started_at',
        'ended_at',
    ];

    protected function casts(): array
    {
        return [
            'started_at' => 'datetime',
            'ended_at' => 'datetime',
        ];
    }
}
