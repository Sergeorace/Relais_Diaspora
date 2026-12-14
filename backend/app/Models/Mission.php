<?php

namespace App\Models;

use App\Casts\SafeEncrypted;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Mission extends Model
{
    /**
     * Champs autorisés pour la création et la modification.
     */
    protected $fillable = [
        'offer_id',
        'service_request_id',
        'provider_id',
        'status',
        'started_at',
        'completed_at',
        'proof_path',
        'proof_original_name',
        'proof_uploaded_at',
        'receipt_path',
        'receipt_original_name',
        'receipt_uploaded_at',
        'report',
        'report_submitted_at',
        'handover_code_hash',
        'handover_code_expires_at',
        'handover_code_used_at',
        'handover_code_attempts',
        'reference',
        'current_zone',
        'progress_percent',
        'delivery_code_preview',
        'steps_json',
        'milestones_json',
    ];

    /**
     * Champs internes qui ne doivent jamais apparaître
     * automatiquement dans les réponses JSON.
     */
    protected $hidden = [
        'proof_path',
        'receipt_path',
        'handover_code_hash',
        'handover_code_expires_at',
        'handover_code_used_at',
        'handover_code_attempts',
        'reference',
        'current_zone',
        'progress_percent',
        'delivery_code_preview',
        'steps_json',
        'milestones_json',
    ];

    /**
     * Conversion des types.
     */
    protected function casts(): array
    {
        return [
            'started_at' => 'datetime',
            'completed_at' => 'datetime',
            'proof_uploaded_at' => 'datetime',
            'receipt_uploaded_at' => 'datetime',
            'report_submitted_at' => 'datetime',
            'handover_code_expires_at' => 'datetime',
            'handover_code_used_at' => 'datetime',
            'handover_code_attempts' => 'integer',
            'progress_percent' => 'integer',
            'delivery_code_preview' => SafeEncrypted::class,
            'steps_json' => 'array',
            'milestones_json' => 'array',
        ];
    }

    /**
     * Offre associée à la mission.
     */
    public function offer(): BelongsTo
    {
        return $this->belongsTo(Offer::class);
    }

    /**
     * Demande associée à la mission.
     */
    public function serviceRequest(): BelongsTo
    {
        return $this->belongsTo(ServiceRequest::class);
    }

    /**
     * Prestataire responsable de la mission.
     */
    public function provider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'provider_id');
    }

    /**
     * Avis associé à la mission.
     */
    public function review(): HasOne
    {
        return $this->hasOne(Review::class);
    }

    /**
     * Rapports photo déposés pendant une mission de maison.
     */
    public function houseReports(): HasMany
    {
        return $this->hasMany(HouseReport::class);
    }

    /**
     * Messages du chat rattaché à la mission.
     */
    public function messages(): HasMany
    {
        return $this->hasMany(Message::class);
    }

    /**
     * Paiements (séquestre) rattachés à la mission.
     */
    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class);
    }

    /**
     * Litiges rattachés à la mission.
     */
    public function disputes(): HasMany
    {
        return $this->hasMany(Dispute::class);
    }
}
