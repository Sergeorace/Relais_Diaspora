<?php

declare(strict_types=1);

namespace App\Modules\Identity\Presentation\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Representation publique strictement anonymisee d'un utilisateur.
 * Ne renvoie JAMAIS l'email, le telephone ni le nom civil a un tiers.
 *
 * @mixin \App\Models\User
 */
class UserPublicResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'pseudonym' => $this->pseudonym,
            'role' => $this->role,
            'verification_status' => $this->verification_status,
            'rating_average' => $this->rating_average,
            'rating_count' => $this->rating_count,
            'is_restricted' => $this->is_restricted,
        ];
    }
}
