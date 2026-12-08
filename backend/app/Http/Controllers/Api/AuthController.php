<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\Role;
use App\Services\OtpService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /**
     * Inscription d'un nouveau client ou prestataire.
     */
    public function register(Request $request, OtpService $otpService)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
            'role' => ['required', 'string', 'in:client,prestataire'],
        ]);

        $user = DB::transaction(function () use ($validated) {
            $role = Role::where('slug', $validated['role'])
                ->firstOrFail();

            $user = User::create([
                'name' => $validated['name'],
                'email' => $validated['email'],
                'password' => Hash::make($validated['password']),
            ]);

            $user->roles()->attach($role->id);

            if ($validated['role'] === 'prestataire') {
                $user->providerProfile()->create([
                    'status' => 'en_attente',
                ]);
            }

            return $user;
        });

        $otpService->generate($user);

        return response()->json([
            'message' => 'Inscription réussie. Vérifiez votre adresse e-mail avec le code OTP envoyé.',
            'user' => $user->load('roles', 'providerProfile'),
        ], 201);
    }

    /**
     * Vérification du code OTP.
     */
    public function verifyOtp(Request $request, OtpService $otpService)
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'code' => ['required', 'string', 'regex:/^[0-9]{6}$/'],
        ]);

        $user = User::where('email', $validated['email'])->first();

        if (!$user) {
            throw ValidationException::withMessages([
                'code' => ['Code OTP invalide ou expiré.'],
            ]);
        }

        if ($user->email_verified_at !== null) {
            return response()->json([
                'message' => 'Cette adresse e-mail est déjà vérifiée.',
            ]);
        }

        $otpService->verify($user, $validated['code']);

        return response()->json([
            'message' => 'Adresse e-mail vérifiée avec succès. Vous pouvez maintenant vous connecter.',
        ]);
    }

    /**
     * Demande d'un nouveau code OTP.
     */
    public function resendOtp(Request $request, OtpService $otpService)
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
        ]);

        $user = User::where('email', $validated['email'])->first();

        if ($user && $user->email_verified_at === null) {
            $otpService->generate($user);
        }

        return response()->json([
            'message' => 'Si un compte non vérifié correspond à cette adresse, un nouveau code sera généré.',
        ]);
    }

    /**
     * Connexion d'un utilisateur.
     */
    public function login(Request $request)
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::where('email', $validated['email'])->first();

        if (!$user || !Hash::check($validated['password'], $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['Identifiants incorrects.'],
            ]);
        }

        if ($user->email_verified_at === null) {
            return response()->json([
                'message' => 'Veuillez vérifier votre adresse e-mail avant de vous connecter.',
            ], 403);
        }

        $token = $user->createToken('auth_token')->plainTextToken;

        return response()->json([
            'message' => 'Connexion réussie.',
            'user' => $user->load('roles', 'providerProfile'),
            'token' => $token,
        ]);
    }

    /**
     * Déconnexion et révocation du jeton courant.
     */
    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json([
            'message' => 'Déconnexion réussie.',
        ]);
    }
}
