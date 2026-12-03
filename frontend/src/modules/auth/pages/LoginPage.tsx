import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PublicHeader } from '../../../components/layout/PublicHeader';
import { Card } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Button } from '../../../components/ui/Button';
import { loginSchema, type LoginFormValues } from '../schemas/authSchemas';
import { useLoginMutation, useVerifyOtpMutation } from '../api/useAuthQueries';
import type { UserRole } from '../../../types/domain';

function targetRouteForRole(role: UserRole): string {
  if (role === 'admin') return '/admin';
  if (role === 'responsable') return '/moderation';
  return '/dashboard';
}

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [showPwd, setShowPwd] = useState(false);
  const [otpMode, setOtpMode] = useState(false);
  const [otpCode, setOtpCode] = useState('123456');
  const [formError, setFormError] = useState<string | null>(null);

  const loginMutation = useLoginMutation();
  const otpMutation = useVerifyOtpMutation();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: 'akouvi@diaspora.example',
      password: 'password123',
      rememberMe: true,
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setFormError(null);
    try {
      const user = await loginMutation.mutateAsync(values);
      navigate(targetRouteForRole(user.role));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('common.retry'));
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      const user = await otpMutation.mutateAsync(otpCode);
      navigate(targetRouteForRole(user.role));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('common.retry'));
    }
  };

  const quickLogin = async (role: UserRole, email: string) => {
    setFormError(null);
    try {
      const user = await loginMutation.mutateAsync({ email, password: 'password123', role });
      navigate(targetRouteForRole(user.role));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('common.retry'));
    }
  };

  return (
    <div className="min-h-screen bg-[#cce5cf] dark:bg-[#0c120e]">
      <PublicHeader />
      <main className="mx-auto max-w-md px-4 py-8 sm:py-12">
        <Card className="space-y-5">
          <div>
            <h1 className="text-2xl font-extrabold text-[#0b0b0b] dark:text-white">
              {t('auth.welcomeBack')}
            </h1>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
              {t('auth.loginSub')}
            </p>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-xl bg-red-100 px-3.5 py-2.5 text-xs font-semibold text-red-900"
            >
              {formError}
            </div>
          )}

          {!otpMode ? (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <Input
                type="email"
                label={t('auth.emailLabel')}
                placeholder={t('auth.emailPlaceholder')}
                error={errors.email?.message}
                {...register('email')}
              />

              <Input
                type={showPwd ? 'text' : 'password'}
                label={t('auth.passwordLabel')}
                placeholder={t('auth.passwordPlaceholder')}
                error={errors.password?.message}
                rightSlot={
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    aria-label={showPwd ? t('auth.hidePassword') : t('auth.showPassword')}
                    className="rounded-lg p-1.5 text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800 cursor-pointer"
                  >
                    {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                }
                {...register('password')}
              />

              <div className="flex items-center justify-between gap-2 text-xs">
                <label className="inline-flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[#f94e06]"
                    {...register('rememberMe')}
                  />
                  <span>{t('auth.rememberMe')}</span>
                </label>
                <span
                  className="text-neutral-600 dark:text-neutral-400"
                  title={t('auth.forgotHint')}
                >
                  {t('auth.forgotPassword')}
                </span>
              </div>

              <Button type="submit" className="w-full" loading={loginMutation.isPending}>
                {loginMutation.isPending ? t('auth.signingIn') : t('auth.signIn')}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleOtpSubmit} className="space-y-4">
              <Input
                label={t('auth.otpTitle')}
                hint={t('auth.otpSub')}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                maxLength={6}
              />
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setOtpMode(false)}>
                  {t('common.back')}
                </Button>
                <Button type="submit" className="flex-1" loading={otpMutation.isPending}>
                  {t('auth.verifyOtp')}
                </Button>
              </div>
            </form>
          )}

          <div className="relative flex items-center py-1">
            <div className="grow border-t border-neutral-200 dark:border-neutral-700" />
            <span className="mx-3 text-xs font-semibold text-neutral-500">{t('auth.or')}</span>
            <div className="grow border-t border-neutral-200 dark:border-neutral-700" />
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() => setOtpMode((v) => !v)}
          >
            <KeyRound className="h-4 w-4" />
            {t('auth.receiveOtp')}
          </Button>

          <p className="text-center text-sm text-neutral-700 dark:text-neutral-300">
            {t('auth.noAccount')}{' '}
            <Link to="/register" className="font-bold text-[#f94e06] hover:underline">
              {t('auth.createAccount')}
            </Link>
          </p>

          <div className="border-t border-neutral-200 pt-4 dark:border-neutral-700">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-neutral-500">
              {t('extra.demoSwitchRole')}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void quickLogin('client', 'akouvi@diaspora.example')}
              >
                {t('auth.roleClient')} · Akouvi
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void quickLogin('intervenant', 'koffi@relais.tg')}
              >
                {t('auth.roleProvider')} · K.
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void quickLogin('responsable', 'mod@relais.tg')}
              >
                Modération
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void quickLogin('admin', 'admin@relais.tg')}
              >
                Admin
              </Button>
            </div>
          </div>
        </Card>
      </main>
    </div>
  );
}
