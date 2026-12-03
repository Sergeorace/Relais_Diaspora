<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SecureFile extends Model
{
    protected $fillable = [
        'uploader_id',
        'disk',
        'storage_path',
        'original_name',
        'mime_type',
        'size_bytes',
        'exif_stripped',
        'sha256_hash',
    ];

    protected function casts(): array
    {
        return [
            'exif_stripped' => 'boolean',
            'size_bytes' => 'integer',
        ];
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploader_id');
    }
}
