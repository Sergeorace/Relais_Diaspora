<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Mission;
use App\Models\Payment;
use App\Services\PaymentSimulator;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

class MissionHandoverController extends Controller
{
    public function __construct(
        private readonly PaymentSimulator $paymentSimulator
    ) {}

    /**
     * Dépôt de la preuve par le prestataire.
     */
    public function uploadProof(Request $request, int $missionId)
    {
        $validated = $request->validate([
            'proof' => [
                'required',
                'file',
                'mimes:jpg,jpeg,png,webp,pdf',
                'max:5120',
            ],
        ]);

        $mission = DB::transaction(function () use (
            $request,
            $missionId,
            $validated
        ) {
            $mission = Mission::whereKey($missionId)
                ->where('provider_id', $request->user()->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($mission->status !== 'en_cours') {
                abort(409, 'La preuve ne peut être déposée que pour une mission en cours.');
            }

            $file = $validated['proof'];

            $path = $file->store(
                "mission-proofs/{$mission->id}",
                'local'
            );

            if (!$path) {
                abort(500, 'Impossible d’enregistrer la preuve.');
            }

            $mission->update([
                'proof_path' => $path,
                'proof_original_name' => $file->getClientOriginalName(),
                'proof_uploaded_at' => now(),
            ]);

            return $mission;
        });

        return response()->json([
            'message' => 'Preuve de livraison déposée avec succès.',
            'data' => [
                'mission_id' => $mission->id,
                'proof_original_name' => $mission->proof_original_name,
                'proof_uploaded_at' => $mission->proof_uploaded_at,
            ],
        ], 201);
    }

    /**
     * Consultation de la preuve par le client propriétaire de la demande.
     */
    public function showProof(Request $request, int $missionId)
    {
        $mission = Mission::with('serviceRequest')
            ->whereKey($missionId)
            ->firstOrFail();

        abort_unless(
            $mission->serviceRequest->user_id === $request->user()->id,
            404
        );

        if (!$mission->proof_path) {
            return response()->json([
                'message' => 'Aucune preuve de livraison n’a été déposée.',
            ], 404);
        }

        $disk = Storage::disk('local');

        abort_unless(
            $disk->exists($mission->proof_path),
            404,
            'Le fichier de preuve est introuvable.'
        );

        return response()->file(
            $disk->path($mission->proof_path),
            [
                'Content-Disposition' => 'inline; filename="' .
                    basename($mission->proof_original_name ?? 'preuve') . '"',
                'X-Content-Type-Options' => 'nosniff',
            ]
        );
    }

    /**
     * Génération du code temporaire, uniquement pour le client.
     */
    public function generateCode(Request $request, int $missionId)
    {
        $result = DB::transaction(function () use (
            $request,
            $missionId
        ) {
            $mission = Mission::with('serviceRequest')
                ->whereKey($missionId)
                ->lockForUpdate()
                ->firstOrFail();

            abort_unless(
                $mission->serviceRequest->user_id === $request->user()->id,
                404
            );

            if ($mission->status !== 'attente_confirmation') {
                abort(409, 'La mission doit être en attente de confirmation.');
            }

            if (!$mission->proof_path) {
                abort(409, 'Le prestataire doit d’abord déposer une preuve.');
            }

            $code = (string) random_int(100000, 999999);

            $mission->update([
                'handover_code_hash' => Hash::make($code),
                'handover_code_expires_at' => now()->addMinutes(10),
                'handover_code_used_at' => null,
                'handover_code_attempts' => 0,
            ]);

            return $code;
        });

        return response()->json([
            'message' => 'Code de remise généré. Communiquez-le au prestataire pour valider la remise.',
            'data' => [
                'code' => $result,
                'expires_in_minutes' => 10,
            ],
        ]);
    }

    /**
     * Vérification du code par le prestataire.
     */
    public function verifyCode(Request $request, int $missionId)
    {
        $validated = $request->validate([
            'code' => [
                'required',
                'digits:6',
            ],
        ]);

        $result = DB::transaction(function () use (
            $request,
            $missionId,
            $validated
        ) {
            $mission = Mission::whereKey($missionId)
                ->where('provider_id', $request->user()->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($mission->status !== 'attente_confirmation') {
                return ['error' => 'invalid_status'];
            }

            if (!$mission->proof_path) {
                return ['error' => 'missing_proof'];
            }

            if (!$mission->handover_code_hash) {
                return ['error' => 'missing_code'];
            }

            if ($mission->handover_code_used_at !== null) {
                return ['error' => 'used_code'];
            }

            if (
                !$mission->handover_code_expires_at ||
                $mission->handover_code_expires_at->isPast()
            ) {
                return ['error' => 'expired_code'];
            }

            if ($mission->handover_code_attempts >= 5) {
                return ['error' => 'too_many_attempts'];
            }

            if (!Hash::check(
                $validated['code'],
                $mission->handover_code_hash
            )) {
                $attempts = $mission->handover_code_attempts + 1;

                $mission->update([
                    'handover_code_attempts' => $attempts,
                ]);

                return [
                    'error' => $attempts >= 5
                        ? 'too_many_attempts'
                        : 'incorrect_code',
                ];
            }

            $mission->update([
                'handover_code_used_at' => now(),
                'status' => 'livree',
            ]);

            $mission->serviceRequest()->update([
                'status' => 'livree',
            ]);

            // Le client a validé la remise : les fonds séquestrés
            // passent en "versement envoyé" (cycle paiement CDC 04B).
            $mission->payments()
                ->where('status', Payment::STATUS_SEQUESTRE)
                ->get()
                ->each(function (Payment $payment) {
                    $this->paymentSimulator->sendPayout($payment);
                });

            return ['success' => true];
        });

        if (isset($result['error'])) {
            $messages = [
                'invalid_status' => [
                    'Cette mission ne peut pas être validée actuellement.',
                    409,
                ],
                'missing_proof' => [
                    'Aucune preuve de livraison n’a été déposée.',
                    409,
                ],
                'missing_code' => [
                    'Aucun code de remise n’a été généré par le client.',
                    409,
                ],
                'used_code' => [
                    'Ce code a déjà été utilisé.',
                    409,
                ],
                'expired_code' => [
                    'Le code de remise a expiré. Le client doit en générer un nouveau.',
                    410,
                ],
                'too_many_attempts' => [
                    'Le nombre maximal de tentatives est atteint. Le client doit générer un nouveau code.',
                    429,
                ],
                'incorrect_code' => [
                    'Code incorrect.',
                    422,
                ],
            ];

            [$message, $status] = $messages[$result['error']];

            return response()->json([
                'message' => $message,
            ], $status);
        }

        return response()->json([
            'message' => 'Code vérifié. La remise est validée et la mission est maintenant livrée.',
        ]);
    }
}
