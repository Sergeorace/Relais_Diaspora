<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Permission;

class PermissionSeeder extends Seeder
{
    public function run(): void
    {
        $permissions = [
            ['name' => 'Voir les demandes', 'slug' => 'requests.view'],
            ['name' => 'Créer une demande', 'slug' => 'requests.create'],
            ['name' => 'Modifier une demande', 'slug' => 'requests.update'],
            ['name' => 'Supprimer une demande', 'slug' => 'requests.delete'],

            ['name' => 'Voir les offres', 'slug' => 'offers.view'],
            ['name' => 'Créer une offre', 'slug' => 'offers.create'],
            ['name' => 'Gérer ses prestations', 'slug' => 'services.manage'],

            ['name' => 'Envoyer des messages', 'slug' => 'messages.send'],
            ['name' => 'Modérer les messages', 'slug' => 'messages.moderate'],

            ['name' => 'Effectuer un paiement', 'slug' => 'payments.create'],
            ['name' => 'Voir les paiements', 'slug' => 'payments.view'],
            ['name' => 'Gérer les litiges', 'slug' => 'disputes.manage'],

            ['name' => 'Gérer les utilisateurs', 'slug' => 'users.manage'],
            ['name' => 'Gérer les rôles', 'slug' => 'roles.manage'],
            ['name' => 'Gérer les permissions', 'slug' => 'permissions.manage'],
        ];

        foreach ($permissions as $permission) {
            Permission::updateOrCreate(
                ['slug' => $permission['slug']],
                $permission
            );
        }
    }
}