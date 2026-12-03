<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class ServiceRequest extends Model
{
    protected $fillable = [
        'reference',
        'client_id',
        'type',
        'title',
        'description',
        'public_zone',
        'private_location',
        'budget_max_xof',
        'deadline_at',
        'details',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'budget_max_xof' => 'integer',
            'deadline_at' => 'datetime',
            'details' => 'array',
        ];
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(User::class, 'client_id');
    }

    public function offers(): HasMany
    {
        return $this->hasMany(Offer::class, 'request_id');
    }

    public function mission(): HasOne
    {
        return $this->hasOne(Mission::class, 'request_id');
    }
}
