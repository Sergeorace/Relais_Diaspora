<?php

declare(strict_types=1);

namespace App\Models;

use App\Modules\Identity\Domain\UserRole;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'pseudonym',
        'full_name',
        'email',
        'phone_encrypted',
        'password',
        'role',
        'verification_status',
        'id_document_path',
        'consent_accepted_at',
        'data_retention_until',
        'is_restricted',
        'otp_code_hash',
        'otp_expires_at',
        'otp_verified_at',
        'rating_average',
        'rating_count',
    ];

    /**
     * Toujours masquer les champs sensibles par defaut dans toute serialisation directe.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
        'phone_encrypted',
        'email',
        'full_name',
        'otp_code_hash',
        'id_document_path',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'phone_encrypted' => 'encrypted',
            'consent_accepted_at' => 'datetime',
            'data_retention_until' => 'datetime',
            'otp_expires_at' => 'datetime',
            'otp_verified_at' => 'datetime',
            'is_restricted' => 'boolean',
            'rating_average' => 'float',
            'rating_count' => 'integer',
        ];
    }

    public function hasRole(UserRole|string ...$roles): bool
    {
        foreach ($roles as $role) {
            $value = $role instanceof UserRole ? $role->value : $role;
            if ($this->role === $value) {
                return true;
            }
        }

        return false;
    }

    public function isStaff(): bool
    {
        return $this->hasRole(UserRole::RESPONSABLE, UserRole::ADMIN);
    }
}
