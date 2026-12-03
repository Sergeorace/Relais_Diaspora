<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MissionStep extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'mission_id',
        'actor_id',
        'step_status',
        'comment',
        'proof_file_id',
        'created_at',
    ];

    protected function casts(): array
    {
        return ['created_at' => 'datetime'];
    }

    public function mission(): BelongsTo
    {
        return $this->belongsTo(Mission::class, 'mission_id');
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }

    public function proofFile(): BelongsTo
    {
        return $this->belongsTo(SecureFile::class, 'proof_file_id');
    }
}
