<?php

namespace App\Services;

use App\Models\Alert;
use App\Models\ContactDetection;
use App\Models\PlatformSetting;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;

class ContactDetectionService
{
    private const MASK = '•••';

    private const WEIGHTS = [
        'telephone' => 40,
        'telephone_epelle' => 40,
        'email' => 20,
        'lien' => 20,
        'reseau_social' => 30,
        'demande_contact' => 30,
        'contournement' => 30,
    ];

    private const RECIDIVISM_THRESHOLD = 3;

    private const RECIDIVISM_WINDOW_DAYS = 7;

    /**
     * Analyser un texte : détecter les coordonnées, les demandes de
     * contact et les tentatives de contournement, puis masquer les
     * passages concernés. Retourne les détections, le texte masqué
     * et le score global.
     */
    public function analyze(string $text): array
    {
        $detections = [];
        $masked = $text;

        $masked = $this->scan(
            '/[\w.+-]+@[\w-]+\.[A-Za-z]{2,}/u',
            $masked,
            'email',
            $detections
        );

        $masked = $this->scan(
            '/(?:https?:\/\/|www\.)[^\s]+|(?<![\w@])[\w-]+\.(?:com|net|org|io|co|fr|tg|ml|ga|cf|gq|info|biz)\b/iu',
            $masked,
            'lien',
            $detections
        );

        foreach ($this->contactRequestPatterns() as $pattern) {
            $masked = $this->scan(
                $pattern,
                $masked,
                'demande_contact',
                $detections
            );
        }

        $masked = $this->scan(
            '/\b(?:hors de l\'appli|en dehors de l\'appli|hors de la plateforme|en dehors de la plateforme|contourn\w*)\b/iu',
            $masked,
            'contournement',
            $detections
        );

        $masked = $this->scan(
            '/\b(?:whats\s*app|whatsapp|telegram|insta(?:gram)?|snapchat|tiktok|facebook|messenger|signal|imo|viber)\b|(?<![\w@])@[\w.]{3,}/iu',
            $masked,
            'reseau_social',
            $detections
        );

        $masked = $this->scanPhone($masked, $detections);
        $masked = $this->scanSpelledPhone($masked, $detections);

        return [
            'detections' => $detections,
            'masked' => $masked,
            'score' => array_sum(array_column($detections, 'score')),
        ];
    }

    /**
     * Analyser plusieurs champs texte. Retourne les champs masqués,
     * les détections par champ et le drapeau de restriction.
     */
    public function scanFields(User $user, array $fields): array
    {
        $detections = [];
        $masked = [];
        $hasFindings = false;

        foreach ($fields as $key => $value) {
            if (!is_string($value) || trim($value) === '') {
                continue;
            }

            $analysis = $this->analyze($value);

            if ($analysis['detections'] === [] && !$this->shouldSkipNlp()) {
                $nlpFinding = $this->classifyWithNlp($value);
                if ($nlpFinding !== null) {
                    $analysis['detections'][] = $nlpFinding;
                    $analysis['masked'] = self::MASK;
                }
            }

            if ($analysis['detections'] === []) {
                continue;
            }

            $hasFindings = true;
            $detections[$key] = $analysis['detections'];
            $masked[$key] = $analysis['masked'];
        }

        return [
            'detections' => $detections,
            'masked' => $masked,
            'restricted' => $hasFindings && $this->isRestricted($user),
        ];
    }

    /**
     * Un utilisateur est restreint s'il est marqué restreint ou après
     * N détections sur la fenêtre glissante configurée.
     */
    public function isRestricted(User $user): bool
    {
        if ($user->is_restricted) {
            return true;
        }

        [$threshold, $windowDays] = $this->recidivismLimits();

        return ContactDetection::where('user_id', $user->id)
            ->where('created_at', '>=', now()->subDays($windowDays))
            ->count() >= $threshold;
    }

    /**
     * @return array{0: int, 1: int}
     */
    private function recidivismLimits(): array
    {
        try {
            if (Schema::hasTable('platform_settings')) {
                $settings = PlatformSetting::current();

                return [
                    max(1, (int) $settings->recidive_threshold),
                    max(1, (int) $settings->recidive_window_days),
                ];
            }
        } catch (\Throwable) {
            // Repli sur les constantes par défaut si la table n'est pas prête.
        }

        return [self::RECIDIVISM_THRESHOLD, self::RECIDIVISM_WINDOW_DAYS];
    }

    private function shouldSkipNlp(): bool
    {
        return app()->runningUnitTests() || blank(config('services.nlp.url'));
    }

    /**
     * Interroge le classifieur NLP hybride (F17) sans bloquer en cas d'indisponibilité.
     *
     * @return array{type: string, match: string, score: int}|null
     */
    private function classifyWithNlp(string $text): ?array
    {
        $baseUrl = rtrim((string) config('services.nlp.url'), '/');
        if ($baseUrl === '') {
            return null;
        }

        try {
            $response = Http::timeout(1.5)->post("{$baseUrl}/classify", ['text' => $text]);
            if (!$response->ok()) {
                return null;
            }

            $data = $response->json();
            if (!is_array($data) || empty($data['predicted_flag'])) {
                return null;
            }

            $proba = (float) ($data['probability_contact'] ?? 0.7);

            return [
                'type' => 'contournement',
                'match' => mb_strlen($text) > 80 ? mb_substr($text, 0, 80) : $text,
                'score' => max(self::WEIGHTS['contournement'], (int) round($proba * 50)),
            ];
        } catch (\Throwable) {
            return null;
        }
    }

    /**
     * Journaliser une détection et créer l'alerte responsable.
     */
    public function record(
        User $user,
        string $context,
        ?int $contextId,
        array $detections,
        ?int $missionId = null
    ): void {
        ContactDetection::create([
            'user_id' => $user->id,
            'context' => $context,
            'context_id' => $contextId,
            'detections' => $detections,
            'action' => 'masque',
        ]);

        Alert::create([
            'type' => Alert::TYPE_CONTACT_DETECTE,
            'user_id' => $user->id,
            'mission_id' => $missionId,
            'status' => Alert::STATUS_OUVERTE,
            'details' => [
                'context' => $context,
                'context_id' => $contextId,
                'detections' => $detections,
            ],
        ]);

        app(StaffNotificationService::class)->notifyAdminsAndModerators(
            'Alerte contact détecté',
            "{$user->name} : tentative de partage de coordonnées ({$context}).",
            'moderation',
            '/moderation',
            $user->id
        );
    }

    /**
     * Alerter le responsable qu'un compte restreint tente à nouveau
     * de partager des coordonnées.
     */
    public function alertRestriction(
        User $user,
        string $context,
        ?int $contextId = null,
        ?int $missionId = null
    ): void {
        Alert::create([
            'type' => Alert::TYPE_RESTRICTION_CONTACTS,
            'user_id' => $user->id,
            'mission_id' => $missionId,
            'status' => Alert::STATUS_OUVERTE,
            'details' => [
                'context' => $context,
                'context_id' => $contextId,
            ],
        ]);

        app(StaffNotificationService::class)->notifyAdminsAndModerators(
            'Récidive compte restreint',
            "{$user->name} a tenté de partager des coordonnées malgré sa restriction ({$context}).",
            'moderation',
            '/moderation',
            $user->id
        );
    }

    /**
     * Masquer toutes les occurrences correspondant à un motif et
     * journaliser chaque détection.
     */
    private function scan(
        string $pattern,
        string $text,
        string $type,
        array &$detections
    ): string {
        return preg_replace_callback(
            $pattern,
            function (array $match) use ($type, &$detections) {
                $detections[] = [
                    'type' => $type,
                    'match' => mb_strlen($match[0]) > 80
                        ? mb_substr($match[0], 0, 80)
                        : $match[0],
                    'score' => self::WEIGHTS[$type],
                ];

                return self::MASK;
            },
            $text
        ) ?? $text;
    }

    /**
     * Détecter les numéros de téléphone (chiffres, séparateurs,
     * obfuscation leetspeak type "9O.l2.34.56"). Les références
     * documentaires (commandes, factures, devis...) et les montants
     * en FCFA ne sont pas des coordonnées.
     */
    private function scanPhone(string $text, array &$detections): string
    {
        $pattern = '/(?<![\p{L}\p{N}])(?:\+?\d|\()[\d\s.\-()\/oOlIsSzZbB|]{5,}\d/iu';

        if (!preg_match_all($pattern, $text, $matches, PREG_OFFSET_CAPTURE)) {
            return $text;
        }

        $result = $text;

        // Remplacements de la fin vers le début pour préserver les offsets.
        foreach (array_reverse($matches[0], true) as [$raw, $offset]) {
            if ($this->looksLikeDateOrTime($raw) || $this->isReferenceOrAmount($text, $raw, $offset)) {
                continue;
            }

            $leet = strtr($raw, [
                'o' => '0', 'O' => '0',
                'l' => '1', 'I' => '1', '|' => '1',
                's' => '5', 'S' => '5',
                'z' => '2', 'Z' => '2',
                'b' => '8', 'B' => '8',
            ]);

            $digitCount = strlen((string) preg_replace('/\D/', '', $leet));

            if ($digitCount < 8 || $digitCount > 15) {
                continue;
            }

            $detections[] = [
                'type' => 'telephone',
                'match' => mb_strlen($raw) > 80
                    ? mb_substr($raw, 0, 80)
                    : $raw,
                'score' => self::WEIGHTS['telephone'],
            ];

            $result = substr_replace($result, self::MASK, $offset, strlen($raw));
        }

        return $result;
    }

    /**
     * Exclure les suites de chiffres qui ne sont pas des coordonnées :
     * références alphanumériques (CMD-2024, N°4582), contextes
     * documentaires (commande, facture, devis...) et montants FCFA.
     */
    private function isReferenceOrAmount(string $text, string $raw, int $offset): bool
    {
        // Lettre suivie d'un séparateur juste avant les chiffres :
        // "CMD-2024", "FAC-2025", "N°4582", "REF=1234".
        $window = mb_substr(
            $text,
            max(0, $offset - 4),
            $offset - max(0, $offset - 4)
        );

        if (preg_match('/\p{L}\s*[-–—°=]\s*$/u', $window)) {
            return true;
        }

        // Contexte documentaire ou monétaire dans les 45 caractères
        // précédents : "numéro de commande", "facture", "prix"...
        $prefix = mb_substr(mb_substr($text, 0, $offset), -45);

        if (preg_match(
            '/(commande|facture|devis|order|booking|r[ée]f[ée]rence|reference|r[ée]f\.?|n°|num[ée]ro de|num de|dossier|contrat|tracking|colis|code de|code promo|promo|avoir|prix|montant|budget|tarif|co[uû]t|somme|total)/iu',
            $prefix
        )) {
            return true;
        }

        // Montant suivi de FCFA / francs.
        $suffix = mb_substr($text, $offset + strlen($raw), 20);

        return (bool) preg_match('/^\s*(?:fcfa|francs?)\b/iu', $suffix);
    }

    /**
     * Détecter les numéros épelés ("neuf zéro un deux ...").
     */
    private function scanSpelledPhone(string $text, array &$detections): string
    {
        $word = '(?:z[ée]ro|un|deux|trois|quatre|cinq|six|sept|huit|neuf)';
        $separator = '(?:[\s,;.\-]+| et )';

        $pattern = '/(?<![\p{L}\p{N}])' . $word
            . '(?:' . $separator . $word . '){7,}'
            . '(?![\p{L}\p{N}])/iu';

        return preg_replace_callback(
            $pattern,
            function (array $match) use (&$detections) {
                $detections[] = [
                    'type' => 'telephone_epelle',
                    'match' => mb_strlen($match[0]) > 80
                        ? mb_substr($match[0], 0, 80)
                        : $match[0],
                    'score' => self::WEIGHTS['telephone_epelle'],
                ];

                return self::MASK;
            },
            $text
        ) ?? $text;
    }

    /**
     * Éviter les faux positifs sur les dates et heures.
     */
    private function looksLikeDateOrTime(string $raw): bool
    {
        $trimmed = trim($raw);

        return (bool) preg_match('/^\+?\d{4}[-\/.]\d{1,2}[-\/.]\d{1,2}$/', $trimmed)
            || (bool) preg_match('/^\+?\d{1,2}[-\/.]\d{1,2}[-\/.]\d{2,4}$/', $trimmed)
            || (bool) preg_match('/^\+?\d{1,2}:\d{2}/', $trimmed);
    }

    /**
     * Motifs de demande explicite de coordonnées.
     */
    private function contactRequestPatterns(): array
    {
        $requestVerb = '(?:donne\w*|envoie\w*|passe\w*|communique\w*|fais[- ]moi|mets[- ]moi en contact|partage\w*|give me|send me|let me have)';
        $contactTarget = '(?:num[ée]ro|contact|whats\s*app|t[ée]l[ée]phone|phone|mail|e-?mail|adresse|compte)';

        $contactWord = '(?:num[ée]ro|contact|whats\s*app|t[ée]l[ée]phone|phone)';
        $personWord = '(?:responsable|propri[ée]taire|du client|du prestataire|du gardien|de l\'artisan|du commanditaire|de la plateforme)';

        return [
            '/\b' . $requestVerb . '\b[^.\n]{0,50}?\b' . $contactTarget . '\b/iu',
            '/\b' . $contactWord . '\b[^.\n]{0,30}?\b' . $personWord . '\b/iu',
        ];
    }
}
