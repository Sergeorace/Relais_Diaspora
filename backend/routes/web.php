<?php

use Illuminate\Support\Facades\Route;

Route::inertia('/', 'welcome')->name('home');

// Manifest et service worker pour l'installation PWA
Route::get('/manifest.webmanifest', function () {
    return response(
        file_get_contents(public_path('manifest.webmanifest')),
        200,
        ['Content-Type' => 'application/manifest+json']
    );
});

Route::get('/sw.js', function () {
    return response(
        file_get_contents(public_path('sw.js')),
        200,
        [
            'Content-Type' => 'application/javascript',
            'Service-Worker-Allowed' => '/',
        ]
    );
});
