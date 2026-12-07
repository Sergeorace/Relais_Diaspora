<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class HouseReport extends Model
{
    protected $fillable = [
        'mission_id',
        'note',
        'photo_path',
        'photo_original_name',
    ];

    /**
     * Le chemin privé du fichier n'est jamais exposé.
     */
    protected $hidden = [
        'photo_path',
    ];

    /**
     * Mission de gardiennage concernée.
     */
    public function mission(): BelongsTo
    {
        return $this->belongsTo(Mission::class);
    }
}
