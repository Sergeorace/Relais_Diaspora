<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ServiceRequest extends Model
{
    public const TYPE_COURSE = 'course';

    public const TYPE_SERVICE = 'service';

    public const TYPE_MAISON = 'maison';

    public const TYPE_CONSTRUCTION = 'construction';

    public const TYPES = [
        self::TYPE_COURSE,
        self::TYPE_SERVICE,
        self::TYPE_MAISON,
        self::TYPE_CONSTRUCTION,
    ];

    protected $table = 'requests';

    protected $fillable = [
        'user_id',
        'type',
        'title',
        'description',
        'budget_plafond',
        'course_location',
        'course_deadline',
        'service_category',
        'service_appointment',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'budget_plafond' => 'integer',
            'course_deadline' => 'datetime',
            'service_appointment' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function offers(): HasMany
    {
        return $this->hasMany(Offer::class);
    }

    public function missions(): HasMany
    {
        return $this->hasMany(Mission::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(RequestItem::class, 'request_id');
    }

    public function isCourse(): bool
    {
        return $this->type === self::TYPE_COURSE;
    }

    public function isService(): bool
    {
        return $this->type === self::TYPE_SERVICE;
    }
}
