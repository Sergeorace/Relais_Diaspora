<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Permission;

class PermissionSeeder extends Seeder
{
    public function run(): void
    {
        $permissions = [
            // Demandes
            ['name' => 'Voir les demandes', 'slug' => 'requests.view'],
            ['name' => 'Créer une demande', 'slug' => 'requests.create'],
            ['name' => 'Modifier une demande', 'slug' => 'requests.update'],
            ['name' => 'Supprimer une demande', 'slug' => 'requests.delete'],

            // Offres
            ['name' => 'Voir les offres', 'slug' => 'offers.view'],
            ['name' => 'Créer une offre', 'slug' => 'offers.create'],

            // Prestations
            ['name' => 'Gérer ses prestations', 'slug' => 'services.manage'],

            // Messages
            ['name' => 'Envoyer des messages', 'slug' => 'messages.send'],
            ['name' => 'Modérer les messages', 'slug' => 'messages.moderate'],

            // Paiements et litiges
            ['name' => 'Effectuer un paiement', 'slug' => 'payments.create'],
            ['name' => 'Voir les paiements', 'slug' => 'payments.view'],
            ['name' => 'Gérer les litiges', 'slug' => 'disputes.manage'],

            // Administration
            ['name' => 'Gérer les utilisateurs', 'slug' => 'users.manage'],
            ['name' => 'Gérer les rôles', 'slug' => 'roles.manage'],
            ['name' => 'Gérer les permissions', 'slug' => 'permissions.manage'],

            // Responsable
            ['name' => 'Valider les intervenants', 'slug' => 'providers.validate'],
            ['name' => 'Gérer les alertes', 'slug' => 'alerts.manage'],

            // Supervision
            ['name' => 'Consulter le tableau de supervision', 'slug' => 'dashboard.view'],
        ];

        foreach ($permissions as $permission) {
            Permission::updateOrCreate(
                ['slug' => $permission['slug']],
                $permission
            );
        }
    }
}
