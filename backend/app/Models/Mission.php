<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Mission extends Model
{
    protected $fillable = [
        'request_id',
        'accepted_offer_id',
        'client_id',
        'intervenant_id',
        'status',
        'progress_percent',
        'current_zone',
        'delivery_code_hash',
        'delivery_code_hint',
        'delivery_code_used_at',
    ];

    protected $hidden = ['delivery_code_hash'];

    protected function casts(): array
    {
        return [
            'progress_percent' => 'integer',
            'delivery_code_used_at' => 'datetime',
        ];
    }

    public function request(): BelongsTo
    {
        return $this->belongsTo(ServiceRequest::class, 'request_id');
    }

    public function acceptedOffer(): BelongsTo
    {
        return $this->belongsTo(Offer::class, 'accepted_offer_id');
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(User::class, 'client_id');
    }

    public function intervenant(): BelongsTo
    {
        return $this->belongsTo(User::class, 'intervenant_id');
    }

    public function steps(): HasMany
    {
        return $this->hasMany(MissionStep::class, 'mission_id')->orderBy('id');
    }

    public function messages(): HasMany
    {
        return $this->hasMany(Message::class, 'mission_id')->orderBy('id');
    }

    public function milestones(): HasMany
    {
        return $this->hasMany(Milestone::class, 'mission_id')->orderBy('sequence_order');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class, 'mission_id')->orderBy('id');
    }

    public function review(): HasOne
    {
        return $this->hasOne(Review::class, 'mission_id');
    }
}
