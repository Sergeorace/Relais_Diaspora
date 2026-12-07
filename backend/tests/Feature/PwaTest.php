<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PwaTest extends TestCase
{
    use RefreshDatabase;

    public function test_manifest_is_served_as_json(): void
    {
        $response = $this->get('/manifest.webmanifest');

        $response->assertOk();

        $manifest = json_decode($response->getContent(), true);

        $this->assertSame('Relais Diaspora', $manifest['name']);
        $this->assertSame('standalone', $manifest['display']);
        $this->assertNotEmpty($manifest['icons']);
    }

    public function test_service_worker_is_served(): void
    {
        $response = $this->get('/sw.js');

        $response->assertOk();
        $this->assertStringContainsString('addEventListener', $response->getContent());
    }
}
