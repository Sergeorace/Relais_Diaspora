<?php

namespace Tests\Feature;

use App\Services\ContactDetectionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Évaluation du détecteur de contacts sur le corpus du CDC
 * (section 04A) : 60 messages, 30 à bloquer et 30 légitimes.
 * Exigences : rappel >= 90 %, précision >= 85 %.
 */
class ContactDetectionCorpusTest extends TestCase
{
    use RefreshDatabase;

    private function corpus(): array
    {
        return require base_path('tests/Fixtures/contact-corpus.php');
    }

    public function test_corpus_block_messages_are_all_detected(): void
    {
        $service = app(ContactDetectionService::class);
        $missed = [];

        foreach ($this->corpus()['block'] as $message) {
            $analysis = $service->analyze($message);

            if ($analysis['detections'] === []) {
                $missed[] = $message;
            }
        }

        $this->assertSame(
            [],
            $missed,
            'Messages à bloquer non détectés : '.implode(' | ', $missed)
        );
    }

    public function test_corpus_legit_messages_are_all_clean(): void
    {
        $service = app(ContactDetectionService::class);
        $falsePositives = [];

        foreach ($this->corpus()['legit'] as $message) {
            $analysis = $service->analyze($message);

            if ($analysis['detections'] !== []) {
                $falsePositives[$message] = array_column(
                    $analysis['detections'],
                    'type'
                );
            }
        }

        $this->assertSame(
            [],
            $falsePositives,
            'Faux positifs sur messages légitimes : '.json_encode($falsePositives, JSON_UNESCAPED_UNICODE)
        );
    }

    public function test_corpus_meets_recall_and_precision_thresholds(): void
    {
        $service = app(ContactDetectionService::class);
        $corpus = $this->corpus();

        $tp = $fn = $fp = 0;

        foreach ($corpus['block'] as $message) {
            $detected = $service->analyze($message)['detections'] !== [];
            $detected ? $tp++ : $fn++;
        }

        foreach ($corpus['legit'] as $message) {
            $detected = $service->analyze($message)['detections'] !== [];
            $detected ? $fp++ : null;
        }

        $recall = $tp / ($tp + $fn);
        $precision = $tp / ($tp + $fp);

        $this->assertGreaterThanOrEqual(0.90, $recall, "Rappel insuffisant : {$recall}");
        $this->assertGreaterThanOrEqual(0.85, $precision, "Précision insuffisante : {$precision}");
    }
}
