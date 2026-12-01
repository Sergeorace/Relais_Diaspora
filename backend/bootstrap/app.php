<?php

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        channels: __DIR__.'/../routes/channels.php',
        health: '/up',
        then: function (): void {
            RateLimiter::for('auth-strict', function (Request $request): Limit {
                return Limit::perMinute(10)->by($request->ip() ?? 'unknown');
            });
            RateLimiter::for('chat-messages', function (Request $request): Limit {
                return Limit::perMinute(30)->by((string) ($request->user()?->id ?? $request->ip()));
            });
            RateLimiter::for('payments-strict', function (Request $request): Limit {
                return Limit::perMinute(15)->by((string) ($request->user()?->id ?? $request->ip()));
            });

            Route::middleware('api')
                ->prefix('api/v1')
                ->group(base_path('routes/api.php'));
        }
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->statefulApi();
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })->create();
