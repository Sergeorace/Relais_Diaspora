<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\UserOtp;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

class OtpAuthenticationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);
    }

    public function test_registration_creates_an_unverified_user_and_hashed_otp(): void
    {
        Log::spy();

        $response = $this->postJson('/api/register', [
            'name' => 'Test Client',
            'email' => 'client@example.com',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
            'role' => 'client',
        ]);

        $response->assertCreated()
            ->assertJsonMissingPath('token')
            ->assertJsonMissingPath('user.email');

        $user = User::where('email', 'client@example.com')->firstOrFail();

        $this->assertNull($user->email_verified_at);
        $this->assertDatabaseHas('user_otps', [
            'user_id' => $user->id,
        ]);

        $otp = UserOtp::where('user_id', $user->id)->firstOrFail();

        $this->assertNotNull($otp->code);
        $this->assertFalse(Hash::needsRehash($otp->code));

        Log::shouldHaveReceived('info')
            ->once()
            ->withArgs(fn ($message, $context) =>
                $message === 'Code OTP simulé.'
                && isset($context['code'])
                && preg_match('/^[0-9]{6}$/', $context['code']) === 1
            );
    }

    public function test_unverified_user_cannot_login(): void
    {
        $user = User::factory()->unverified()->create([
            'email' => 'unverified@example.com',
            'password' => 'Password123!',
        ]);

        $response = $this->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'Password123!',
        ]);

        $response->assertForbidden()
            ->assertJsonPath(
                'message',
                'Veuillez vérifier votre adresse e-mail avant de vous connecter.'
            );
    }

    public function test_verified_user_can_login(): void
    {
        $user = User::factory()->create([
            'email' => 'verified@example.com',
            'password' => 'Password123!',
        ]);

        $response = $this->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'Password123!',
        ]);

        $response->assertOk()
            ->assertJsonStructure([
                'message',
                'user',
                'token',
            ]);
    }

    public function test_correct_otp_verifies_user_email(): void
{
    Log::spy();

    $response = $this->postJson('/api/register', [
        'name' => 'OTP Client',
        'email' => 'otp-client@example.com',
        'password' => 'Password123!',
        'password_confirmation' => 'Password123!',
        'role' => 'client',
    ]);

        $response->assertCreated();

        $user = User::where('email', 'otp-client@example.com')->firstOrFail();

        Log::shouldHaveReceived('info')
            ->once()
            ->withArgs(fn ($message, $context) =>
                $message === 'Code OTP simulé.'
                && isset($context['code'])
                && preg_match('/^[0-9]{6}$/', $context['code']) === 1
            );

        $code = null;

        Log::shouldHaveReceived('info')
            ->withArgs(function ($message, $context) use (&$code) {
                if ($message === 'Code OTP simulé.') {
                    $code = $context['code'];
                    return true;
                }

                return false;
            });

        $this->postJson('/api/verify-otp', [
            'email' => 'otp-client@example.com',
            'code' => $code,
        ])->assertOk();

        $this->assertNotNull($user->fresh()->email_verified_at);
    }

    public function test_incorrect_otp_increments_attempt_counter(): void
    {
        $user = User::factory()->unverified()->create();

        app(\App\Services\OtpService::class)->generate($user);

        $response = $this->postJson('/api/verify-otp', [
            'email' => $user->email,
            'code' => '000000',
        ]);

        $response->assertUnprocessable();

        $this->assertSame(1, $user->otp()->firstOrFail()->attempts);
        $this->assertNull($user->fresh()->email_verified_at);
    }

    public function test_otp_cannot_be_reused_after_successful_verification(): void
    {
        $user = User::factory()->unverified()->create();

        $otp = \Mockery::mock(\App\Services\OtpService::class);

        $otp->shouldReceive('verify')
            ->once()
            ->withArgs(fn ($receivedUser, $code) =>
                $receivedUser->id === $user->id
                && $code === '123456'
            )
            ->andReturnUsing(function ($receivedUser) {
                $receivedUser->forceFill([
                    'email_verified_at' => now(),
                ])->save();

                return true;
            });
        $this->app->instance(\App\Services\OtpService::class, $otp);

        $this->postJson('/api/verify-otp', [
            'email' => $user->email,
            'code' => '123456',
        ])->assertOk();

        $this->postJson('/api/verify-otp', [
            'email' => $user->email,
            'code' => '123456',
        ])->assertOk()
            ->assertJsonPath(
                'message',
                'Cette adresse e-mail est déjà vérifiée.'
            );

        $otp->shouldHaveReceived('verify')->once();
    }

        public function test_otp_is_blocked_after_five_incorrect_attempts(): void
    {
        $user = User::factory()->unverified()->create();

        $otpService = app(\App\Services\OtpService::class);

        $otpService->generate($user);

        for ($attempt = 1; $attempt <= 5; $attempt++) {
            try {
                $otpService->verify($user, '000000');
            } catch (\Illuminate\Validation\ValidationException $exception) {
                $this->assertSame(
                    'Le code OTP est incorrect.',
                    $exception->errors()['code'][0]
                );
            }
        }

        $this->assertSame(
            5,
            $user->otp()->firstOrFail()->attempts
        );

        try {
            $otpService->verify($user, '000000');

            $this->fail('La sixième tentative aurait dû être bloquée.');
        } catch (\Illuminate\Validation\ValidationException $exception) {
            $this->assertSame(
                'Nombre maximal de tentatives atteint.',
                $exception->errors()['code'][0]
            );
        }

        $this->assertSame(
            5,
            $user->otp()->firstOrFail()->attempts
        );
    }

        public function test_expired_otp_is_rejected(): void
    {
        $user = User::factory()->unverified()->create();

        $otpService = app(\App\Services\OtpService::class);

        $otpService->generate($user);

        $this->travel(11)->minutes();

        try {
            $otpService->verify($user, '123456');

            $this->fail('Un OTP expiré aurait dû être refusé.');
        } catch (\Illuminate\Validation\ValidationException $exception) {
            $this->assertSame(
                'Le code OTP a expiré.',
                $exception->errors()['code'][0]
            );
        }

        $this->assertNull($user->fresh()->email_verified_at);
    }

        public function test_resending_otp_resets_attempts_and_replaces_code(): void
    {
        $user = User::factory()->unverified()->create();

        $otpService = app(\App\Services\OtpService::class);

        $otpService->generate($user);

        $otp = $user->otp()->firstOrFail();

        $otp->update([
            'attempts' => 3,
        ]);

        $oldCodeHash = $otp->code;

        $oldExpiration = $otp->expires_at;
        $this->travel(1)->seconds();

        $response = $this->postJson('/api/resend-otp', [
            'email' => $user->email,
        ]);

        $response->assertOk()
            ->assertJsonMissingPath('code');

        $updatedOtp = $user->otp()->firstOrFail();

        $this->assertSame(0, $updatedOtp->attempts);

        $this->assertNull($updatedOtp->verified_at);

        $this->assertNotSame($oldCodeHash, $updatedOtp->code);

        $this->assertTrue(
            $updatedOtp->expires_at->greaterThan($oldExpiration)
        );
    }
}
