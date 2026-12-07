<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProviderProfile extends Model
{
    protected $fillable = [
        'user_id',
        'status',
        'rejection_reason',
        'validated_by',
        'validated_at',
        'identity_document_path',
        'identity_document_submitted_at',
    ];

    protected $hidden = [
        'identity_document_path',
    ];

    protected function casts(): array
    {
        return [
            'validated_at' => 'datetime',
            'identity_document_submitted_at' => 'datetime',
        ];
    }

    /**
     * Utilisateur intervenant concerné.
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Responsable ayant validé ou rejeté le profil.
     */
    public function validator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'validated_by');
    }
}
