import React from 'react';
import { Link } from 'react-router-dom';
import { Download, Moon, Sun, Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BrandMark } from '../shared/BrandMark';
import { Button } from '../ui/Button';
import { useAppStore } from '../../lib/store';
import { useInstallPrompt } from '../../hooks/useInstallPrompt';
import { getHomeRouteForRole } from '../../services/auth';

export function PublicHeader({ showLandingNav = false }: { showLandingNav?: boolean }) {
  const { t } = useTranslation();
  const currentUser = useAppStore((s) => s.currentUser);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const { canInstall, promptInstall } = useInstallPrompt();

  return (
    <header className="sticky top-0 z-30 border-b border-black/10 bg-white/95 backdrop-blur-xs dark:border-white/10 dark:bg-[#151e18]/95">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <Link to="/" className="shrink-0">
          <BrandMark />
        </Link>

        {showLandingNav && (
          <nav
            aria-label={t('brand')}
            className="hidden items-center gap-6 text-sm font-semibold text-neutral-700 md:flex dark:text-neutral-200"
          >
            <a href="#missions" className="hover:text-[#f94e06] transition-colors">
              {t('landing.navMissions')}
            </a>
            <a href="#how-it-works" className="hover:text-[#f94e06] transition-colors">
              {t('landing.navHow')}
            </a>
            <a href="#security" className="hover:text-[#f94e06] transition-colors">
              {t('landing.navSecurity')}
            </a>
          </nav>
        )}

        <div className="flex items-center gap-2">
          {showLandingNav && canInstall && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="hidden lg:inline-flex"
              onClick={() => void promptInstall()}
            >
              <Download className="h-3.5 w-3.5" />
              {t('landing.installApp')}
            </Button>
          )}

          <button
            type="button"
            onClick={() => setLanguage(language === 'fr' ? 'en' : 'fr')}
            aria-label={language === 'fr' ? t('common.english') : t('common.french')}
            className="inline-flex items-center gap-1 rounded-xl border border-black/15 bg-white px-2.5 py-1.5 text-xs font-bold text-[#0b0b0b] dark:border-white/15 dark:bg-[#0c120e] dark:text-white cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5" />
            {language.toUpperCase()}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'light' ? t('common.darkMode') : t('common.lightMode')}
            className="rounded-xl border border-black/15 bg-white p-2 text-[#0b0b0b] dark:border-white/15 dark:bg-[#0c120e] dark:text-white cursor-pointer"
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>

          {currentUser ? (
            <Link to={getHomeRouteForRole(currentUser.role)}>
              <Button size="sm">{t('extra.openMySpace')}</Button>
            </Link>
          ) : (
            <>
              <Link to="/login" className="hidden sm:inline-flex">
                <Button variant="outline" size="sm">
                  {t('landing.login')}
                </Button>
              </Link>

              <Link to="/register">
                <Button size="sm">{t('landing.register')}</Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
