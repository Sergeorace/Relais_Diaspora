<?php

declare(strict_types=1);

namespace App\Modules\Identity\Presentation\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Identity\Domain\UserRole;
use App\Modules\Identity\Presentation\Resources\UserPublicResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class AuthController extends Controller
{
    /**
     * Inscription d'un client ou intervenant avec consentement Loi togolaise n° 2019-014.
     */
    public function register(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'full_name' => ['required', 'string', 'min:3', 'max:120'],
            'pseudonym' => ['required', 'string', 'min:3', 'max:60', 'alpha_dash', 'unique:users,pseudonym'],
            'email' => ['required', 'email:rfc', 'max:180', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:30'],
            'password' => ['required', 'string', 'min:8', 'max:100'],
            'role' => ['required', Rule::in([UserRole::CLIENT->value, UserRole::INTERVENANT->value])],
            'consent_accepted' => ['required', 'accepted'],
        ]);

        // Code OTP simule pour la demonstration (aucun SMS reel envoye)
        $simulatedOtp = '123456';

        $user = User::create([
            'full_name' => $validated['full_name'],
            'pseudonym' => $validated['pseudonym'],
            'email' => mb_strtolower($validated['email']),
            'phone_encrypted' => $validated['phone'] ?? null,
            'password' => $validated['password'],
            'role' => $validated['role'],
            'verification_status' => $validated['role'] === UserRole::INTERVENANT->value ? 'pending' : 'approved',
            'consent_accepted_at' => now(),
            'data_retention_until' => now()->addYear(),
            'otp_code_hash' => Hash::make($simulatedOtp),
            'otp_expires_at' => now()->addMinutes(15),
        ]);

        return response()->json([
            'message' => 'Compte cree. Utilisez le code OTP simule 123456 pour valider votre session.',
            'user' => new UserPublicResource($user),
            'simulated_otp_hint' => app()->environment('production') ? null : $simulatedOtp,
        ], 201);
    }

    /**
     * Verification du code OTP simule.
     */
    public function verifyOtp(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'otp_code' => ['required', 'string', 'size:6'],
        ]);

        $user = User::where('email', mb_strtolower($validated['email']))->first();

        if (! $user || ! $user->otp_code_hash || ($user->otp_expires_at && $user->otp_expires_at->isPast())) {
            return response()->json(['message' => 'Code OTP expire ou utilisateur introuvable.'], 422);
        }

        if (! Hash::check($validated['otp_code'], $user->otp_code_hash)) {
            return response()->json(['message' => 'Code OTP incorrect.'], 422);
        }

        $user->update([
            'otp_verified_at' => now(),
            'otp_code_hash' => null,
            'otp_expires_at' => null,
        ]);

        $token = $user->createToken('pwa-session')->plainTextToken;

        return response()->json([
            'message' => 'OTP verifie avec succes.',
            'token' => $token,
            'user' => new UserPublicResource($user),
        ]);
    }

    /**
     * Connexion par email/mot de passe avec jeton Sanctum revocable.
     */
    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::where('email', mb_strtolower($validated['email']))->first();

        if (! $user || ! Hash::check($validated['password'], $user->password)) {
            return response()->json(['message' => 'Identifiants invalides.'], 401);
        }

        $token = $user->createToken('pwa-session')->plainTextToken;

        return response()->json([
            'token' => $token,
            'user' => new UserPublicResource($user),
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json([
            'user' => new UserPublicResource($request->user()),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()?->currentAccessToken()?->delete();

        return response()->json(['message' => 'Session revoquee.']);
    }
}
