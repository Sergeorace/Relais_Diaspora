<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Role;

class RoleSeeder extends Seeder
{
    public function run(): void
    {
        $roles = [
            [
                'name' => 'Client',
                'slug' => 'client',
                'description' => 'Utilisateur qui commande des services.',
            ],
            [
                'name' => 'Prestataire',
                'slug' => 'prestataire',
                'description' => 'Utilisateur qui propose des services.',
            ],
            [
                'name' => 'Responsable',
                'slug' => 'responsable',
                'description' => 'Valide les intervenants, traite les alertes et les litiges.',
            ],
            [
                'name' => 'Administrateur',
                'slug' => 'admin',
                'description' => 'Gestion et administration de la plateforme.',
            ],
        ];

        foreach ($roles as $role) {
            Role::updateOrCreate(
                ['slug' => $role['slug']],
                $role
            );
        }
    }
}
