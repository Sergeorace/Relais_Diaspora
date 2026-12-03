<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PlatformSetting extends Model
{
    protected $primaryKey = 'key';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = ['key', 'value', 'description'];

    public static function getInt(string $key, int $default): int
    {
        $val = static::query()->where('key', $key)->value('value');
        return is_numeric($val) ? (int) $val : $default;
    }
}
