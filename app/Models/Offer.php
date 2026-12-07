<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Offer extends Model
{
    protected $fillable = [
        'service_request_id',
        'provider_id',
        'description',
        'price',
        'estimated_days',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'price' => 'integer',
            'estimated_days' => 'integer',
        ];
    }

    /**
     * Demande concernée par cette offre.
     */
    public function serviceRequest(): BelongsTo
    {
        return $this->belongsTo(ServiceRequest::class);
    }

    /**
     * Prestataire ayant créé cette offre.
     */
    public function provider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'provider_id');
    }

    /**
     * Mission créée à partir de cette offre.
     */
    public function mission(): HasOne
    {
        return $this->hasOne(Mission::class);
    }
}
