<?php

use App\Http\Middleware\HandleInertiaRequests;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        channels: __DIR__.'/../routes/channels.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $trustedProxies = env('TRUSTED_PROXIES', '*');
        $middleware->trustProxies(
            at: $trustedProxies === '*'
                ? '*'
                : array_filter(array_map('trim', explode(',', (string) $trustedProxies)))
        );

        $middleware->alias([
            'permission' => \App\Http\Middleware\EnsureUserHasPermission::class,
        ]);

        $middleware->redirectGuestsTo(
            fn (Request $request) =>
                $request->is('api/*') ? null : route('login'),
        );
    })
    ->withExceptions(function (Exceptions $exceptions): void {

        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) =>
                $request->is('api/*') || $request->expectsJson(),
        );

        $exceptions->render(function (
            Throwable $exception,
            Request $request
        ) {
            if (!$request->is('api/*')) {
                return null;
            }

            // Réponse française pour les utilisateurs non authentifiés.
            if ($exception instanceof AuthenticationException) {
                return response()->json([
                    'message' => 'Authentification requise.',
                ], 401);
            }

            if (!$exception instanceof HttpExceptionInterface) {
                return null;
            }

            $status = $exception->getStatusCode();

            $messages = [
                401 => 'Authentification requise.',
                403 => 'Vous ne possédez pas les autorisations nécessaires.',
                404 => 'La ressource demandée est introuvable.',
                405 => 'Méthode HTTP non autorisée.',
                409 => 'Cette opération ne peut pas être effectuée dans l’état actuel.',
                419 => 'Votre session a expiré.',
                422 => 'Les données envoyées sont invalides.',
                429 => 'Trop de requêtes. Veuillez réessayer plus tard.',
                500 => 'Une erreur interne est survenue. Veuillez réessayer plus tard.',
            ];

            return response()->json([
                'message' => $messages[$status]
                    ?? 'Une erreur est survenue.',
            ], $status);
        });
    })
    ->create();
