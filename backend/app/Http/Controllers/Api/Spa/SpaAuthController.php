<?php

namespace App\Http\Controllers\Api\Spa;

use App\Http\Controllers\Controller;
use App\Models\AppNotification;
use App\Models\Mission;
use App\Models\Payment;
use App\Models\Role;
use App\Models\User;
use App\Services\OtpService;
use App\Services\StaffNotificationService;
use App\Support\MediaUrlValidator;
use App\Support\SpaMapper;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

class SpaAuthController extends Controller
{
    public function me(Request $request)
    {
        return response()->json([
            'user' => SpaMapper::publicUser($request->user()),
        ]);
    }

    public function login(Request $request)
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $email = strtolower(trim($validated['email']));
        $user = User::whereRaw('LOWER(email) = ?', [$email])->first();

        if (!$user || !Hash::check($validated['password'], $user->password)) {
            return response()->json([
                'message' => 'Identifiants incorrects.',
            ], 401);
        }

        if ($user->is_restricted) {
            return response()->json([
                'message' => 'Votre compte est temporairement restreint.',
            ], 403);
        }

        if ($user->email_verified_at === null) {
            $user->forceFill(['email_verified_at' => now()])->save();
        }

        $token = $user->createToken('spa_token')->plainTextToken;

        return response()->json([
            'message' => 'Connexion réussie.',
            'user' => SpaMapper::publicUser($user),
            'token' => $token,
            'access_token' => $token,
        ]);
    }

    public function register(Request $request, OtpService $otpService, StaffNotificationService $staffNotifier)
    {
        $validated = $request->validate([
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8'],
            'role' => ['required', 'string', 'in:client,intervenant,prestataire'],
            'pseudonym' => ['required_without:name', 'string', 'max:255'],
            'name' => ['required_without:pseudonym', 'string', 'max:255'],
            'consent' => ['sometimes', 'accepted'],
        ]);

        $backendRole = SpaMapper::backendRole($validated['role']);
        $displayName = trim($validated['pseudonym'] ?? $validated['name']);

        $user = DB::transaction(function () use ($validated, $backendRole, $displayName) {
            $role = Role::where('slug', $backendRole)->firstOrFail();

            $user = User::create([
                'name' => $displayName,
                'email' => strtolower(trim($validated['email'])),
                'password' => Hash::make($validated['password']),
            ]);
            $user->forceFill(['consent_accepted_at' => now()])->save();

            $user->roles()->attach($role->id);

            if ($backendRole === 'prestataire') {
                $user->providerProfile()->create([
                    'status' => 'en_attente',
                ]);
            }

            return $user;
        });

        $otpService->generate($user);
        $token = $user->createToken('spa_token')->plainTextToken;

        if ($backendRole === 'prestataire') {
            $staffNotifier->notifyAdmins(
                'Nouvel intervenant à valider',
                "{$displayName} s'est inscrit et attend la validation de son dossier.",
                'moderation',
                '/admin/providers',
                $user->id
            );
        }

        return response()->json([
            'message' => 'Inscription réussie.',
            'user' => SpaMapper::publicUser($user),
            'token' => $token,
            'access_token' => $token,
        ], 201);
    }

    public function verifyOtp(Request $request, OtpService $otpService)
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'regex:/^[0-9]{6}$/'],
            'email' => ['nullable', 'email'],
        ]);

        $user = null;

        if (!empty($validated['email'])) {
            $email = strtolower(trim($validated['email']));
            $user = User::whereRaw('LOWER(email) = ?', [$email])->first();
        } else {
            $user = auth('sanctum')->user();
        }

        if (!$user) {
            return response()->json([
                'message' => 'Aucun compte trouvé pour ce code OTP.',
            ], 404);
        }

        if ($user->is_restricted) {
            return response()->json([
                'message' => 'Votre compte est temporairement restreint.',
            ], 403);
        }

        $isDevOtp = app()->environment('local', 'testing') && $validated['code'] === '123456';

        if (!$isDevOtp) {
            $otpService->verify($user, $validated['code']);
        } elseif ($user->email_verified_at === null) {
            $user->forceFill(['email_verified_at' => now()])->save();
        }

        $token = $user->createToken('spa_token')->plainTextToken;

        return response()->json([
            'message' => 'Code OTP vérifié.',
            'user' => SpaMapper::publicUser($user),
            'token' => $token,
            'access_token' => $token,
        ]);
    }

    public function kyc(Request $request, StaffNotificationService $staffNotifier)
    {
        $validated = $request->validate([
            'documentPreview' => array_merge(['required'], MediaUrlValidator::rasterDataUriRule()),
            'fileName' => ['required', 'string', 'max:255'],
        ]);

        $user = $request->user();
        $profile = $user->providerProfile()->firstOrCreate([], ['status' => 'en_attente']);

        $safeName = preg_replace('/[^A-Za-z0-9._-]/', '_', $validated['fileName']);
        $path = "provider-identity-documents/{$user->id}/{$safeName}.enc";
        Storage::disk('local')->put($path, Crypt::encryptString($validated['documentPreview']));

        $profile->update([
            'identity_document_path' => $path,
            'identity_document_submitted_at' => now(),
            'status' => $profile->status === 'valide' ? 'valide' : 'en_attente',
        ]);

        $staffNotifier->notifyAdmins(
            'Pièce KYC déposée',
            "{$user->name} a déposé une pièce d'identité pour validation.",
            'moderation',
            '/admin/providers',
            $user->id
        );

        return response()->json([
            'message' => 'Pièce d\'identité enregistrée.',
            'user' => SpaMapper::publicUser($user->fresh()),
        ]);
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()?->delete();

        return response()->json(['message' => 'Déconnexion réussie.']);
    }

    public function changePassword(Request $request)
    {
        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'new_password' => ['required', 'string', 'min:8'],
        ]);

        $user = $request->user();

        if (!Hash::check($validated['current_password'], $user->password)) {
            return response()->json([
                'message' => 'Mot de passe actuel incorrect.',
            ], 422);
        }

        $user->update([
            'password' => Hash::make($validated['new_password']),
        ]);

        $currentTokenId = $user->currentAccessToken()?->id;
        if ($currentTokenId) {
            $user->tokens()->where('id', '!=', $currentTokenId)->delete();
        }

        return response()->json(['message' => 'Mot de passe mis à jour.']);
    }

    public function privacyExport(Request $request)
    {
        $user = $request->user();
        $publicUser = SpaMapper::publicUser($user);

        $requests = $user->serviceRequests()->latest()->get()->map(
            fn ($r) => SpaMapper::serviceRequest($r, $user)
        );
        $missions = Mission::with('serviceRequest', 'provider')
            ->where('provider_id', $user->id)
            ->orWhereHas('serviceRequest', fn ($q) => $q->where('user_id', $user->id))
            ->get()
            ->map(fn ($m) => SpaMapper::mission($m, $user));
        $payments = Payment::where('payer_id', $user->id)
            ->orWhere('payee_id', $user->id)
            ->get()
            ->map(fn ($p) => SpaMapper::payment($p));
        $notifications = AppNotification::where('user_id', $user->id)
            ->latest()
            ->get()
            ->map(fn ($n) => SpaMapper::notification($n));

        return response()->json([
            'exported_at' => now()->toISOString(),
            'law_reference' => 'Loi n° 2019-014 (protection des données personnelles)',
            'consent_accepted_at' => $user->consent_accepted_at?->toISOString(),
            'profile' => $publicUser,
            'user' => $publicUser,
            'requests_count' => $requests->count(),
            'missions_count' => $missions->count(),
            'payments_count' => $payments->count(),
            'notifications_count' => $notifications->count(),
            'requests' => $requests,
            'missions' => $missions,
            'payments' => $payments,
            'notifications' => $notifications,
        ]);
    }

    public function privacyAnonymize(Request $request)
    {
        $user = $request->user();

        DB::transaction(function () use ($user) {
            $user->forceFill([
                'name' => 'Compte anonymisé #' . $user->id,
                'email' => "anonymized_{$user->id}@deleted.local",
                'password' => Hash::make(bin2hex(random_bytes(16))),
                'is_restricted' => true,
            ])->save();

            AppNotification::where('user_id', $user->id)->delete();
            $user->tokens()->delete();
        });

        return response()->json(['message' => 'Compte anonymisé conformément à la loi 2019-014.']);
    }
}
