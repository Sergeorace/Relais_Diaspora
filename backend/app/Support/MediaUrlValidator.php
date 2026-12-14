<?php

namespace App\Support;

use Closure;

class MediaUrlValidator
{
    public const DATA_IMAGE_PATTERN = '#^data:image/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$#i';

    public const SAFE_URL_PATTERN = '#^(?:data:(?:image/(?:jpeg|jpg|png|webp)|text/plain);base64,[A-Za-z0-9+/=]+|https://[^\s<>"\']+|/(?:icons|images)/[A-Za-z0-9._/-]+)$#i';

    /**
     * Valide qu'une chaîne est uniquement une image raster encodée en base64 (sans SVG ni HTML).
     */
    public static function rasterDataUriRule(int $maxLength = 7000000): array
    {
        return [
            'string',
            "max:{$maxLength}",
            static function (string $attribute, mixed $value, Closure $fail): void {
                if (!is_string($value) || !preg_match(self::DATA_IMAGE_PATTERN, $value)) {
                    $fail('Format d\'image invalide (JPEG, PNG ou WebP base64 requis).');
                }
            },
        ];
    }

    /**
     * Valide qu'une URL média est sûre (image raster base64, HTTPS ou ressource locale /icons|/images).
     */
    public static function safeMediaUrlRule(int $maxLength = 7000000): array
    {
        return [
            'string',
            "max:{$maxLength}",
            static function (string $attribute, mixed $value, Closure $fail): void {
                if (!is_string($value) || !preg_match(self::SAFE_URL_PATTERN, trim($value))) {
                    $fail('URL de média non autorisée.');
                }
            },
        ];
    }
}
