<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Offer extends Model
{
    protected $fillable = [
        'request_id',
        'intervenant_id',
        'amount_xof',
        'estimated_delay_hours',
        'proposal_note',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'amount_xof' => 'integer',
            'estimated_delay_hours' => 'integer',
        ];
    }

    public function request(): BelongsTo
    {
        return $this->belongsTo(ServiceRequest::class, 'request_id');
    }

    public function intervenant(): BelongsTo
    {
        return $this->belongsTo(User::class, 'intervenant_id');
    }
}
