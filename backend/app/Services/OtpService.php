<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;

class OtpService
{
    /**
     * Génère et enregistre un nouveau code OTP.
     */
    public function generate(User $user): void
    {
        $plainCode = (string) random_int(100000, 999999);

        DB::transaction(function () use ($user, $plainCode) {
            $user->otp()->updateOrCreate(
                ['user_id' => $user->id],
                [
                    'code' => Hash::make($plainCode),
                    'expires_at' => now()->addMinutes(10),
                    'attempts' => 0,
                    'verified_at' => null,
                ]
            );
        });

        // Simulation de l'envoi uniquement en local et en test.
        if (app()->environment(['local', 'testing'])) {
            Log::info('Code OTP simulé.', [
                'email' => $user->email,
                'code' => $plainCode,
            ]);
        }

        if (!app()->environment('testing') && (!app()->environment('local') || config('mail.default') !== 'log')) {
            try {
                Mail::raw(
                    "Votre code de vérification Relais Diaspora est : {$plainCode}\nCe code est valable 10 minutes.",
                    function ($message) use ($user): void {
                        $message->to($user->email)
                            ->subject('Code de vérification — Relais Diaspora');
                    }
                );
            } catch (\Throwable $e) {
                Log::error('Échec envoi e-mail OTP.', [
                    'email' => $user->email,
                    'error' => $e->getMessage(),
                ]);

                if (app()->isProduction()) {
                    throw $e;
                }
            }
        }
    }

    /**
     * Vérifie le code OTP fourni par l'utilisateur.
     */
    public function verify(User $user, string $plainCode): bool
    {
        $result = DB::transaction(function () use ($user, $plainCode) {
            $otp = $user->otp()
                ->lockForUpdate()
                ->first();

            if (!$otp || $otp->verified_at !== null) {
                return 'invalid';
            }

            if ($otp->expires_at->isPast()) {
                return 'expired';
            }

            if ($otp->attempts >= 5) {
                return 'too_many_attempts';
            }

            if (!Hash::check($plainCode, $otp->code)) {
                $otp->increment('attempts');

                return 'incorrect';
            }

            $otp->update([
                'verified_at' => now(),
            ]);

            $user->forceFill([
                'email_verified_at' => now(),
            ])->save();

            return 'verified';
        });

        // Ces exceptions sont déclenchées après la validation
        // de la transaction : le compteur reste donc enregistré.
        if ($result !== 'verified') {
            $messages = [
                'invalid' => 'Aucun code OTP valide.',
                'expired' => 'Le code OTP a expiré.',
                'too_many_attempts' => 'Nombre maximal de tentatives atteint.',
                'incorrect' => 'Le code OTP est incorrect.',
            ];

            throw ValidationException::withMessages([
                'code' => [$messages[$result]],
            ]);
        }

        return true;
    }
}
