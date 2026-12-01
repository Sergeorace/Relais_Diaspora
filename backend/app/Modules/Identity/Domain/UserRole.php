<?php

declare(strict_types=1);

namespace App\Modules\Identity\Domain;

enum UserRole: string
{
    case CLIENT = 'client';
    case INTERVENANT = 'intervenant';
    case RESPONSABLE = 'responsable';
    case ADMIN = 'admin';
}
