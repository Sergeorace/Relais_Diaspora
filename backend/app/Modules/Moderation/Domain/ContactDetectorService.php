<?php

declare(strict_types=1);

namespace App\Modules\Moderation\Domain;

use App\Models\ContactDetection;
use App\Models\PlatformSetting;
use App\Models\User;
use Illuminate\Support\Facades\Http;

/**
 * Moteur hybride anti-contournement : règles déterministes + classifieur NLP Python.
 */
class ContactDetectorService
{
    /**
     * Analyse un texte, journalise toute tentative et applique le masquage/blocage.
     *
     * @return array{action: string, category: ?string, score: float, filtered: string, warning: ?string, detection_id: ?int}
     */
    public function inspect(string $text, int $userId, string $sourceType, ?int $missionId = null): array
    {
        $normalizedBase = mb_strtolower($text);
        $strippedLegit = preg_replace([
            '/\brd-\d{4}-\d{3,6}\b/i',
            '/\bmd-\d{4}-\d{3,6}\b/i',
            '/\b\d[\d\s.,]*\s*(?:fcfa|xof|eur|euros|usd|kg|g|m2|cm|mm|litres?|heures?|jours?)\b/i',
        ], ' ', $normalizedBase) ?? $normalizedBase;

        $normalizedTokens = preg_replace_callback(
            '/[0-9oOlLiI|.\-_+]{2,}/',
            static fn (array $m): string => preg_match('/\d/', $m[0])
                ? strtr($m[0], ['o' => '0', 'O' => '0', 'l' => '1', 'L' => '1', 'i' => '1', 'I' => '1', '|' => '1'])
                : $m[0],
            $strippedLegit
        ) ?? $strippedLegit;

        $rules = [];
        $category = null;
        $score = 0.03;

        if (preg_match('/(numero du responsable|contact du responsable|manager\'?s contact|directeur)/i', $text)) {
            $rules[] = 'manager_contact_request';
            $category = 'manager_contact';
            $score = 0.94;
        } elseif (preg_match('/(?:\+?228[\s.\-_]*)?(?:9[0-36-9]|7[019])(?:[\s.\-_]*\d){6}|\b(?:\d[\s.\-_]*){8,14}\b/', $normalizedTokens)) {
            $rules[] = 'phone_pattern';
            $category = 'phone';
            $score = 0.95;
        } elseif (preg_match('/(z[e0]r[o0]|neuf|huit|sept|six|cinq|quatre|tr[o0]is|deux|un)\s+(z[e0]r[o0]|neuf|huit|sept|six|cinq|quatre|tr[o0]is|deux|un)/i', $text)) {
            $rules[] = 'spoken_digits';
            $category = 'phone';
            $score = 0.91;
        } elseif (preg_match('/(arobase|@|gmail|yahoo|whatsapp|telegram|t\.me|wa\.me|snap|instagram|facebook|fb\.com)/i', $text)) {
            $rules[] = 'social_or_email';
            $category = 'email_link_social';
            $score = 0.93;
        } elseif (preg_match('/(hors de l[\' ]appli|en dehors|hors plateforme|sans passer par)/i', $text)) {
            $rules[] = 'bypass_phrase';
            $category = 'bypass';
            $score = 0.90;
        }

        // Enrichissement optionnel via le micro-service NLP Python
        $nlpUrl = (string) config('services.nlp.url', env('NLP_SERVICE_URL', ''));
        if ($nlpUrl !== '') {
            try {
                $resp = Http::timeout(1.5)->post(rtrim($nlpUrl, '/').'/classify', ['text' => $text]);
                if ($resp->successful()) {
                    $proba = (float) ($resp->json('probability_contact') ?? 0);
                    if ($proba >= 0.62 && $category === null) {
                        $rules[] = 'nlp_classifier';
                        $category = 'bypass';
                    }
                    $score = max($score, round($proba, 4));
                }
            } catch (\Throwable) {
                // Mode dégradé gracieux si le classifieur NLP est indisponible
            }
        }

        if ($category === null) {
            return [
                'action' => 'allowed',
                'category' => null,
                'score' => $score,
                'filtered' => $text,
                'warning' => null,
                'detection_id' => null,
            ];
        }

        $action = $category === 'manager_contact' ? 'blocked' : 'masked';
        $filtered = $action === 'blocked'
            ? '[Message bloqué : politique zéro contact — les responsables sont joignables uniquement via la modération]'
            : '[Coordonnée masquée par sécurité — utilisez le chat et les appels intégrés]';
        $warning = 'Tentative de partage de coordonnées ou de contournement détectée et signalée.';

        $detection = ContactDetection::create([
            'user_id' => $userId,
            'mission_id' => $missionId,
            'source_type' => $sourceType,
            'category' => $category,
            'matched_rules' => $rules,
            'score' => $score,
            'excerpt' => mb_substr($text, 0, 240),
            'alert_status' => 'open',
        ]);

        // Récidive automatique
        $threshold = PlatformSetting::getInt('recidive_threshold', 3);
        $windowDays = PlatformSetting::getInt('recidive_window_days', 7);
        $recentCount = ContactDetection::where('user_id', $userId)
            ->where('created_at', '>=', now()->subDays($windowDays))
            ->count();

        if ($recentCount >= $threshold) {
            User::where('id', $userId)->update([
                'is_restricted' => true,
                'verification_status' => 'restricted',
            ]);
        }

        return [
            'action' => $action,
            'category' => $category,
            'score' => $score,
            'filtered' => $filtered,
            'warning' => $warning,
            'detection_id' => $detection->id,
        ];
    }
}
