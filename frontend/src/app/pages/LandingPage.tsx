import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  Wrench,
  Home,
  HardHat,
  ShieldCheck,
  Wallet,
  WifiOff,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PublicHeader } from '../../components/layout/PublicHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ZoneMap } from '../../components/shared/ZoneMap';
import { useAppStore } from '../../lib/store';
import { getHomeRouteForRole } from '../../services/auth';
import { useLoginMutation } from '../../modules/auth';

export function LandingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const currentUser = useAppStore((s) => s.currentUser);
  const loginMutation = useLoginMutation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const missionTypes = [
    { icon: ShoppingBag, labelKey: 'requests.catCourse', descKey: 'extra.step1Desc' },
    { icon: Wrench, labelKey: 'requests.catService', descKey: 'extra.step2Desc' },
    { icon: Home, labelKey: 'requests.catMaison', descKey: 'requests.housePrivacyNotice' },
    { icon: HardHat, labelKey: 'requests.catConstruction', descKey: 'missions.constructionTitle' },
  ];

  const steps = [
    { num: 1, titleKey: 'extra.step1Title', descKey: 'extra.step1Desc' },
    { num: 2, titleKey: 'extra.step2Title', descKey: 'extra.step2Desc' },
    { num: 3, titleKey: 'extra.step3Title', descKey: 'extra.step3Desc' },
    { num: 4, titleKey: 'extra.step4Title', descKey: 'extra.step4Desc' },
  ];

  const promises = [
    { icon: Lock, titleKey: 'extra.promise1Title', descKey: 'extra.promise1Desc' },
    { icon: Wallet, titleKey: 'extra.promise2Title', descKey: 'extra.promise2Desc' },
    { icon: WifiOff, titleKey: 'extra.promise3Title', descKey: 'extra.promise3Desc' },
  ];

  const handleQuickSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      const user = await loginMutation.mutateAsync({ email, password });
      navigate(getHomeRouteForRole(user.role));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('common.retry'));
    }
  };

  return (
    <div className="min-h-screen bg-[#cce5cf] text-[#0b0b0b] dark:bg-[#0c120e] dark:text-white">
      <PublicHeader showLandingNav />

      {/* Full-width Dark Hero Section matching PDF Page 21 */}
      <section className="bg-[#0b0b0b] text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:py-20 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <h1 className="text-4xl leading-tight font-black tracking-tight sm:text-5xl">
              {t('landing.heroTitle')}
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-neutral-300">
              {t('landing.heroSub')}
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                to={
                  currentUser?.role === 'intervenant'
                    ? '/provider/missions'
                    : currentUser && currentUser.role !== 'client' && currentUser.role !== 'admin'
                      ? getHomeRouteForRole(currentUser.role)
                      : '/requests/new'
                }
              >
                <Button size="lg">
                  {currentUser?.role === 'intervenant'
                    ? t('offers.availableTitle')
                    : currentUser && currentUser.role !== 'client' && currentUser.role !== 'admin'
                      ? t('extra.openMySpace')
                      : t('landing.publishCta')}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <a href="#how-it-works">
                <Button size="lg" variant="outlineDark">
                  {t('landing.howCta')}
                </Button>
              </a>
            </div>
          </div>

          {/* Right Phone Preview Mockup Card matching PDF Page 21 */}
          <div className="lg:col-span-5">
            <div className="mx-auto max-w-sm rounded-3xl border-4 border-white/15 bg-white p-4 text-[#0b0b0b] shadow-2xl dark:bg-[#151e18] dark:text-white">
              <ZoneMap mode="route" zoneLabel="Lomé · Adawlato" secondaryLabel="Tokoin" />
              <div className="mt-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold">Course · Marché Adawlato</span>
                  <span className="rounded-full bg-[#cce5cf] px-2.5 py-0.5 text-[11px] font-bold text-[#0c3b14]">
                    {t('extra.statusEnRoute')}
                  </span>
                </div>
                <p className="text-xs text-neutral-500">{t('extra.statusProofSubmitted')}</p>
                <div className="rounded-2xl bg-[#0b0b0b] p-3 text-white">
                  <p className="text-[11px] text-neutral-400">{t('payments.blockedAmount')}</p>
                  <p className="mt-0.5 text-xl font-black text-[#f94e06]">38 500 FCFA</p>
                </div>
                <div className="rounded-2xl bg-neutral-100 p-3 text-center dark:bg-white/5">
                  <p className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                    {t('missions.deliveryCodeTitle')}
                  </p>
                  <p className="mt-1 font-mono text-2xl font-black tracking-[0.35em]">482917</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Four mission types (Mint background) */}
      <section id="missions" className="mx-auto max-w-6xl space-y-12 px-4 py-14">
        <div className="space-y-6">
          <div>
            <h2 className="text-2xl font-extrabold sm:text-3xl">{t('landing.typesTitle')}</h2>
            <p className="mt-1 text-sm text-neutral-700 dark:text-neutral-300">
              {t('landing.typesSub')}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {missionTypes.map((mt) => {
              const Icon = mt.icon;
              return (
                <Card key={mt.labelKey} className="space-y-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f94e06] text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-bold">{t(mt.labelKey)}</h3>
                  <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                    {t(mt.descKey)}
                  </p>
                </Card>
              );
            })}
          </div>
        </div>

        {/* How it works (numbered orange circles) */}
        <div id="how-it-works" className="space-y-6">
          <h2 className="text-2xl font-extrabold sm:text-3xl">{t('landing.howTitle')}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((st) => (
              <Card key={st.titleKey} className="space-y-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f94e06] text-sm font-black text-white">
                  {st.num}
                </span>
                <h3 className="font-bold">{t(st.titleKey)}</h3>
                <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                  {t(st.descKey)}
                </p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Full-width Black Promises Strip matching PDF Page 21 */}
      <section id="security" className="bg-[#0b0b0b] py-14 text-white">
        <div className="mx-auto max-w-6xl space-y-6 px-4">
          <div>
            <h2 className="text-2xl font-extrabold sm:text-3xl">{t('landing.promisesTitle')}</h2>
            <p className="mt-1 text-sm text-neutral-300">{t('landing.promisesSub')}</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {promises.map((pr) => {
              const Icon = pr.icon;
              return (
                <div
                  key={pr.titleKey}
                  className="space-y-3 rounded-2xl border border-white/15 bg-white/5 p-5"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f94e06] text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-bold">{t(pr.titleKey)}</h3>
                  <p className="text-xs leading-relaxed text-neutral-300">{t(pr.descKey)}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom Mint Ready + Embedded Quick Login Card */}
      <section className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-14 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-6">
          <h2 className="text-3xl font-black">{t('landing.readyTitle')}</h2>
          <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
            {t('landing.readySub')}
          </p>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-700 dark:text-neutral-300">
            <ShieldCheck className="h-4 w-4 text-[#f94e06]" />
            {t('common.neverShared')}
          </p>
        </div>

        <Card className="lg:col-span-6">
          <form onSubmit={handleQuickSignIn} className="space-y-4">
            {formError && (
              <div
                role="alert"
                className="rounded-xl bg-red-100 px-3.5 py-2.5 text-xs font-semibold text-red-900"
              >
                {formError}
              </div>
            )}
            <Input
              type="email"
              label={t('auth.emailLabel')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              type="password"
              label={t('auth.passwordLabel')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <div className="flex flex-wrap gap-3">
              <Button type="submit" className="flex-1" loading={loginMutation.isPending}>
                {t('auth.signIn')}
              </Button>
              <Link to="/register" className="flex-1">
                <Button type="button" variant="outline" className="w-full">
                  {t('landing.register')}
                </Button>
              </Link>
            </div>
          </form>
        </Card>
      </section>

      <footer className="bg-[#0b0b0b] py-6 text-xs text-neutral-400">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4">
          <p className="font-semibold text-white">{t('landing.copyright')}</p>
          <p>{t('landing.legalLinks')}</p>
        </div>
      </footer>
    </div>
  );
}