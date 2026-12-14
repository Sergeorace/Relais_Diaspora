import React from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ClipboardList,
  Handshake,
  MessageSquare,
  Wallet,
  Bell,
  User,
  MapPin,
  ShieldAlert,
  Scale,
  UserCheck,
  BookOpen,
  Settings,
  Users,
  Search,
  ArrowRight,
  X,
  Moon,
  Sun,
  Globe,
  LogOut,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BrandMark } from '../shared/BrandMark';
import { OfflineBanner } from './OfflineBanner';
import { NotificationsPopover } from './NotificationsPopover';
import { useAppStore } from '../../lib/store';
import { getHomeRouteForRole } from '../../services/auth';
import { useNotifications } from '../../hooks/useNotifications';
import { useLogoutMutation } from '../../modules/auth/api/useAuthQueries';
import type { UserRole } from '../../types/domain';

interface NavEntry {
  to: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_BY_ROLE: Record<UserRole, NavEntry[]> = {
  client: [
    { to: '/dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard },
    { to: '/requests', labelKey: 'nav.myRequests', icon: ClipboardList },
    { to: '/offers', labelKey: 'nav.offers', icon: Handshake },
    { to: '/missions', labelKey: 'nav.missions', icon: MapPin },
    { to: '/messages', labelKey: 'nav.messages', icon: MessageSquare },
    { to: '/payments', labelKey: 'nav.payments', icon: Wallet },
    { to: '/notifications', labelKey: 'extra.notifications', icon: Bell },
    { to: '/settings', labelKey: 'nav.settings', icon: Settings },
    { to: '/profile', labelKey: 'nav.profile', icon: User },
  ],
  intervenant: [
    { to: '/dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard },
    { to: '/provider/missions', labelKey: 'nav.availableMissions', icon: MapPin },
    { to: '/provider/offers', labelKey: 'nav.myOffers', icon: Handshake },
    { to: '/missions', labelKey: 'nav.inProgress', icon: ClipboardList },
    { to: '/messages', labelKey: 'nav.messages', icon: MessageSquare },
    { to: '/payments', labelKey: 'nav.earnings', icon: Wallet },
    { to: '/notifications', labelKey: 'extra.notifications', icon: Bell },
    { to: '/settings', labelKey: 'nav.settings', icon: Settings },
    { to: '/profile', labelKey: 'nav.profile', icon: User },
  ],
  responsable: [
    { to: '/moderation', labelKey: 'nav.alerts', icon: ShieldAlert },
    { to: '/moderation/disputes', labelKey: 'nav.disputes', icon: Scale },
    { to: '/missions', labelKey: 'nav.missions', icon: MapPin },
    { to: '/notifications', labelKey: 'extra.notifications', icon: Bell },
    { to: '/settings', labelKey: 'nav.settings', icon: Settings },
    { to: '/profile', labelKey: 'nav.profile', icon: User },
  ],
  admin: [
    { to: '/admin', labelKey: 'nav.adminOverview', icon: LayoutDashboard },
    { to: '/moderation', labelKey: 'nav.alerts', icon: ShieldAlert },
    { to: '/moderation/disputes', labelKey: 'nav.disputes', icon: Scale },
    { to: '/admin/providers', labelKey: 'nav.providers', icon: UserCheck },
    { to: '/admin/ledger', labelKey: 'nav.ledger', icon: BookOpen },
    { to: '/admin/users', labelKey: 'nav.users', icon: Users },
    { to: '/notifications', labelKey: 'extra.notifications', icon: Bell },
    { to: '/admin/settings', labelKey: 'nav.settings', icon: Settings },
  ],
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAppStore((s) => s.currentUser);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const setSearchQuery = useAppStore((s) => s.setSearchQuery);
  const { data: notifications = [] } = useNotifications();
  const logoutMutation = useLogoutMutation();
  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleLogout = async () => {
    try {
      await logoutMutation.mutateAsync();
    } finally {
      navigate('/login');
    }
  };

  const role: UserRole = user?.role ?? 'client';
  const navItems = NAV_BY_ROLE[role];
  const mobileItems = navItems.slice(0, 5);

  const searchPlaceholder = (() => {
    const p = location.pathname;
    if (p.startsWith('/notifications')) return t('extra.searchNotifications');
    if (p.startsWith('/payments')) return t('extra.searchPayments');
    if (p.startsWith('/offers') || p.startsWith('/provider/offers')) return t('extra.searchOffers');
    if (p.startsWith('/messages') || p.startsWith('/call/')) return t('extra.searchMessages');
    if (p.startsWith('/moderation/disputes')) return t('extra.searchDisputes');
    if (p.startsWith('/moderation')) return t('extra.searchAlerts');
    if (p.startsWith('/admin/users')) return t('extra.searchUsers');
    if (p.startsWith('/admin/providers')) return t('extra.searchProviders');
    if (p.startsWith('/admin/ledger')) return t('extra.searchLedger');
    if (p === '/admin' || p === '/admin/') return t('extra.searchAdminOverview');
    if (p.startsWith('/requests')) return t('extra.searchRequests');
    if (p === '/profile' || p === '/settings' || p.startsWith('/admin/settings')) {
      if (role === 'admin') return t('extra.searchUsers');
      if (role === 'responsable') return t('extra.searchAlerts');
    }
    return t('common.searchMission');
  })();

  const searchSubmitTarget = (() => {
    const p = location.pathname;
    if (p === '/requests/new' || /^\/requests\/\d+/.test(p)) {
      return role === 'intervenant' ? '/provider/missions' : '/requests';
    }
    if (/^\/missions\/\d+/.test(p)) {
      return '/missions';
    }
    if (/^\/call\/\d+/.test(p)) {
      return p.replace(/^\/call\//, '/messages/');
    }
    if (p.startsWith('/call/')) {
      return '/messages';
    }
    if (p === '/profile' || p === '/settings' || p === '/admin/settings') {
      if (role === 'admin') return '/admin/users';
      if (role === 'responsable') return '/moderation';
      return '/missions';
    }
    return null;
  })();

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchSubmitTarget) return;
    navigate(searchSubmitTarget);
  };

  return (
    <div className="flex min-h-dvh bg-[#cce5cf] text-[#0b0b0b] dark:bg-[#0c120e] dark:text-neutral-100">
      {/* Sticky full-viewport desktop sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between bg-[#0b0b0b] px-4 py-4 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:overflow-y-auto">
        <div className="space-y-4">
          <div className="border-b border-white/10 pb-4">
            <Link to={getHomeRouteForRole(role)}>
              <BrandMark light />
            </Link>
          </div>

          <nav aria-label={t('brand')} className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={
                    item.to === '/dashboard' || item.to === '/admin' || item.to === '/moderation'
                  }
                  className={({ isActive }) =>
                    `flex items-center gap-3.5 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#f94e06] text-white shadow-sm'
                        : 'text-neutral-300 hover:bg-white/10 hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="flex-1">{t(item.labelKey)}</span>
                  {item.to === '/notifications' && unreadCount > 0 && (
                    <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-black text-white">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="mt-4 space-y-2 border-t border-white/10 pt-3">
          <Link
            to="/profile"
            className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3 text-xs hover:bg-white/10 transition-colors"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-xs font-black text-[#0b0b0b]">
              {(user?.pseudonym ?? 'A')[0]}
            </span>
            <div className="min-w-0">
              <p className="truncate font-bold text-white">{user?.pseudonym ?? 'Invité'}</p>
              <p className="text-neutral-400 capitalize">{role}</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={logoutMutation.isPending}
            className="flex w-full items-center gap-3 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-neutral-200 transition-colors hover:border-[#f94e06] hover:bg-[#f94e06] hover:text-white cursor-pointer disabled:opacity-60"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>{t('auth.logout')}</span>
          </button>
        </div>
      </aside>

      {/* Main content column with single natural window scroll */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-black/8 bg-white/95 px-4 backdrop-blur-xs lg:px-8 dark:border-white/10 dark:bg-[#0c120e]/95">
          <div className="flex items-center gap-3 lg:hidden">
            <Link to={getHomeRouteForRole(role)}>
              <BrandMark />
            </Link>
          </div>

          <form onSubmit={handleSearchSubmit} className="relative max-w-md flex-1">
            <button
              type="submit"
              aria-label={t('extra.searchSubmit')}
              className="absolute top-1/2 left-2.5 -translate-y-1/2 rounded-full p-1 text-neutral-500 hover:text-[#f94e06] cursor-pointer"
            >
              <Search className="h-4 w-4" />
            </button>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className={`w-full rounded-full border border-black/10 bg-white py-2 pl-10 text-sm text-[#0b0b0b] placeholder:text-neutral-500 [&::-webkit-search-cancel-button]:hidden dark:border-white/15 dark:bg-[#151e18] dark:text-white ${
                searchQuery && searchSubmitTarget ? 'pr-16' : 'pr-9'
              }`}
            />
            {searchQuery && (
              <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-0.5">
                {searchSubmitTarget && (
                  <button
                    type="submit"
                    aria-label={t('extra.searchSubmit')}
                    title={t('extra.searchSubmit')}
                    className="rounded-full p-1 text-[#f94e06] hover:bg-[#f94e06]/10 cursor-pointer"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={t('extra.clearSearch')}
                  className="rounded-full p-1 text-neutral-500 hover:bg-black/5 hover:text-[#0b0b0b] dark:hover:bg-white/10 dark:hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </form>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLanguage(language === 'fr' ? 'en' : 'fr')}
              aria-label={language === 'fr' ? t('common.english') : t('common.french')}
              className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-white px-2.5 py-1.5 text-xs font-bold dark:border-white/15 dark:bg-[#151e18] cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5" />
              {language.toUpperCase()}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? t('common.darkMode') : t('common.lightMode')}
              className="rounded-full border border-black/10 bg-white p-2 dark:border-white/15 dark:bg-[#151e18] cursor-pointer"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            <NotificationsPopover />

            <Link
              to="/profile"
              className="hidden items-center gap-2 rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs font-bold sm:inline-flex dark:border-white/15 dark:bg-[#151e18]"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0b0b0b] text-[10px] font-black text-white dark:bg-[#f94e06]">
                {(user?.pseudonym ?? 'A')[0]}
              </span>
              <span>{user?.pseudonym ?? t('nav.profile')}</span>
            </Link>

            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={logoutMutation.isPending}
              aria-label={t('auth.logout')}
              title={t('auth.logout')}
              className="rounded-full border border-black/10 bg-white p-2 text-neutral-700 hover:border-[#f94e06] hover:text-[#f94e06] dark:border-white/15 dark:bg-[#151e18] dark:text-neutral-200 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <OfflineBanner />

        <main className="w-full flex-1">
          <div className="mx-auto w-full max-w-6xl p-4 pb-24 lg:px-8 lg:py-6 lg:pb-10">
            {children}
          </div>
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label={t('brand')}
          className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-black/15 bg-white py-2 lg:hidden dark:border-white/15 dark:bg-[#151e18]"
        >
          {mobileItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/dashboard' || item.to === '/admin' || item.to === '/moderation'}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-semibold ${
                    isActive ? 'text-[#f94e06]' : 'text-neutral-600 dark:text-neutral-300'
                  }`
                }
              >
                <span className="relative">
                  <Icon className="h-4 w-4" />
                  {item.to === '/notifications' && unreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-2 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#f94e06] px-1 text-[9px] font-black text-white">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </span>
                <span className="truncate max-w-16">{t(item.labelKey)}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
