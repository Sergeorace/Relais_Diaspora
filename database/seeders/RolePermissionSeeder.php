<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Role;
use App\Models\Permission;

class RolePermissionSeeder extends Seeder
{
    public function run(): void
    {
        $client = Role::where('slug', 'client')->firstOrFail();
        $prestataire = Role::where('slug', 'prestataire')->firstOrFail();
        $admin = Role::where('slug', 'admin')->firstOrFail();

        // Permissions du client
        $client->permissions()->sync(
            Permission::whereIn('slug', [
                'requests.view',
                'requests.create',
                'requests.update',
                'requests.delete',
                'offers.view',
                'messages.send',
                'payments.create',
                'payments.view',
            ])->pluck('id')
        );

        // Permissions du prestataire
        $prestataire->permissions()->sync(
            Permission::whereIn('slug', [
                'requests.view',
                'offers.view',
                'offers.create',
                'services.manage',
                'messages.send',
                'payments.view',
            ])->pluck('id')
        );

        // Permissions de l'administrateur
        $admin->permissions()->sync(
            Permission::pluck('id')
        );
    }
}