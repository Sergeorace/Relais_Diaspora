import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { UploadCloud, CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PublicHeader } from '../../../components/layout/PublicHeader';
import { Card } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { compressAndStripExif } from '../../../lib/imageCompression';
import {
  otpSchema,
  registerStep1Schema,
  type OtpFormValues,
  type RegisterStep1Values,
} from '../schemas/authSchemas';
import {
  useKycUploadMutation,
  useRegisterMutation,
  useVerifyOtpMutation,
} from '../api/useAuthQueries';

export function RegisterPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedRole, setSelectedRole] = useState<'client' | 'intervenant'>('client');
  const [kycPreview, setKycPreview] = useState<string | null>(null);
  const [kycFileName, setKycFileName] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const registerMutation = useRegisterMutation();
  const verifyOtpMutation = useVerifyOtpMutation();
  const kycMutation = useKycUploadMutation();

  const step1Form = useForm<RegisterStep1Values>({
    resolver: zodResolver(registerStep1Schema),
    defaultValues: {
      role: 'client',
      pseudonym: '',
      email: '',
      password: '',
      consent: false,
    },
  });

  const otpForm = useForm<OtpFormValues>({
    resolver: zodResolver(otpSchema),
    defaultValues: { code: '123456' },
  });

  const handleStep1 = async (values: RegisterStep1Values) => {
    setErrorMsg(null);
    try {
      await registerMutation.mutateAsync(values);
      setSelectedRole(values.role);
      setStep(2);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('common.retry'));
    }
  };

  const handleStep2 = async (values: OtpFormValues) => {
    setErrorMsg(null);
    try {
      await verifyOtpMutation.mutateAsync(values.code);
      if (selectedRole === 'intervenant') {
        setStep(3);
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('common.retry'));
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const compressed = await compressAndStripExif(file);
      setKycPreview(compressed.previewUrl);
      setKycFileName(compressed.file.name);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('common.retry'));
    }
  };

  const handleStep3Finish = async () => {
    if (kycPreview) {
      await kycMutation.mutateAsync({ documentPreview: kycPreview, fileName: kycFileName });
    }
    navigate('/dashboard');
  };

  return (
    <div className="min-h-screen bg-[#cce5cf] dark:bg-[#0c120e]">
      <PublicHeader />
      <main className="mx-auto max-w-lg px-4 py-8 sm:py-10">
        <Card className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-xl font-extrabold">{t('auth.registerTitle')}</h1>
            <Badge tone="accent">{t('auth.stepOf', { step })}</Badge>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-red-100 px-3.5 py-2.5 text-xs font-semibold text-red-900"
            >
              {errorMsg}
            </div>
          )}

          {step === 1 && (
            <form onSubmit={step1Form.handleSubmit(handleStep1)} className="space-y-4" noValidate>
              <div className="grid grid-cols-2 gap-3">
                {(['client', 'intervenant'] as const).map((r) => {
                  const active = step1Form.watch('role') === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => step1Form.setValue('role', r, { shouldValidate: true })}
                      className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-[#f94e06] bg-[#f94e06]/8 ring-2 ring-[#f94e06]'
                          : 'border-neutral-300 bg-white dark:border-neutral-700 dark:bg-[#0c120e]'
                      }`}
                    >
                      <p className="font-bold text-sm">
                        {r === 'client' ? t('auth.roleClient') : t('auth.roleProvider')}
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400">
                        {r === 'client' ? t('auth.roleClientDesc') : t('auth.roleProviderDesc')}
                      </p>
                    </button>
                  );
                })}
              </div>

              <Input
                label={t('auth.pseudonymLabel')}
                placeholder={t('auth.pseudonymPlaceholder')}
                hint={t('auth.pseudonymHint')}
                error={step1Form.formState.errors.pseudonym?.message}
                {...step1Form.register('pseudonym')}
              />

              <Input
                type="email"
                label={t('auth.emailLabel')}
                placeholder={t('auth.emailPlaceholder')}
                hint={t('auth.emailHint')}
                error={step1Form.formState.errors.email?.message}
                {...step1Form.register('email')}
              />

              <Input
                type="password"
                label={t('auth.passwordLabel')}
                placeholder={t('auth.passwordMinPlaceholder')}
                error={step1Form.formState.errors.password?.message}
                {...step1Form.register('password')}
              />

              <label className="flex items-start gap-2.5 text-xs leading-relaxed">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-[#f94e06]"
                  {...step1Form.register('consent')}
                />
                <span>{t('auth.consentLabel')}</span>
              </label>
              {step1Form.formState.errors.consent && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {step1Form.formState.errors.consent.message}
                </p>
              )}

              <Button type="submit" className="w-full" loading={registerMutation.isPending}>
                {t('auth.continueBtn')}
              </Button>

              <p className="text-center text-sm text-neutral-700 dark:text-neutral-300">
                {t('auth.alreadyAccount')}{' '}
                <Link to="/login" className="font-bold text-[#f94e06] hover:underline">
                  {t('landing.login')}
                </Link>
              </p>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={otpForm.handleSubmit(handleStep2)} className="space-y-4">
              <Input
                label={t('auth.otpTitle')}
                hint={t('auth.otpSub')}
                maxLength={6}
                error={otpForm.formState.errors.code?.message}
                {...otpForm.register('code')}
              />
              <Button type="submit" className="w-full" loading={verifyOtpMutation.isPending}>
                {t('auth.verifyOtp')}
              </Button>
            </form>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-bold">{t('auth.kycTitle')}</h2>
                <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
                  {t('auth.kycSub')}
                </p>
              </div>

              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-neutral-300 p-6 text-center hover:border-[#f94e06] dark:border-neutral-700">
                <UploadCloud className="h-7 w-7 text-[#f94e06]" />
                <span className="text-sm font-semibold">{t('auth.kycUpload')}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={handleFileChange}
                />
              </label>

              {kycPreview && (
                <div className="flex items-center gap-3 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{kycFileName}</span>
                </div>
              )}

              <Button
                type="button"
                className="w-full"
                loading={kycMutation.isPending}
                onClick={() => void handleStep3Finish()}
              >
                {t('auth.kycDone')}
              </Button>
            </div>
          )}
        </Card>
      </main>
    </div>
  );
}
